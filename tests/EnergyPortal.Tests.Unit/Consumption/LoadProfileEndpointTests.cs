using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Consumption;

/// <summary>The load-profile endpoint of the real portal API, with meter-data-service replaced by a stub.</summary>
public sealed class LoadProfileEndpointTests
{
    private const string MaLo = "51238696781";
    private const string UpstreamPath = $"/api/market-locations/{MaLo}/measurements";

    // Around the fall-back on 26 October 2031: 02:00 local happens twice, first in summer time, then in winter time.
    // The last point arrives in UTC to show the BFF does not rely on the offset the service happens to send.
    private static object Series(string obisCode = "1-1:1.29.0") => new
    {
        marketLocationId = MaLo, obisCode, granularity = "QuarterHour", from = "2031-10-26", to = "2031-10-26",
        points = new object[]
        {
            new { start = "2031-10-26T01:45:00+02:00", end = "2031-10-26T02:00:00+02:00", energyKwh = 0.1m, intervals = 1, measuredIntervals = 1, status = "Measured" },
            new { start = "2031-10-26T02:00:00+02:00", end = "2031-10-26T02:15:00+02:00", energyKwh = 0.2m, intervals = 1, measuredIntervals = 1, status = "Measured" },
            new { start = "2031-10-26T02:00:00+01:00", end = "2031-10-26T02:15:00+01:00", energyKwh = 0.3m, intervals = 1, measuredIntervals = 0, status = "Replaced" },
            new { start = "2031-10-26T22:45:00+00:00", end = "2031-10-26T23:00:00+00:00", energyKwh = 0.4m, intervals = 1, measuredIntervals = 1, status = "Measured" },
        },
    };

    [Fact]
    public async Task Each_quarter_hour_is_placed_on_its_German_day_and_clock_time()
    {
        var meterData = StubHandler.Json((UpstreamPath, Series()));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        var profile = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/load-profile?from=2031-10-26&to=2031-10-26");

        profile.GetProperty("direction").GetString().ShouldBe("Consumption");
        var intervals = profile.GetProperty("intervals").EnumerateArray()
            .Select(i => (
                i.GetProperty("day").GetString(), i.GetProperty("hour").GetInt32(), i.GetProperty("minute").GetInt32(),
                i.GetProperty("utcOffset").GetString(), i.GetProperty("energyKwh").GetDecimal(), i.GetProperty("status").GetString()))
            .ToList();
        intervals.ShouldBe(
        [
            ("2031-10-26", 1, 45, "+02:00", 0.1m, "Measured"),
            ("2031-10-26", 2, 0, "+02:00", 0.2m, "Measured"),
            ("2031-10-26", 2, 0, "+01:00", 0.3m, "Replaced"),
            ("2031-10-26", 23, 45, "+01:00", 0.4m, "Measured"),
        ]);
        meterData.LastRequestUri!.Query.ShouldBe("?from=2031-10-26&to=2031-10-26&granularity=QuarterHour");
    }

    [Fact]
    public async Task A_feed_in_series_is_labelled_generation()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Series("1-1:2.29.0"))));
        using var http = portal.CreateClient();

        var profile = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/load-profile?from=2031-10-26&to=2031-10-26");

        profile.GetProperty("direction").GetString().ShouldBe("Generation");
    }

    [Theory]
    [InlineData("51238696782", "from=2031-03-01&to=2031-03-31", "maLoId")]
    [InlineData(MaLo, "from=2031-03-01&to=2031-04-01", "to")]
    [InlineData(MaLo, "from=2031-03-31&to=2031-03-01", "to")]
    [InlineData(MaLo, "from=2031-03-01", "to")]
    public async Task Bad_input_is_400_and_never_reaches_meter_data(string maLo, string query, string field)
    {
        var meterData = StubHandler.Json((UpstreamPath, Series()));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{maLo}/load-profile?{query}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue();
        meterData.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task An_unknown_market_location_is_404()
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.NotFound));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/load-profile?from=2031-03-01&to=2031-03-31", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task A_meter_data_service_that_is_down_gives_502()
    {
        await using var portal = Portal(StubHandler.Down());
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/load-profile?from=2031-03-01&to=2031-03-31", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("service").GetString().ShouldBe("meter-data-service");
    }

    private static WebApplicationFactory<Program> Portal(StubHandler meterData) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.ConfigureTestServices(services =>
                services.AddHttpClient<MeterDataClient>().ConfigurePrimaryHttpMessageHandler(() => meterData));
        });
}
