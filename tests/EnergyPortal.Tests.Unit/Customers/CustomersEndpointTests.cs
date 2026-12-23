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

namespace EnergyPortal.Tests.Unit.Customers;

/// <summary>The customer endpoints of the real portal API, with the billing engine replaced by a stub.</summary>
public sealed class CustomersEndpointTests
{
    private static readonly Guid CustomerId = Guid.Parse("6f1c2a5e-0000-4000-8000-000000000001");

    private static readonly object CustomerList = new[]
    {
        new
        {
            id = CustomerId, customerNumber = "K-1001", name = "Jürgen Groß",
            marketLocationIds = new[] { "41373559241", "51238696781" }, activeContracts = 2, contracts = 3,
        },
    };

    private static readonly object Customer = new { id = CustomerId, customerNumber = "K-1001", name = "Jürgen Groß" };

    private static readonly object Contracts = new[]
    {
        new
        {
            id = Guid.NewGuid(), contractNumber = "V-2000", marketLocationId = "51238696781", startDate = "2030-01-01",
            endDate = (string?)"2030-12-31", active = false, tariff = "Basic", tariffType = "Fixed", vatPercent = 19m,
        },
        new
        {
            id = Guid.NewGuid(), contractNumber = "V-2001", marketLocationId = "41373559241", startDate = "2031-04-01",
            endDate = (string?)null, active = true, tariff = "Dynamic", tariffType = "Dynamic", vatPercent = 7m,
        },
    };

    [Fact]
    public async Task The_customer_list_passes_the_billing_rows_through()
    {
        await using var portal = Portal(StubHandler.Json(("/api/billing/customers", CustomerList)));
        using var http = portal.CreateClient();

        var rows = await http.GetFromJsonAsync<JsonElement>("bff/customers");

        var row = rows.EnumerateArray().ShouldHaveSingleItem();
        row.GetProperty("id").GetGuid().ShouldBe(CustomerId);
        row.GetProperty("name").GetString().ShouldBe("Jürgen Groß");
        row.GetProperty("marketLocationIds").EnumerateArray().Select(m => m.GetString()).ShouldBe(["41373559241", "51238696781"]);
        row.GetProperty("activeContracts").GetInt32().ShouldBe(2);
    }

    [Fact]
    public async Task The_detail_combines_the_customer_and_its_contracts_in_one_answer()
    {
        await using var portal = Portal(StubHandler.Json(
            ($"/api/billing/customers/{CustomerId}", Customer),
            ($"/api/billing/customers/{CustomerId}/contracts", Contracts)));
        using var http = portal.CreateClient();

        var body = await http.GetFromJsonAsync<JsonElement>($"bff/customers/{CustomerId}/contracts");

        body.GetProperty("customer").GetProperty("customerNumber").GetString().ShouldBe("K-1001");
        var contracts = body.GetProperty("contracts").EnumerateArray().ToList();
        contracts.Select(c => c.GetProperty("contractNumber").GetString()).ShouldBe(["V-2000", "V-2001"]);
        contracts[0].GetProperty("endDate").GetString().ShouldBe("2030-12-31");
        contracts[1].GetProperty("endDate").ValueKind.ShouldBe(JsonValueKind.Null);
        contracts[1].GetProperty("tariffType").GetString().ShouldBe("Dynamic");
        // The page does not show VAT or technical keys, so the portal does not send them.
        contracts[1].TryGetProperty("vatPercent", out _).ShouldBeFalse();
        contracts[1].TryGetProperty("id", out _).ShouldBeFalse();
    }

    [Fact]
    public async Task An_unknown_customer_is_404()
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.NotFound));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/customers/{CustomerId}/contracts", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("title").GetString().ShouldBe("Unknown customer");
    }

    [Theory]
    [InlineData("bff/customers")]
    [InlineData("bff/customers/6f1c2a5e-0000-4000-8000-000000000001/contracts")]
    public async Task A_billing_engine_that_is_down_gives_502_naming_the_service(string path)
    {
        await using var portal = Portal(StubHandler.Down());
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri(path, UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("application/problem+json");
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().ShouldBe("A backend service is unavailable");
        problem.GetProperty("detail").GetString().ShouldBe("energy-billing-engine is not reachable.");
        problem.GetProperty("service").GetString().ShouldBe("energy-billing-engine");
    }

    private static WebApplicationFactory<Program> Portal(StubHandler billing) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            host.ConfigureTestServices(services =>
                services.AddHttpClient<BillingEngineClient>().ConfigurePrimaryHttpMessageHandler(() => billing));
        });
}
