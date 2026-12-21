using EnergyPortal.Api.Upstreams;

namespace EnergyPortal.Api.Consumption;

/// <summary>The bucket lengths the charts offer, as the portal names them in its URLs.</summary>
public static class ConsumptionGranularity
{
    public const string Daily = "daily";
    public const string Monthly = "monthly";

    /// <summary>meter-data-service's name for the bucket, or <c>null</c> for anything the charts do not offer.</summary>
    public static string? ToMeterDataBucket(string? granularity) => granularity?.ToLowerInvariant() switch
    {
        Daily => "Day",
        Monthly => "Month",
        _ => null,
    };
}

/// <summary>Everything one consumption chart shows: the bars or line points and the summary card.</summary>
/// <param name="Direction"><c>Consumption</c> or <c>Generation</c>; for a PV plant the energy was fed in (Einspeisung).</param>
/// <param name="Granularity"><c>daily</c> or <c>monthly</c>.</param>
/// <param name="TotalKwh">Energy over the whole period.</param>
/// <param name="CompletenessPercent">Share of the period's 15-minute intervals that have a value.</param>
/// <param name="MeasuredPercent">Share of them that were measured rather than substituted (Ersatzwert).</param>
/// <param name="Points">One per day or month that has values, in time order.</param>
public sealed record ConsumptionChart(
    string MarketLocationId,
    string Direction,
    string Granularity,
    DateOnly From,
    DateOnly To,
    decimal TotalKwh,
    decimal CompletenessPercent,
    decimal MeasuredPercent,
    IReadOnlyList<ConsumptionPoint> Points)
{
    public static ConsumptionChart Create(MeterConsumptionReport report, string granularity)
    {
        ArgumentNullException.ThrowIfNull(report);
        return new ConsumptionChart(
            report.MarketLocationId,
            report.Direction,
            granularity,
            report.From,
            report.To,
            report.TotalEnergyKwh,
            report.CompletenessPercent,
            report.MeasuredPercent,
            [.. report.Totals.Select(ConsumptionPoint.From)]);
    }
}

/// <summary>One bar or line point.</summary>
/// <param name="Day">German calendar day the bucket starts on; for a month, its first day inside the period.</param>
/// <param name="EnergyKwh">Energy of the bucket.</param>
/// <param name="CompletenessPercent">
/// Stored 15-minute values as a share of the intervals the bucket has. Below 100 the bar is lower because values are
/// missing (e.g. the current month), not because less energy was used; the chart marks such points.
/// </param>
public sealed record ConsumptionPoint(DateOnly Day, decimal EnergyKwh, decimal CompletenessPercent)
{
    private static readonly TimeSpan Interval = TimeSpan.FromMinutes(15);

    public static ConsumptionPoint From(MeterEnergyTotal total)
    {
        ArgumentNullException.ThrowIfNull(total);
        // Elapsed time, not the clock: the spring-forward day has 92 intervals and the fall-back day 100.
        var expected = (int)((total.End - total.Start) / Interval);
        var percent = expected == 0 ? 0m : decimal.Round(total.Intervals * 100m / expected, 2, MidpointRounding.AwayFromZero);
        return new ConsumptionPoint(GermanCalendar.DayOf(total.Start), total.EnergyKwh, percent);
    }
}

/// <summary>Calendar days as they are in Germany (Europe/Berlin), whatever zone the server runs in.</summary>
public static class GermanCalendar
{
    private static readonly TimeZoneInfo Berlin = TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");

    /// <summary>
    /// The German calendar day of an instant. The browser only ever sees these days, so it needs no time-zone rules:
    /// a day that starts at 00:00+01:00 is still that day when the server or the viewer is in another zone.
    /// </summary>
    public static DateOnly DayOf(DateTimeOffset instant) => DateOnly.FromDateTime(ToGermanTime(instant).DateTime);

    /// <summary>The instant on the German clock, with the offset in effect then (+01:00 or +02:00).</summary>
    public static DateTimeOffset ToGermanTime(DateTimeOffset instant) => TimeZoneInfo.ConvertTime(instant, Berlin);
}
