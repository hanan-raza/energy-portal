namespace EnergyPortal.Api.Live;

/// <summary>
/// Generates a household's 15-minute consumption: a daily shape in the spirit of the H0 standard load profile
/// (Standardlastprofil Haushalt) plus random noise. Synthetic on purpose; the live page shows the streaming, not a
/// real customer's data.
/// </summary>
public sealed class SyntheticMeter
{
    private static readonly TimeSpan Quarter = TimeSpan.FromMinutes(15);
    private static readonly TimeZoneInfo Berlin = TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");

    private readonly Random _random;
    private DateTimeOffset _nextStart;
    private long _sequence;

    public SyntheticMeter(DateTimeOffset firstIntervalStart, int? seed = null)
    {
        _random = seed is { } s ? new Random(s) : new Random();
        _nextStart = firstIntervalStart;
    }

    public LiveMeterReading Next()
    {
        // Stepping in absolute time and only then converting to German time is what gives the 23- and 25-hour days:
        // the night the clocks go back simply has four more quarter-hours between two local midnights.
        var start = TimeZoneInfo.ConvertTime(_nextStart, Berlin);
        var end = TimeZoneInfo.ConvertTime(_nextStart + Quarter, Berlin);
        _nextStart += Quarter;

        var noise = 0.85 + (0.3 * _random.NextDouble());
        var kwh = Math.Round((decimal)(TypicalKwh(start) * noise), 3, MidpointRounding.AwayFromZero);
        return new LiveMeterReading(++_sequence, start, end, kwh);
    }

    /// <summary>
    /// Expected energy of the quarter-hour starting at <paramref name="localStart"/>: a low night base, a breakfast
    /// peak and a larger evening peak, averaging roughly 3,500 kWh a year.
    /// </summary>
    internal static double TypicalKwh(DateTimeOffset localStart)
    {
        var hour = localStart.Hour + (localStart.Minute / 60.0);
        const double nightBase = 0.045;
        var morning = 0.06 * Bump(hour, centre: 7.5, width: 1.2);
        var midday = 0.035 * Bump(hour, centre: 12.5, width: 1.8);
        var evening = 0.13 * Bump(hour, centre: 19.0, width: 2.0);
        var daytime = hour is >= 6 and < 23 ? 0.03 : 0.0;
        return nightBase + daytime + morning + midday + evening;
    }

    private static double Bump(double hour, double centre, double width) =>
        Math.Exp(-Math.Pow((hour - centre) / width, 2));
}
