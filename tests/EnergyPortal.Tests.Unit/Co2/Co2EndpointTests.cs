using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Co2;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Co2;

/// <summary>The CO₂ endpoint of the real portal API, with meter-data-service replaced by a stub.</summary>
public sealed class Co2EndpointTests
{
    private const string MaLo = "51238696781";
    private const string UpstreamPath = $"/api/market-locations/{MaLo}/consumption";

    // Shaped like meter-data-service's monthly answer: January complete, March with the 23-hour day (2,972 intervals)
    // complete, December only half stored.
    private static object Report(string direction = "Consumption") => new
    {
        marketLocationId = MaLo, direction, from = "2026-01-01", to = "2026-12-31", granularity = "Month",
        totalEnergyKwh = 808.5m, intervals = 7484, expectedIntervals = 35040, measuredIntervals = 7484,
        completenessPercent = 21.36m, measuredPercent = 21.36m,
        totals = new[]
        {
            new { start = "2026-01-01T00:00:00+01:00", end = "2026-02-01T00:00:00+01:00", energyKwh = 339.6m, intervals = 2976, measuredIntervals = 2976 },
            new { start = "2026-03-01T00:00:00+01:00", end = "2026-04-01T00:00:00+02:00", energyKwh = 304m, intervals = 2972, measuredIntervals = 2972 },
            new { start = "2026-12-01T00:00:00+01:00", end = "2027-01-01T00:00:00+01:00", energyKwh = 164.9m, intervals = 1536, measuredIntervals = 1536 },
        },
    };

    [Fact]
    public async Task Each_month_is_its_energy_times_that_month_s_factor()
    {
        var meterData = StubHandler.Json((UpstreamPath, Report()));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        var co2 = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/co2?from=2026-01-01&to=2026-12-31");

        var months = co2.GetProperty("months").EnumerateArray().ToList();
        months.Select(m => m.GetProperty("month").GetString()).ShouldBe(["2026-01-01", "2026-03-01", "2026-12-01"]);
        months.Select(m => m.GetProperty("factorGramsPerKwh").GetDecimal()).ShouldBe([430m, 375m, 425m]);
        // 339.6 × 430 g = 146.028 kg; 304 × 375 g = 114 kg; 164.9 × 425 g = 70.0825 kg.
        months.Select(m => m.GetProperty("co2Kg").GetDecimal()).ShouldBe([146.03m, 114.00m, 70.08m]);
        months.Select(m => m.GetProperty("completenessPercent").GetDecimal()).ShouldBe([100m, 100m, 51.61m]);
        co2.GetProperty("totalKg").GetDecimal().ShouldBe(330.11m);
        co2.GetProperty("totalKwh").GetDecimal().ShouldBe(808.5m);
        co2.GetProperty("completenessPercent").GetDecimal().ShouldBe(21.36m);
        co2.GetProperty("factorSource").GetString()!.ShouldContain("Synthetic");
        meterData.LastRequestUri!.Query.ShouldBe("?from=2026-01-01&to=2026-12-31&granularity=Month");
    }

    [Fact]
    public async Task A_feed_in_location_keeps_its_direction_so_the_page_can_call_it_avoided()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Report("Generation"))));
        using var http = portal.CreateClient();

        var co2 = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/co2?from=2026-01-01&to=2026-12-31");

        co2.GetProperty("direction").GetString().ShouldBe("Generation");
    }

    [Fact]
    public async Task Configured_factors_replace_the_defaults()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Report())), factors: [.. Enumerable.Repeat(100m, 12)], source: "Test factors");
        using var http = portal.CreateClient();

        var co2 = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/co2?from=2026-01-01&to=2026-12-31");

        co2.GetProperty("months")[0].GetProperty("co2Kg").GetDecimal().ShouldBe(33.96m);
        co2.GetProperty("factorSource").GetString().ShouldBe("Test factors");
    }

    [Fact]
    public async Task Eleven_factors_stop_the_start_up()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Report())), factors: [.. Enumerable.Repeat(100m, 11)]);

        Should.Throw<OptionsValidationException>(() => portal.CreateClient()).Message.ShouldContain("exactly 12 values");
    }

    [Theory]
    [InlineData("51238696782", "from=2026-01-01&to=2026-12-31", "maLoId")]
    [InlineData(MaLo, "from=2026-12-31&to=2026-01-01", "to")]
    [InlineData(MaLo, "from=2026-01-01&to=2027-01-02", "to")]
    [InlineData(MaLo, "from=2026-01-01", "to")]
    public async Task Bad_input_is_400_and_never_reaches_meter_data(string maLo, string query, string field)
    {
        var meterData = StubHandler.Json((UpstreamPath, Report()));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{maLo}/co2?{query}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue();
        meterData.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task An_unknown_market_location_is_404_and_a_service_that_is_down_is_502()
    {
        await using (var unknown = Portal(StubHandler.Answering(HttpStatusCode.NotFound)))
        {
            using var http = unknown.CreateClient();
            using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/co2?from=2026-01-01&to=2026-12-31", UriKind.Relative));
            response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        await using var down = Portal(StubHandler.Down());
        using var client = down.CreateClient();
        using var failed = await client.GetAsync(new Uri($"bff/market-locations/{MaLo}/co2?from=2026-01-01&to=2026-12-31", UriKind.Relative));
        failed.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
    }

    [Fact]
    public void The_synthetic_defaults_apply_without_configuration_and_months_outside_1_to_12_are_refused()
    {
        var service = new EmissionFactorService(Options.Create(new EmissionFactorOptions()));

        Enumerable.Range(1, 12).Select(service.GramsPerKwh).ShouldBe(EmissionFactorService.SyntheticDefaults);
        // Winter mix is dirtier than summer mix in the synthetic shape.
        service.GramsPerKwh(1).ShouldBeGreaterThan(service.GramsPerKwh(6));
        Should.Throw<ArgumentOutOfRangeException>(() => service.GramsPerKwh(0));
        Should.Throw<ArgumentOutOfRangeException>(() => service.GramsPerKwh(13));
    }

    private static WebApplicationFactory<Program> Portal(StubHandler meterData, decimal[]? factors = null, string? source = null) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            if (factors is not null)
            {
                host.ConfigureTestServices(services => services.Configure<EmissionFactorOptions>(o => o.MonthlyFactors = factors));
            }

            if (source is not null)
            {
                host.UseSetting("Co2:Source", source);
            }

            host.ConfigureTestServices(services =>
                services.AddHttpClient<MeterDataClient>().ConfigurePrimaryHttpMessageHandler(() => meterData));
        });
}
