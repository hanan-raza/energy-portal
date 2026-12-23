using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Consumption;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Consumption;

/// <summary>The consumption endpoint of the real portal API, with meter-data-service replaced by a stub.</summary>
public sealed class ConsumptionEndpointTests
{
    private const string MaLo = "51238696781";
    private const string UpstreamPath = $"/api/market-locations/{MaLo}/consumption";

    // Shaped like meter-data-service's answer for 30–31 March 2031: the second day is the 23-hour spring-forward day,
    // so its bucket starts at +01:00 and ends at +02:00.
    private static readonly object Report = new
    {
        marketLocationId = MaLo, direction = "Consumption", from = "2031-03-30", to = "2031-03-31", granularity = "Day",
        totalEnergyKwh = 17.25m, intervals = 188, expectedIntervals = 188, measuredIntervals = 186,
        completenessPercent = 100.00m, measuredPercent = 98.94m,
        totals = new[]
        {
            new { start = "2031-03-30T00:00:00+01:00", end = "2031-03-31T00:00:00+02:00", energyKwh = 8.5m, intervals = 92, measuredIntervals = 92 },
            new { start = "2031-03-31T00:00:00+02:00", end = "2031-04-01T00:00:00+02:00", energyKwh = 8.75m, intervals = 94, measuredIntervals = 94 },
        },
    };

    [Fact]
    public async Task Daily_totals_become_one_point_per_German_day_with_the_summary()
    {
        var meterData = StubHandler.Json((UpstreamPath, Report));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        var chart = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/consumption?granularity=daily&from=2031-03-30&to=2031-03-31");

        chart.GetProperty("granularity").GetString().ShouldBe("daily");
        chart.GetProperty("direction").GetString().ShouldBe("Consumption");
        chart.GetProperty("totalKwh").GetDecimal().ShouldBe(17.25m);
        chart.GetProperty("measuredPercent").GetDecimal().ShouldBe(98.94m);
        var points = chart.GetProperty("points").EnumerateArray().ToList();
        points.Select(p => p.GetProperty("day").GetString()).ShouldBe(["2031-03-30", "2031-03-31"]);
        points.Select(p => p.GetProperty("energyKwh").GetDecimal()).ShouldBe([8.5m, 8.75m]);
        // 92 values fill the 23-hour day completely; the normal day has 94 of 96 values stored.
        points.Select(p => p.GetProperty("completenessPercent").GetDecimal()).ShouldBe([100m, 97.92m]);
        meterData.LastRequestUri!.Query.ShouldBe("?from=2031-03-30&to=2031-03-31&granularity=Day");
    }

    [Fact]
    public async Task Monthly_asks_meter_data_for_month_buckets()
    {
        var meterData = StubHandler.Json((UpstreamPath, Report));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        var chart = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/consumption?granularity=Monthly&from=2031-01-01&to=2031-12-31");

        chart.GetProperty("granularity").GetString().ShouldBe("monthly");
        meterData.LastRequestUri!.Query.ShouldBe("?from=2031-01-01&to=2031-12-31&granularity=Month");
    }

    [Theory]
    [InlineData("51238696782", "granularity=daily&from=2031-03-01&to=2031-03-31", "maLoId")]
    [InlineData(MaLo, "granularity=hourly&from=2031-03-01&to=2031-03-31", "granularity")]
    [InlineData(MaLo, "granularity=daily&from=2031-03-31&to=2031-03-01", "to")]
    [InlineData(MaLo, "granularity=monthly&from=2031-01-01&to=2032-01-02", "to")]
    [InlineData(MaLo, "granularity=daily&from=2031-03-01", "to")]
    public async Task Bad_input_is_400_and_never_reaches_meter_data(string maLo, string query, string field)
    {
        var meterData = StubHandler.Json((UpstreamPath, Report));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{maLo}/consumption?{query}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue();
        meterData.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task A_leap_year_fits_in_the_monthly_view()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Report)));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/consumption?granularity=monthly&from=2032-01-01&to=2032-12-31", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task An_unknown_market_location_is_404()
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.NotFound));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/consumption?from=2031-03-01&to=2031-03-31", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("title").GetString().ShouldBe("Unknown market location");
    }

    [Fact]
    public async Task A_meter_data_service_that_is_down_gives_502_naming_it()
    {
        await using var portal = Portal(StubHandler.Down());
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/consumption?from=2031-03-01&to=2031-03-31", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("service").GetString().ShouldBe("meter-data-service");
    }

    [Theory]
    [InlineData("41373559241", true)]
    [InlineData("51238696781", true)]
    [InlineData("51238696799", true)]
    [InlineData("51238696782", false)]
    [InlineData("01238696781", false)]
    [InlineData("5123869678", false)]
    [InlineData("5123869678a", false)]
    [InlineData(null, false)]
    public void MaLo_IDs_are_checked_by_their_check_digit(string? id, bool valid) =>
        MarketLocationIds.IsValid(id).ShouldBe(valid);

    [Theory]
    [InlineData("2031-03-30T00:00:00+01:00", "2031-03-30")]
    [InlineData("2031-03-29T23:00:00+00:00", "2031-03-30")]
    [InlineData("2031-10-26T00:00:00+02:00", "2031-10-26")]
    public void A_bucket_start_is_read_as_a_German_calendar_day(string start, string day) =>
        GermanCalendar.DayOf(DateTimeOffset.Parse(start, System.Globalization.CultureInfo.InvariantCulture))
            .ShouldBe(DateOnly.Parse(day, System.Globalization.CultureInfo.InvariantCulture));

    [Theory]
    [InlineData("2031-03-30T00:00:00+01:00", "2031-03-31T00:00:00+02:00", 92, 100)] // spring forward: 23 hours
    [InlineData("2031-10-26T00:00:00+02:00", "2031-10-27T00:00:00+01:00", 100, 100)] // fall back: 25 hours
    [InlineData("2031-10-26T00:00:00+02:00", "2031-10-27T00:00:00+01:00", 96, 96)] // a "full" 96 is not full that day
    [InlineData("2031-12-01T00:00:00+01:00", "2032-01-01T00:00:00+01:00", 1488, 50)] // half of December recorded
    public void A_point_knows_how_complete_its_bucket_is(string start, string end, int intervals, decimal percent)
    {
        var total = new MeterEnergyTotal(
            DateTimeOffset.Parse(start, System.Globalization.CultureInfo.InvariantCulture),
            DateTimeOffset.Parse(end, System.Globalization.CultureInfo.InvariantCulture),
            1m, intervals, intervals);

        ConsumptionPoint.From(total).CompletenessPercent.ShouldBe(percent);
    }

    private static WebApplicationFactory<Program> Portal(StubHandler meterData) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.ConfigureTestServices(services =>
                services.AddHttpClient<MeterDataClient>().ConfigurePrimaryHttpMessageHandler(() => meterData));
        });
}
