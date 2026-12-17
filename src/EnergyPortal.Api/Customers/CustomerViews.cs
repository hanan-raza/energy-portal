using EnergyPortal.Api.Upstreams;

namespace EnergyPortal.Api.Customers;

/// <summary>A row of the customer table: name, market locations (MaLo-IDs) and how many contracts supply today.</summary>
public sealed record CustomerRow(
    Guid Id, string CustomerNumber, string Name, IReadOnlyList<string> MarketLocationIds, int ActiveContracts, int Contracts)
{
    public static CustomerRow From(BillingCustomerSummary customer)
    {
        ArgumentNullException.ThrowIfNull(customer);
        return new CustomerRow(
            customer.Id, customer.CustomerNumber, customer.Name, customer.MarketLocationIds, customer.ActiveContracts, customer.Contracts);
    }
}

/// <summary>The customer shown above the contract table.</summary>
public sealed record CustomerHeader(Guid Id, string CustomerNumber, string Name);

/// <summary>Body of the detail page: the customer and its contracts.</summary>
public sealed record CustomerContracts(CustomerHeader Customer, IReadOnlyList<ContractRow> Contracts);

/// <summary>A row of the contract table. VAT and technical keys stay out: the page does not show them.</summary>
public sealed record ContractRow(
    string ContractNumber,
    string MarketLocationId,
    DateOnly StartDate,
    DateOnly? EndDate,
    bool Active,
    string Tariff,
    string TariffType)
{
    public static ContractRow From(BillingContract contract)
    {
        ArgumentNullException.ThrowIfNull(contract);
        return new ContractRow(
            contract.ContractNumber, contract.MarketLocationId, contract.StartDate, contract.EndDate, contract.Active,
            contract.Tariff, contract.TariffType);
    }
}
