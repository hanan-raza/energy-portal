namespace EnergyPortal.Api.Forecast;

/// <summary>Energy of one German calendar day as meter-data-service reported it.</summary>
/// <param name="CompletenessPercent">Stored 15-minute values as a share of the day's intervals.</param>
public sealed record DailyEnergy(DateOnly Day, decimal EnergyKwh, decimal CompletenessPercent);

/// <summary>A gap-free daily series ready for the forecaster.</summary>
/// <param name="FilledDays">Days that were missing or incomplete and were interpolated.</param>
public sealed record ForecastHistory(DateOnly From, DateOnly To, IReadOnlyList<decimal> Values, int FilledDays)
{
    public int Days => Values.Count;

    /// <summary>
    /// Builds the series from the first to the last <em>complete</em> day. A partly stored day would read as a drop in
    /// use, and the current day is always partial, so incomplete days inside the series are interpolated between their
    /// complete neighbours and incomplete days at the end are left out. Returns <c>null</c> without any complete day.
    /// </summary>
    /// <param name="days">The days as reported, in any order.</param>
    /// <param name="maxDays">Keep only the newest this many days; gaps before them are not counted.</param>
    public static ForecastHistory? Build(IEnumerable<DailyEnergy> days, int maxDays = int.MaxValue)
    {
        ArgumentNullException.ThrowIfNull(days);
        var complete = days.Where(d => d.CompletenessPercent >= 100m).OrderBy(d => d.Day).ToList();
        if (complete.Count == 0)
        {
            return null;
        }

        var series = new List<(decimal Kwh, bool Filled)>();
        for (var i = 0; i < complete.Count; i++)
        {
            var day = complete[i];
            if (i > 0)
            {
                var previous = complete[i - 1];
                var gap = day.Day.DayNumber - previous.Day.DayNumber;
                for (var step = 1; step < gap; step++)
                {
                    series.Add((decimal.Round(previous.EnergyKwh + ((day.EnergyKwh - previous.EnergyKwh) * step / gap), 3), true));
                }
            }

            series.Add((day.EnergyKwh, false));
        }

        var kept = series.Skip(Math.Max(0, series.Count - maxDays)).ToList();
        var last = complete[^1].Day;
        return new ForecastHistory(last.AddDays(1 - kept.Count), last, [.. kept.Select(d => d.Kwh)], kept.Count(d => d.Filled));
    }
}
