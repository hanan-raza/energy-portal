using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Forecast;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Time.Testing;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Forecast;

/// <summary>The forecast endpoint of the real portal API, with meter-data-service replaced by a stub.</summary>
public sealed class ForecastEndpointTests
{
    private const string MaLo = "51238696781";
    private const string UpstreamPath = $"/api/market-locations/{MaLo}/consumption";

    // 22 Dec 2026, 00:30 in Germany: "today" is the 22nd, so the history asked for ends on the 21st.
    private static readonly DateTimeOffset Now = new(2026, 12, 21, 23, 30, 0, TimeSpan.Zero);

    /// <summary>
    /// Daily buckets shaped like meter-data-service's answer, ending on 16 Dec (the last complete day) plus a partly
    /// imported 17 Dec, which must not count.
    /// </summary>
    private static object Report(int completeDays)
    {
        var lastComplete = new DateOnly(2026, 12, 16);
        var totals = Enumerable.Range(0, completeDays)
            .Select(i => lastComplete.AddDays(i - completeDays + 1))
            .Select(day => Bucket(day, day.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday ? 11m : 10m, 96))
            .Append(Bucket(lastComplete.AddDays(1), 3m, 30))
            .ToArray();
        return new
        {
            marketLocationId = MaLo, direction = "Consumption", from = "2026-08-24", to = "2026-12-21", granularity = "Day",
            totalEnergyKwh = 0m, intervals = 0, expectedIntervals = 0, measuredIntervals = 0, completenessPercent = 0m, measuredPercent = 0m,
            totals,
        };
    }

    private static object Bucket(DateOnly day, decimal kwh, int intervals) => new
    {
        start = $"{day:yyyy-MM-dd}T00:00:00+01:00", end = $"{day.AddDays(1):yyyy-MM-dd}T00:00:00+01:00",
        energyKwh = kwh, intervals, measuredIntervals = intervals,
    };

    [Fact]
    public async Task Forecasts_the_days_after_the_last_complete_day_with_a_band()
    {
        var meterData = StubHandler.Json((UpstreamPath, Report(completeDays: 100)));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        var forecast = await http.GetFromJsonAsync<JsonElement>($"bff/market-locations/{MaLo}/forecast?days=7");

        forecast.GetProperty("direction").GetString().ShouldBe("Consumption");
        forecast.GetProperty("historyTo").GetString().ShouldBe("2026-12-16");
        forecast.GetProperty("historyDays").GetInt32().ShouldBe(91);
        forecast.GetProperty("historyFrom").GetString().ShouldBe("2026-09-17");
        forecast.GetProperty("confidencePercent").GetInt32().ShouldBe(95);
        var points = forecast.GetProperty("points").EnumerateArray().ToList();
        points.Select(p => p.GetProperty("day").GetString()).ShouldBe(
            ["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
        points.ShouldAllBe(p => p.GetProperty("lowerKwh").GetDecimal() <= p.GetProperty("energyKwh").GetDecimal()
            && p.GetProperty("energyKwh").GetDecimal() <= p.GetProperty("upperKwh").GetDecimal());
        // 19 and 20 Dec 2026 are a weekend.
        points[2].GetProperty("energyKwh").GetDecimal().ShouldBeGreaterThan(points[1].GetProperty("energyKwh").GetDecimal() + 0.5m);
        meterData.LastRequestUri!.Query.ShouldBe("?from=2026-08-25&to=2026-12-21&granularity=Day");
    }

    [Fact]
    public async Task A_forecast_is_trained_once_and_then_served_from_the_cache_for_an_hour()
    {
        var meterData = StubHandler.Json((UpstreamPath, Report(completeDays: 60)));
        var clock = new FakeTimeProvider(Now);
        await using var portal = Portal(meterData, clock);
        using var http = portal.CreateClient();
        var url = new Uri($"bff/market-locations/{MaLo}/forecast?days=7", UriKind.Relative);

        var first = await http.GetStringAsync(url);
        clock.Advance(TimeSpan.FromMinutes(59));
        var second = await http.GetStringAsync(url);

        second.ShouldBe(first);
        meterData.Requests.ShouldBe(1);

        clock.Advance(TimeSpan.FromMinutes(2));
        await http.GetStringAsync(url);
        meterData.Requests.ShouldBe(2);
    }

    [Fact]
    public async Task Configured_market_locations_are_trained_at_start_up_and_served_from_the_cache()
    {
        var meterData = StubHandler.Json((UpstreamPath, Report(completeDays: 60)));
        await using var portal = Portal(meterData, warmUp: MaLo);
        using var http = portal.CreateClient();
        var warmUp = portal.Services.GetServices<IHostedService>().OfType<ForecastWarmUp>().Single();

        await warmUp.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(30));
        meterData.Requests.ShouldBe(1);

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/forecast?days=7", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        meterData.Requests.ShouldBe(1);
    }

    [Fact]
    public async Task A_failed_warm_up_does_not_stop_the_portal()
    {
        await using var portal = Portal(StubHandler.Down(), warmUp: MaLo);
        using var http = portal.CreateClient();
        var warmUp = portal.Services.GetServices<IHostedService>().OfType<ForecastWarmUp>().Single();

        await warmUp.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(30));

        (await http.GetAsync(new Uri("health", UriKind.Relative))).StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task A_month_of_history_or_less_is_422_with_the_number_of_days()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Report(completeDays: 30))));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/forecast", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().ShouldBe("Not enough history for a forecast");
        problem.GetProperty("detail").GetString()!.ShouldContain("has 30");
    }

    [Theory]
    [InlineData("51238696782", "days=7", "maLoId")]
    [InlineData(MaLo, "days=0", "days")]
    [InlineData(MaLo, "days=32", "days")]
    public async Task Bad_input_is_400_and_never_reaches_meter_data(string maLo, string query, string field)
    {
        var meterData = StubHandler.Json((UpstreamPath, Report(completeDays: 60)));
        await using var portal = Portal(meterData);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/market-locations/{maLo}/forecast?{query}", UriKind.Relative));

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
            using var response = await http.GetAsync(new Uri($"bff/market-locations/{MaLo}/forecast", UriKind.Relative));
            response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        await using var down = Portal(StubHandler.Down());
        using var client = down.CreateClient();
        using var failed = await client.GetAsync(new Uri($"bff/market-locations/{MaLo}/forecast", UriKind.Relative));
        failed.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
    }

    private static WebApplicationFactory<Program> Portal(StubHandler meterData, TimeProvider? clock = null, string? warmUp = null) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            if (warmUp is not null)
            {
                host.UseSetting("Forecast:WarmUp:0", warmUp);
            }

            host.ConfigureTestServices(services =>
            {
                services.AddSingleton(clock ?? new FakeTimeProvider(Now));
                services.AddHttpClient<MeterDataClient>().ConfigurePrimaryHttpMessageHandler(() => meterData);
            });
        });
}
