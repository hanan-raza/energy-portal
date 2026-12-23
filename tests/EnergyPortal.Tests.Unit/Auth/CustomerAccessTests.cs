using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Auth;

/// <summary>
/// Who may call what: staff everything, a customer only their own customer, market locations and invoices, and
/// nobody anything without signing in. Run against the real controllers with the services stubbed.
/// </summary>
public sealed class CustomerAccessTests
{
    private static readonly Guid Erika = Guid.Parse("d9fe446e-0000-4000-8000-000000000001");
    private static readonly Guid Max = Guid.Parse("0b5c1f3e-0000-4000-8000-000000000002");
    private static readonly Guid ErikasInvoice = Guid.Parse("50f97703-0000-4000-8000-000000000003");
    private static readonly Guid MaxsInvoice = Guid.Parse("50f97703-0000-4000-8000-000000000004");
    private const string ErikasMaLo = "51238696781";
    private const string MaxsMaLo = "41373559241";

    private static readonly object ErikasContracts = new[]
    {
        new
        {
            id = Guid.NewGuid(), contractNumber = "V-1", marketLocationId = ErikasMaLo, startDate = "2026-03-01",
            endDate = (string?)null, active = true, tariff = "Night saver", tariffType = "Fixed", vatPercent = 19m,
        },
    };

    private static StubHandler Billing() => StubHandler.Json(
        ($"/api/billing/customers/{Erika}", new { id = Erika, customerNumber = "K-1", name = "Erika Mustermann" }),
        ($"/api/billing/customers/{Erika}/contracts", ErikasContracts),
        ($"/api/billing/invoices/{ErikasInvoice}", Invoice(ErikasInvoice, "V-1")),
        ($"/api/billing/invoices/{MaxsInvoice}", Invoice(MaxsInvoice, "V-2")));

    [Theory]
    [InlineData("bff/customers")]
    [InlineData("bff/messages")]
    [InlineData("bff/auth/me")]
    public async Task Nobody_signed_in_gets_401(string path)
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, path, "anonymous");

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task A_user_with_neither_role_gets_403_everywhere()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, $"bff/customers/{Erika}/contracts", "no-role");

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
    }

    [Theory]
    [InlineData("bff/customers")]
    [InlineData("bff/messages")]
    public async Task The_customer_list_and_the_EDIFACT_inbox_are_for_staff_only(string path)
    {
        var billing = Billing();
        await using var portal = Portal(billing, StubHandler.Down());
        using var response = await Get(portal, path, TestUser.Customer(Erika));

        response.StatusCode.ShouldBe(HttpStatusCode.Forbidden);
        billing.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task A_customer_sees_their_own_contracts()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, $"bff/customers/{Erika}/contracts", TestUser.Customer(Erika));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("customer").GetProperty("name").GetString()
            .ShouldBe("Erika Mustermann");
    }

    [Theory]
    [InlineData("contracts")]
    [InlineData("invoices")]
    [InlineData("tariff-advice?periodStart=2026-11-01&periodEnd=2026-11-30")]
    public async Task Another_customer_answers_like_a_customer_that_does_not_exist(string page)
    {
        var billing = Billing();
        await using var portal = Portal(billing, StubHandler.Down());
        using var response = await Get(portal, $"bff/customers/{Erika}/{page}", TestUser.Customer(Max));

        await ShouldBeNotFound(response, "Unknown customer", $"No customer with key {Erika}.");
        billing.Requests.ShouldBe(0);
    }

    [Theory]
    [InlineData("consumption?granularity=daily&from=2026-11-01&to=2026-11-30")]
    [InlineData("load-profile?from=2026-11-01&to=2026-11-30")]
    [InlineData("co2?from=2026-01-01&to=2026-12-31")]
    [InlineData("forecast")]
    public async Task A_customer_reaches_the_market_locations_of_their_contracts(string page)
    {
        var meterData = StubHandler.Down();
        await using var portal = Portal(Billing(), meterData);
        using var response = await Get(portal, $"bff/market-locations/{ErikasMaLo}/{page}", TestUser.Customer(Erika));

        // Past the check: the request went on to meter-data-service, which is down here.
        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        meterData.Requests.ShouldBeGreaterThan(0);
    }

    [Theory]
    [InlineData("consumption?granularity=daily&from=2026-11-01&to=2026-11-30")]
    [InlineData("load-profile?from=2026-11-01&to=2026-11-30")]
    [InlineData("co2?from=2026-01-01&to=2026-12-31")]
    [InlineData("forecast")]
    public async Task Another_customers_market_location_answers_like_an_unknown_one(string page)
    {
        var meterData = StubHandler.Down();
        await using var portal = Portal(Billing(), meterData);
        using var response = await Get(portal, $"bff/market-locations/{MaxsMaLo}/{page}", TestUser.Customer(Erika));

        await ShouldBeNotFound(response, "Unknown market location", $"No market location '{MaxsMaLo}'.");
        meterData.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task A_customer_sees_their_own_invoice()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, $"bff/invoices/{ErikasInvoice}", TestUser.Customer(Erika));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Theory]
    [InlineData("")]
    [InlineData("/explain")]
    [InlineData("/pdf")]
    public async Task Another_customers_invoice_answers_like_an_unknown_one(string part)
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, $"bff/invoices/{MaxsInvoice}{part}", TestUser.Customer(Erika));

        await ShouldBeNotFound(response, "Unknown invoice", $"No invoice with key {MaxsInvoice}.");
    }

    [Fact]
    public async Task A_customer_account_without_a_billing_key_sees_no_data()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());

        using var customer = await Get(portal, $"bff/customers/{Erika}/contracts", "customer");
        using var maLo = await Get(portal, $"bff/market-locations/{ErikasMaLo}/forecast", "customer");
        using var invoice = await Get(portal, $"bff/invoices/{ErikasInvoice}", "customer");

        customer.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        maLo.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        invoice.StatusCode.ShouldBe(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Staff_see_any_customer()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, $"bff/customers/{Erika}/contracts", who: null);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Me_names_the_role_and_the_customer_key()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, "bff/auth/me", TestUser.Customer(Erika));

        var me = await response.Content.ReadFromJsonAsync<JsonElement>();
        me.GetProperty("name").GetString().ShouldBe("Test User");
        me.GetProperty("role").GetString().ShouldBe("customer");
        me.GetProperty("customerId").GetGuid().ShouldBe(Erika);
    }

    [Fact]
    public async Task Health_stays_open_for_probes()
    {
        await using var portal = Portal(Billing(), StubHandler.Down());
        using var response = await Get(portal, "health", "anonymous");

        response.StatusCode.ShouldNotBe(HttpStatusCode.Unauthorized);
    }

    private static object Invoice(Guid id, string contractNumber) => new
    {
        id, invoiceNumber = "R-1", contractNumber, type = "Invoice", status = "Issued", issuedOn = "2026-12-01",
        cancelledInvoiceNumber = (string?)null, periodStart = "2026-11-01", periodEnd = "2026-11-30", currency = "EUR",
        netTotal = 10m, vatTotal = 1.9m, grossTotal = 11.9m, lines = Array.Empty<object>(),
    };

    private static async Task<HttpResponseMessage> Get(WebApplicationFactory<Program> portal, string path, string? who)
    {
        using var http = portal.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, new Uri(path, UriKind.Relative));
        if (who is not null)
        {
            request.Headers.Add(TestUser.Header, who);
        }

        return await http.SendAsync(request);
    }

    private static async Task ShouldBeNotFound(HttpResponseMessage response, string title, string detail)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().ShouldBe(title);
        problem.GetProperty("detail").GetString().ShouldBe(detail);
    }

    private static WebApplicationFactory<Program> Portal(StubHandler billing, StubHandler meterData) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            host.UseSetting("TariffAdvisor:DynamicTariffId", "7a1f0c55-2b8e-4d4b-9a51-3f2e6c0d9b10");
            host.ConfigureTestServices(services =>
            {
                services.AddHttpClient<BillingEngineClient>().ConfigurePrimaryHttpMessageHandler(() => billing);
                services.AddHttpClient<MeterDataClient>().ConfigurePrimaryHttpMessageHandler(() => meterData);
            });
        });
}
