using System.Net;
using EnergyPortal.Api.Upstreams;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Upstreams;

public sealed class BillingEngineClientTests
{
    private static readonly Guid CustomerId = Guid.Parse("6f1c2a5e-0000-4000-8000-000000000001");

    private static readonly string[] MarketLocations = ["41373559241", "51238696781"];

    [Fact]
    public async Task The_customer_list_is_read_from_the_billing_engine_json()
    {
        var client = Client(StubHandler.Json(("/api/billing/customers", new[]
        {
            new
            {
                id = CustomerId, customerNumber = "K-1001", name = "Jürgen Groß",
                marketLocationIds = MarketLocations, activeContracts = 2, contracts = 3,
            },
        })));

        var customers = await client.GetCustomersAsync(CancellationToken.None);

        var customer = customers.ShouldHaveSingleItem();
        customer.ShouldBe(new BillingCustomerSummary(CustomerId, "K-1001", "Jürgen Groß", customer.MarketLocationIds, 2, 3));
        customer.MarketLocationIds.ShouldBe(MarketLocations);
    }

    [Fact]
    public async Task Contracts_read_dates_and_an_open_end()
    {
        var client = Client(StubHandler.Json(($"/api/billing/customers/{CustomerId}/contracts", new[]
        {
            new
            {
                id = Guid.NewGuid(), contractNumber = "V-2001", marketLocationId = "51238696781", startDate = "2031-01-01",
                endDate = (string?)null, active = true, tariff = "Basic", tariffType = "Fixed", vatPercent = 19m,
            },
        })));

        var contract = (await client.FindContractsAsync(CustomerId, CancellationToken.None)).ShouldNotBeNull().ShouldHaveSingleItem();

        contract.StartDate.ShouldBe(new DateOnly(2031, 1, 1));
        contract.EndDate.ShouldBeNull();
        contract.TariffType.ShouldBe("Fixed");
    }

    [Fact]
    public async Task An_unknown_customer_is_null_not_an_error()
    {
        var client = Client(StubHandler.Answering(HttpStatusCode.NotFound));

        (await client.FindCustomerAsync(CustomerId, CancellationToken.None)).ShouldBeNull();
        (await client.FindContractsAsync(CustomerId, CancellationToken.None)).ShouldBeNull();
    }

    [Fact]
    public async Task A_404_on_the_list_is_a_service_failure()
    {
        // The list always exists; 404 means a wrong base URL or an older billing engine, not "no customers".
        var client = Client(StubHandler.Answering(HttpStatusCode.NotFound));

        var error = await Should.ThrowAsync<UpstreamException>(() => client.GetCustomersAsync(CancellationToken.None));

        error.Service.ShouldBe("energy-billing-engine");
        error.Message.ShouldBe("energy-billing-engine answered 404 for api/billing/customers.");
    }

    [Fact]
    public async Task A_server_error_is_a_service_failure()
    {
        var client = Client(StubHandler.Answering(HttpStatusCode.InternalServerError));

        var error = await Should.ThrowAsync<UpstreamException>(() => client.FindCustomerAsync(CustomerId, CancellationToken.None));

        error.Message.ShouldContain("answered 500");
    }

    [Fact]
    public async Task An_unreachable_service_is_a_service_failure_with_the_cause()
    {
        var client = Client(StubHandler.Down());

        var error = await Should.ThrowAsync<UpstreamException>(() => client.GetCustomersAsync(CancellationToken.None));

        error.Message.ShouldBe("energy-billing-engine is not reachable.");
        error.InnerException.ShouldBeOfType<HttpRequestException>();
    }

    [Fact]
    public async Task A_body_of_the_wrong_shape_is_a_service_failure()
    {
        var client = Client(StubHandler.Json(("/api/billing/customers", new { unexpected = true })));

        var error = await Should.ThrowAsync<UpstreamException>(() => client.GetCustomersAsync(CancellationToken.None));

        error.Message.ShouldContain("does not match the expected shape");
    }

    private static BillingEngineClient Client(StubHandler handler) =>
        new(new HttpClient(handler) { BaseAddress = new Uri("http://billing.test/") });
}
