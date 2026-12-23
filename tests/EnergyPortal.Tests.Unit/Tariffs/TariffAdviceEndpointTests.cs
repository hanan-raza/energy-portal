using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Tariffs;

/// <summary>The tariff advisor endpoint of the real portal API, with the billing engine replaced by a stub.</summary>
public sealed class TariffAdviceEndpointTests
{
    private static readonly Guid CustomerId = Guid.Parse("d9fe446e-968b-4074-4081-08df4aeb663d");
    private static readonly Guid DynamicTariffId = Guid.Parse("7a1f0c55-2b8e-4d4b-9a51-3f2e6c0d9b10");
    private static readonly string UpstreamPath = $"/api/billing/customers/{CustomerId}/tariff-comparison";
    private static readonly string AdvicePath = $"bff/customers/{CustomerId}/tariff-advice?periodStart=2026-11-01&periodEnd=2026-11-30";

    // Shaped like the billing engine's answer; saving is fixed minus dynamic.
    private static object Comparison(decimal fixedTotal, decimal dynamicTotal, decimal? savingPercent) => new
    {
        periodStart = "2026-11-01", periodEnd = "2026-11-30", dynamicTariff = "Spot flex", currency = "EUR",
        fixedTotal, dynamicTotal, saving = fixedTotal - dynamicTotal, savingPercent,
        contracts = new[]
        {
            new
            {
                contractNumber = "V-63a82c", periodStart = "2026-11-01", periodEnd = "2026-11-30", fixedTariffs = new[] { "Night saver" },
                consumptionKwh = 287.412m, fixedTotal, dynamicTotal, saving = fixedTotal - dynamicTotal, savingPercent,
            },
        },
    };

    [Fact]
    public async Task A_cheaper_dynamic_tariff_is_the_verdict_with_the_saving_as_the_difference()
    {
        var billing = StubHandler.Json((UpstreamPath, Comparison(118.40m, 104.17m, 12.02m)));
        await using var portal = Portal(billing);
        using var http = portal.CreateClient();

        var advice = await http.GetFromJsonAsync<JsonElement>(AdvicePath);

        advice.GetProperty("cheaper").GetString().ShouldBe("Dynamic");
        advice.GetProperty("difference").GetDecimal().ShouldBe(14.23m);
        advice.GetProperty("differencePercent").GetDecimal().ShouldBe(12.02m);
        advice.GetProperty("fixedTotal").GetDecimal().ShouldBe(118.40m);
        advice.GetProperty("dynamicTotal").GetDecimal().ShouldBe(104.17m);
        advice.GetProperty("dynamicTariff").GetString().ShouldBe("Spot flex");
        advice.GetProperty("customerId").GetGuid().ShouldBe(CustomerId);
        var contract = advice.GetProperty("contracts")[0];
        contract.GetProperty("cheaper").GetString().ShouldBe("Dynamic");
        contract.GetProperty("consumptionKwh").GetDecimal().ShouldBe(287.412m);
        contract.GetProperty("fixedTariffs")[0].GetString().ShouldBe("Night saver");
        billing.LastRequestUri!.Query.ShouldBe($"?periodStart=2026-11-01&periodEnd=2026-11-30&dynamicTariffId={DynamicTariffId}");
    }

    [Fact]
    public async Task A_cheaper_fixed_tariff_turns_the_negative_saving_into_a_positive_difference()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Comparison(98.10m, 104.55m, -6.57m))));
        using var http = portal.CreateClient();

        var advice = await http.GetFromJsonAsync<JsonElement>(AdvicePath);

        advice.GetProperty("cheaper").GetString().ShouldBe("Fixed");
        advice.GetProperty("difference").GetDecimal().ShouldBe(6.45m);
        advice.GetProperty("differencePercent").GetDecimal().ShouldBe(6.57m);
        advice.GetProperty("contracts")[0].GetProperty("difference").GetDecimal().ShouldBe(6.45m);
    }

    [Fact]
    public async Task Equal_totals_name_neither_and_a_zero_fixed_total_has_no_percentage()
    {
        await using var portal = Portal(StubHandler.Json((UpstreamPath, Comparison(0m, 0m, null))));
        using var http = portal.CreateClient();

        var advice = await http.GetFromJsonAsync<JsonElement>(AdvicePath);

        advice.GetProperty("cheaper").GetString().ShouldBe("Neither");
        advice.GetProperty("difference").GetDecimal().ShouldBe(0m);
        advice.GetProperty("differencePercent").ValueKind.ShouldBe(JsonValueKind.Null);
    }

    [Theory]
    [InlineData("periodStart=2026-11-30&periodEnd=2026-11-01", "periodEnd")]
    [InlineData("periodStart=2026-01-01&periodEnd=2027-01-02", "periodEnd")]
    [InlineData("periodStart=2026-11-01", "periodEnd")]
    [InlineData("periodEnd=2026-11-30", "periodStart")]
    public async Task Bad_periods_are_400_and_never_reach_the_billing_engine(string query, string field)
    {
        var billing = StubHandler.Json((UpstreamPath, Comparison(1m, 1m, 0m)));
        await using var portal = Portal(billing);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/customers/{CustomerId}/tariff-advice?{query}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue();
        billing.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task A_whole_leap_year_is_allowed()
    {
        var billing = StubHandler.Json((UpstreamPath, Comparison(1m, 1m, 0m)));
        await using var portal = Portal(billing);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/customers/{CustomerId}/tariff-advice?periodStart=2028-01-01&periodEnd=2028-12-31", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Without_a_configured_dynamic_tariff_the_answer_is_503_and_says_which_setting_is_missing()
    {
        var billing = StubHandler.Json((UpstreamPath, Comparison(1m, 1m, 0m)));
        await using var portal = Portal(billing, dynamicTariffId: null);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri(AdvicePath, UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.ServiceUnavailable);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("detail").GetString()!.ShouldContain("TariffAdvisor:DynamicTariffId");
        billing.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task The_empty_key_as_dynamic_tariff_stops_the_start_up()
    {
        await using var portal = Portal(StubHandler.Json(), dynamicTariffId: Guid.Empty);

        Should.Throw<OptionsValidationException>(() => portal.CreateClient()).Message.ShouldContain("empty key");
    }

    [Fact]
    public async Task The_billing_engine_s_reason_for_not_comparing_is_passed_on_as_422()
    {
        var billing = StubHandler.Responding(_ => new HttpResponseMessage(HttpStatusCode.UnprocessableEntity)
        {
            Content = JsonContent.Create(new
            {
                title = "The tariffs cannot be compared",
                detail = "Market location 51238696781 has no 15-minute values from 2026-12-17.",
            }),
        });
        await using var portal = Portal(billing);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri(AdvicePath, UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.UnprocessableEntity);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().ShouldBe("The tariffs cannot be compared");
        problem.GetProperty("detail").GetString()!.ShouldContain("no 15-minute values");
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound, HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.InternalServerError, HttpStatusCode.BadGateway)]
    public async Task An_unknown_customer_is_404_and_any_other_billing_error_502(HttpStatusCode upstream, HttpStatusCode expected)
    {
        await using var portal = Portal(StubHandler.Answering(upstream));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri(AdvicePath, UriKind.Relative));

        response.StatusCode.ShouldBe(expected);
    }

    [Fact]
    public async Task A_billing_engine_that_is_down_is_502()
    {
        await using var portal = Portal(StubHandler.Down());
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri(AdvicePath, UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
    }

    private static WebApplicationFactory<Program> Portal(StubHandler billing) => Portal(billing, DynamicTariffId);

    private static WebApplicationFactory<Program> Portal(StubHandler billing, Guid? dynamicTariffId) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            if (dynamicTariffId is { } key)
            {
                host.UseSetting("TariffAdvisor:DynamicTariffId", key.ToString());
            }

            host.ConfigureTestServices(services =>
                services.AddHttpClient<BillingEngineClient>().ConfigurePrimaryHttpMessageHandler(() => billing));
        });
}
