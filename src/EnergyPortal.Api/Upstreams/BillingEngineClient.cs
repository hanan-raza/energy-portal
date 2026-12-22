namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for energy-billing-engine: customers, contracts, invoices (Rechnungen), their calculation trees and PDFs.</summary>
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

    /// <summary>The customer's invoices and credit notes, or <c>null</c> if the billing engine does not know the customer.</summary>
    public Task<IReadOnlyList<BillingInvoiceSummary>?> FindInvoicesAsync(Guid customerId, CancellationToken cancellationToken) =>
        FindJsonAsync<IReadOnlyList<BillingInvoiceSummary>>($"api/billing/customers/{customerId}/invoices", cancellationToken);

    /// <summary>One invoice with its lines, or <c>null</c> if it does not exist.</summary>
    public Task<BillingInvoice?> FindInvoiceAsync(Guid id, CancellationToken cancellationToken) =>
        FindJsonAsync<BillingInvoice>($"api/billing/invoices/{id}", cancellationToken);

    /// <summary>
    /// The invoice's calculation tree ("explain my bill"), or <c>null</c> if the invoice does not exist. An invoice
    /// without a recorded calculation is an <see cref="UpstreamException"/> with status 409.
    /// </summary>
    public Task<BillingCalculationNode?> FindExplanationAsync(Guid id, CancellationToken cancellationToken) =>
        FindJsonAsync<BillingCalculationNode>($"api/billing/invoices/{id}/explain", cancellationToken);

    /// <summary>The invoice as PDF, or <c>null</c> if it does not exist; an incomplete invoice is a 409 <see cref="UpstreamException"/>.</summary>
    public Task<UpstreamFile?> FindInvoicePdfAsync(Guid id, CancellationToken cancellationToken) =>
        FindFileAsync($"api/billing/invoices/{id}/pdf", cancellationToken);

    /// <summary>
    /// The customer's fixed tariffs priced against a dynamic tariff (Tarifvergleich), or <c>null</c> if the billing engine
    /// does not know the customer. A period it cannot compare is an <see cref="UpstreamException"/> with status 422.
    /// </summary>
    public Task<BillingTariffComparison?> FindTariffComparisonAsync(
        Guid customerId, DateOnly periodStart, DateOnly periodEnd, Guid dynamicTariffId, CancellationToken cancellationToken) =>
        FindJsonAsync<BillingTariffComparison>(
            FormattableString.Invariant(
                $"api/billing/customers/{customerId}/tariff-comparison?periodStart={periodStart:yyyy-MM-dd}&periodEnd={periodEnd:yyyy-MM-dd}&dynamicTariffId={dynamicTariffId}"),
            cancellationToken);
}

/// <summary>The billing engine's tariff comparison: gross totals on the fixed tariffs and on the dynamic tariff.</summary>
/// <param name="Saving">Fixed minus dynamic total; positive means the dynamic tariff is cheaper.</param>
/// <param name="SavingPercent">The saving in percent of the fixed total; <c>null</c> if the fixed total is zero.</param>
public sealed record BillingTariffComparison(
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    string DynamicTariff,
    string Currency,
    decimal FixedTotal,
    decimal DynamicTotal,
    decimal Saving,
    decimal? SavingPercent,
    IReadOnlyList<BillingContractComparison> Contracts);

/// <summary>The comparison for one contract, over the part of the period it supplies.</summary>
public sealed record BillingContractComparison(
    string ContractNumber,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    IReadOnlyList<string> FixedTariffs,
    decimal ConsumptionKwh,
    decimal FixedTotal,
    decimal DynamicTotal,
    decimal Saving,
    decimal? SavingPercent);

/// <summary>A row of the billing engine's invoice list of a customer.</summary>
/// <param name="Type"><c>Invoice</c> or <c>CreditNote</c> (Stornorechnung).</param>
/// <param name="Status"><c>Draft</c>, <c>Issued</c> or <c>Cancelled</c>.</param>
public sealed record BillingInvoiceSummary(
    Guid Id,
    string InvoiceNumber,
    string ContractNumber,
    string Type,
    string Status,
    DateOnly? IssuedOn,
    string? CancelledInvoiceNumber,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    string Currency,
    decimal GrossTotal);

/// <summary>An invoice (Rechnung) with its lines, as the billing engine returns it.</summary>
public sealed record BillingInvoice(
    Guid Id,
    string InvoiceNumber,
    string ContractNumber,
    string Type,
    string Status,
    DateOnly? IssuedOn,
    string? CancelledInvoiceNumber,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    string Currency,
    decimal NetTotal,
    decimal VatTotal,
    decimal GrossTotal,
    IReadOnlyList<BillingInvoiceLine> Lines);

/// <summary>One invoice line: quantity × unit price = amount.</summary>
/// <param name="Type">What the line charges for, e.g. <c>Energy</c>, <c>BasePrice</c>, <c>Vat</c>.</param>
public sealed record BillingInvoiceLine(
    int Position, string Type, string Description, decimal Quantity, string Unit, decimal UnitPrice, decimal Amount);

/// <summary>One step of the calculation tree: label, value, unit, how it was computed and from which inputs.</summary>
public sealed record BillingCalculationNode(
    string Label, decimal Result, string Unit, string? Formula, IReadOnlyList<BillingCalculationNode> Inputs);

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
