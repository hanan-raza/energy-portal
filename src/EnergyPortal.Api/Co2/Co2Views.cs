namespace EnergyPortal.Api.Co2;

/// <summary>Estimated CO₂ of a market location's energy per month.</summary>
/// <param name="Direction">
/// <c>Consumption</c>: emissions caused by the energy drawn. <c>Generation</c> (feed-in, e.g. PV): emissions the grid
/// avoided because this energy did not have to be generated with the average mix.
/// </param>
/// <param name="TotalKg">Sum over the months, kg CO₂.</param>
/// <param name="CompletenessPercent">Stored 15-minute values as a share of the period; below 100 the total is too low.</param>
/// <param name="FactorSource">Where the emission factors come from; synthetic in this portal.</param>
public sealed record Co2Report(
    string MarketLocationId,
    string Direction,
    DateOnly From,
    DateOnly To,
    decimal TotalKwh,
    decimal TotalKg,
    decimal CompletenessPercent,
    string FactorSource,
    IReadOnlyList<Co2Month> Months);

/// <summary>One month: energy, the factor applied and the resulting CO₂.</summary>
/// <param name="Month">First day of the month inside the period.</param>
/// <param name="FactorGramsPerKwh">Grid emission factor for that calendar month, g CO₂/kWh.</param>
/// <param name="Co2Kg">Energy × factor, kg CO₂, two decimals.</param>
/// <param name="CompletenessPercent">Stored 15-minute values as a share of the month's intervals.</param>
public sealed record Co2Month(DateOnly Month, decimal EnergyKwh, decimal FactorGramsPerKwh, decimal Co2Kg, decimal CompletenessPercent);
