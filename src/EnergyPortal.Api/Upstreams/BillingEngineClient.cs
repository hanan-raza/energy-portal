namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for energy-billing-engine: invoices (Rechnungen), their calculation trees and tariff comparison (Tarifvergleich).</summary>
public sealed class BillingEngineClient(HttpClient http) : UpstreamClient(http, ServiceName)
{
    public const string ServiceName = "energy-billing-engine";

    /// <summary>All customers with their market locations and contract counts.</summary>
    public Task<IReadOnlyList<BillingCustomerSummary>> GetCustomersAsync(CancellationToken cancellationToken) =>
        GetJsonAsync<IReadOnlyList<BillingCustomerSummary>>("api/billing/customers", cancellationToken);

    /// <summary>One customer, or <c>null</c> if the billing engine does not know it.</summary>
    public Task<BillingCustomer?> FindCustomerAsync(Guid id, CancellationToken cancellationToken) =>
        FindJsonAsync<BillingCustomer>($"api/billing/customers/{id}", cancellationToken);

    /// <summary>The customer's contracts, or <c>null</c> if the billing engine does not know the customer.</summary>
    public Task<IReadOnlyList<BillingContract>?> FindContractsAsync(Guid customerId, CancellationToken cancellationToken) =>
        FindJsonAsync<IReadOnlyList<BillingContract>>($"api/billing/customers/{customerId}/contracts", cancellationToken);
}

/// <summary>A row of the billing engine's customer list.</summary>
public sealed record BillingCustomerSummary(
    Guid Id, string CustomerNumber, string Name, IReadOnlyList<string> MarketLocationIds, int ActiveContracts, int Contracts);

/// <summary>A customer (Endkunde) as the billing engine returns it.</summary>
public sealed record BillingCustomer(Guid Id, string CustomerNumber, string Name);

/// <summary>A supply contract (Liefervertrag) as the billing engine returns it, with the tariff in effect today.</summary>
public sealed record BillingContract(
    Guid Id,
    string ContractNumber,
    string MarketLocationId,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool Active,
    string Tariff,
    string TariffType,
    decimal VatPercent);
