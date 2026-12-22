namespace EnergyPortal.Api.Co2;

/// <summary>
/// Grid CO₂ emission factors per calendar month (section <c>Co2</c>). The defaults are <b>synthetic</b>: shaped like a
/// grid with more fossil generation in winter and more solar in summer, but not taken from any official source.
/// </summary>
public sealed class EmissionFactorOptions
{
    public const string Section = "Co2";

    /// <summary>Twelve factors in g CO₂ per kWh, January first.</summary>
    /// <remarks>Empty means <see cref="EmissionFactorService.SyntheticDefaults"/>.</remarks>
    public decimal[] MonthlyFactors { get; set; } = [];

    /// <summary>Shown next to every figure, so a synthetic factor is never mistaken for a measured one.</summary>
    public string Source { get; set; } = "Synthetic emission factors for demonstration; not official grid data.";
}
