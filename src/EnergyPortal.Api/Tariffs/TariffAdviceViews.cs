using System.Text.Json.Serialization;
using EnergyPortal.Api.Upstreams;

namespace EnergyPortal.Api.Tariffs;

/// <summary>Which tariff was cheaper over the period.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<CheaperTariff>))]
public enum CheaperTariff
{
    /// <summary>The customer's fixed tariffs (Festpreistarif).</summary>
    Fixed,

    /// <summary>The dynamic tariff (dynamischer Stromtarif).</summary>
    Dynamic,

    /// <summary>Both cost the same to the cent.</summary>
    Neither,
}

/// <summary>
/// Fixed versus dynamic tariff for a customer over a period, with the verdict the page puts into words.
/// All amounts are gross (VAT included), as on the invoice.
/// </summary>
/// <param name="Cheaper">The tariff that cost less.</param>
/// <param name="Difference">How much less, always positive or zero: the saving or the extra cost avoided.</param>
/// <param name="DifferencePercent">
/// <paramref name="Difference"/> in percent of the fixed total, 2 decimals; <c>null</c> when the fixed total is zero.
/// </param>
public sealed record TariffAdvice(
    Guid CustomerId,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    string DynamicTariff,
    string Currency,
    decimal FixedTotal,
    decimal DynamicTotal,
    CheaperTariff Cheaper,
    decimal Difference,
    decimal? DifferencePercent,
    IReadOnlyList<ContractAdvice> Contracts)
{
    public static TariffAdvice From(Guid customerId, BillingTariffComparison comparison)
    {
        ArgumentNullException.ThrowIfNull(comparison);
        return new TariffAdvice(
            customerId,
            comparison.PeriodStart,
            comparison.PeriodEnd,
            comparison.DynamicTariff,
            comparison.Currency,
            comparison.FixedTotal,
            comparison.DynamicTotal,
            Verdict(comparison.Saving),
            Math.Abs(comparison.Saving),
            comparison.SavingPercent is { } percent ? Math.Abs(percent) : null,
            [.. comparison.Contracts.Select(ContractAdvice.From)]);
    }

    // The billing engine's saving is fixed minus dynamic: positive means switching would have paid off.
    internal static CheaperTariff Verdict(decimal saving) => saving switch
    {
        > 0m => CheaperTariff.Dynamic,
        < 0m => CheaperTariff.Fixed,
        _ => CheaperTariff.Neither,
    };
}

/// <summary>The comparison for one supply contract (Liefervertrag).</summary>
public sealed record ContractAdvice(
    string ContractNumber,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    IReadOnlyList<string> FixedTariffs,
    decimal ConsumptionKwh,
    decimal FixedTotal,
    decimal DynamicTotal,
    CheaperTariff Cheaper,
    decimal Difference)
{
    public static ContractAdvice From(BillingContractComparison contract)
    {
        ArgumentNullException.ThrowIfNull(contract);
        return new ContractAdvice(
            contract.ContractNumber, contract.PeriodStart, contract.PeriodEnd, contract.FixedTariffs, contract.ConsumptionKwh,
            contract.FixedTotal, contract.DynamicTotal, TariffAdvice.Verdict(contract.Saving), Math.Abs(contract.Saving));
    }
}
