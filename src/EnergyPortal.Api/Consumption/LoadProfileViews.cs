using System.Globalization;
using EnergyPortal.Api.Upstreams;

namespace EnergyPortal.Api.Consumption;

/// <summary>A market location's 15-minute values (Lastgang), laid out by German day and clock time for the heat-map.</summary>
/// <param name="Direction"><c>Consumption</c> or <c>Generation</c>, from the series' OBIS code.</param>
/// <param name="Intervals">The stored values in time order; missing intervals are left out.</param>
public sealed record LoadProfile(string MarketLocationId, string Direction, DateOnly From, DateOnly To, IReadOnlyList<LoadProfileInterval> Intervals)
{
    // OBIS 1-1:2.x.x is energy delivered to the grid (feed-in); 1-1:1.x.x is energy drawn from it.
    private const string FeedInObisPrefix = "1-1:2.";

    public static LoadProfile Create(MeterSeries series)
    {
        ArgumentNullException.ThrowIfNull(series);
        return new LoadProfile(
            series.MarketLocationId,
            series.ObisCode.StartsWith(FeedInObisPrefix, StringComparison.Ordinal) ? "Generation" : "Consumption",
            series.From,
            series.To,
            [.. series.Points.Select(LoadProfileInterval.From)]);
    }
}

/// <summary>One 15-minute value at its place on the German clock.</summary>
/// <param name="Day">German calendar day.</param>
/// <param name="Hour">Local clock hour, 0–23. On the fall-back day, hour 2 occurs twice; <paramref name="UtcOffset"/> tells them apart.</param>
/// <param name="Minute">0, 15, 30 or 45.</param>
/// <param name="UtcOffset"><c>+01:00</c> (winter time) or <c>+02:00</c> (summer time).</param>
/// <param name="EnergyKwh">Energy of the quarter hour.</param>
/// <param name="Status"><c>Measured</c>, <c>Estimated</c> or <c>Replaced</c> (substitute value, Ersatzwert).</param>
public sealed record LoadProfileInterval(DateOnly Day, int Hour, int Minute, string UtcOffset, decimal EnergyKwh, string? Status)
{
    public static LoadProfileInterval From(MeterPoint point)
    {
        ArgumentNullException.ThrowIfNull(point);
        var local = GermanCalendar.ToGermanTime(point.Start);
        return new LoadProfileInterval(
            DateOnly.FromDateTime(local.DateTime),
            local.Hour,
            local.Minute,
            local.ToString("zzz", CultureInfo.InvariantCulture),
            point.EnergyKwh,
            point.Status);
    }
}
