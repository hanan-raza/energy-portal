using EnergyPortal.Api.Consumption;
using EnergyPortal.Api.Upstreams;
using Microsoft.Extensions.Caching.Memory;

namespace EnergyPortal.Api.Forecast;

/// <summary>
/// Trains an SSA model on a market location's last year of daily energy from meter-data-service and forecasts the days
/// after it. Training takes a noticeable fraction of a second and the history changes at most once a day, so results
/// are cached for an hour.
/// </summary>
public sealed partial class ForecastService(
    MeterDataClient meterData,
    IMemoryCache cache,
    TimeProvider time,
    ILogger<ForecastService> logger)
{
    public static readonly TimeSpan CacheDuration = TimeSpan.FromHours(1);

    /// <summary>
    /// Days asked from meter-data-service: the training quarter plus a margin, so a few incomplete days at the end (the
    /// latest import is often partial) still leave a full quarter.
    /// </summary>
    public const int RequestedDays = SsaForecaster.TrainingDays + 28;

    public async Task<ForecastResult> ForecastAsync(string maLoId, int days, CancellationToken cancellationToken)
    {
        var key = (nameof(ForecastService), maLoId, days);
        var now = time.GetUtcNow();

        // The expiry is checked against TimeProvider here rather than left to MemoryCache, which only knows the system
        // clock; the cache's own expiration just frees the memory.
        if (cache.TryGetValue(key, out CachedForecast? cached) && cached is not null && now < cached.ExpiresAt)
        {
            return cached.Result;
        }

        var result = await TrainAsync(maLoId, days, cancellationToken);
        cache.Set(key, new CachedForecast(result, now + CacheDuration), CacheDuration);
        return result;
    }

    private async Task<ForecastResult> TrainAsync(string maLoId, int days, CancellationToken cancellationToken)
    {
        var now = time.GetUtcNow();
        var today = GermanCalendar.DayOf(now);
        var report = await meterData.FindConsumptionAsync(maLoId, today.AddDays(-RequestedDays), today.AddDays(-1), "Day", cancellationToken);
        if (report is null)
        {
            return new ForecastResult.UnknownMarketLocation();
        }

        var daily = report.Totals.Select(ConsumptionPoint.From).Select(p => new DailyEnergy(p.Day, p.EnergyKwh, p.CompletenessPercent));
        var history = ForecastHistory.Build(daily, SsaForecaster.TrainingDays);
        if (history is null || history.Days < SsaForecaster.MinimumHistoryDays)
        {
            return new ForecastResult.NotEnoughHistory(history?.Days ?? 0);
        }

        var values = SsaForecaster.Forecast(history.Values, days);
        LogTrained(logger, maLoId, history.Days, history.FilledDays, days);
        return new ForecastResult.Ready(new ConsumptionForecast(
            report.MarketLocationId,
            report.Direction,
            history.From,
            history.To,
            history.Days,
            history.FilledDays,
            (int)Math.Round(SsaForecaster.ConfidenceLevel * 100),
            now,
            [.. values.Select((v, i) => new ForecastPoint(history.To.AddDays(i + 1), v.EnergyKwh, v.LowerKwh, v.UpperKwh))]));
    }

    private sealed record CachedForecast(ForecastResult Result, DateTimeOffset ExpiresAt);

    [LoggerMessage(Level = LogLevel.Information,
        Message = "Trained SSA forecast for {MaLoId} on {HistoryDays} days ({FilledDays} interpolated), {Horizon} days ahead")]
    private static partial void LogTrained(ILogger logger, string maLoId, int historyDays, int filledDays, int horizon);
}
