using Microsoft.Extensions.Options;

namespace EnergyPortal.Api.Co2;

/// <summary>Grid CO₂ emission factor (CO₂-Emissionsfaktor des Strommix) for a month, from configuration.</summary>
public sealed class EmissionFactorService(IOptions<EmissionFactorOptions> options)
{
    /// <summary>
    /// Synthetic defaults in g/kWh: around 430 in winter, when gas and coal cover the evening peak, down to about 270
    /// in June, when solar covers much of the day. Used when configuration sets none.
    /// </summary>
    public static readonly IReadOnlyList<decimal> SyntheticDefaults = [430m, 415m, 375m, 330m, 295m, 270m, 280m, 290m, 320m, 360m, 400m, 425m];

    public string Source => options.Value.Source;

    /// <summary>g CO₂ per kWh in the given calendar month (1–12).</summary>
    public decimal GramsPerKwh(int month)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(month, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(month, 12);
        var factors = options.Value.MonthlyFactors;
        return (factors.Length == 12 ? factors : SyntheticDefaults)[month - 1];
    }
}
