using Microsoft.ML;
using Microsoft.ML.Transforms.TimeSeries;

namespace EnergyPortal.Api.Forecast;

/// <summary>One forecast day: the expected energy and the band it falls in with the configured confidence.</summary>
public sealed record ForecastValue(decimal EnergyKwh, decimal LowerKwh, decimal UpperKwh);

/// <summary>
/// Daily energy forecast (Verbrauchsprognose) with singular spectrum analysis (SSA) from ML.NET. SSA splits the
/// history into trend, periodic parts and noise; the weekly rhythm of a household (weekends differ) is the periodic part
/// that matters most for a few days ahead.
/// </summary>
public static class SsaForecaster
{
    /// <summary>Fewer days than this and SSA has not seen enough weeks to tell rhythm from noise.</summary>
    public const int MinimumHistoryDays = 31;

    /// <summary>
    /// Thirteen weeks. A backtest on the dev data (forecasting each of the last three weeks) showed a whole year makes
    /// things worse: the seasonal trend swamps the weekly rhythm and the forecast goes flat. With a quarter the error
    /// was a third of "same as last week" for a household (0.07 vs 0.23 kWh/day) and still lower for a PV plant.
    /// </summary>
    public const int TrainingDays = 13 * 7;

    /// <summary>Two weeks: the window must be longer than the weekly period SSA is meant to find.</summary>
    private const int WindowSize = 14;

    public const float ConfidenceLevel = 0.95f;

    /// <param name="history">Energy per day, oldest first, without gaps; only the last <see cref="TrainingDays"/> are used.</param>
    /// <param name="horizon">Days to forecast after the last history day.</param>
    /// <param name="floorAtZero">
    /// True for energy that cannot be negative (consumption, feed-in): the lower bound of a wide band is cut at 0.
    /// </param>
    public static IReadOnlyList<ForecastValue> Forecast(IReadOnlyList<decimal> history, int horizon, bool floorAtZero = true)
    {
        ArgumentNullException.ThrowIfNull(history);
        ArgumentOutOfRangeException.ThrowIfLessThan(history.Count, MinimumHistoryDays);
        ArgumentOutOfRangeException.ThrowIfLessThan(horizon, 1);

        // A fixed seed: the same history gives the same forecast, which keeps the cache honest and the tests stable.
        var ml = new MLContext(seed: 0);
        var training = history.Skip(Math.Max(0, history.Count - TrainingDays)).ToList();
        var data = ml.Data.LoadFromEnumerable(training.Select(kwh => new DailyEnergy { EnergyKwh = (float)kwh }));
        var pipeline = ml.Forecasting.ForecastBySsa(
            outputColumnName: nameof(DailyForecast.EnergyKwh),
            inputColumnName: nameof(DailyEnergy.EnergyKwh),
            windowSize: WindowSize,
            seriesLength: Math.Min(training.Count, 8 * 7),
            trainSize: training.Count,
            horizon: horizon,
            confidenceLevel: ConfidenceLevel,
            confidenceLowerBoundColumn: nameof(DailyForecast.LowerKwh),
            confidenceUpperBoundColumn: nameof(DailyForecast.UpperKwh));

        using var engine = pipeline.Fit(data).CreateTimeSeriesEngine<DailyEnergy, DailyForecast>(ml);
        var forecast = engine.Predict();

        return [.. Enumerable.Range(0, horizon).Select(i =>
        {
            var value = Kwh(forecast.EnergyKwh[i]);
            var lower = Kwh(forecast.LowerKwh[i]);
            var upper = Kwh(forecast.UpperKwh[i]);
            return floorAtZero
                ? new ForecastValue(Math.Max(value, 0m), Math.Max(lower, 0m), Math.Max(upper, 0m))
                : new ForecastValue(value, lower, upper);
        })];
    }

    private static decimal Kwh(float value) => decimal.Round((decimal)value, 3, MidpointRounding.AwayFromZero);

    private sealed class DailyEnergy
    {
        public float EnergyKwh { get; set; }
    }

    private sealed class DailyForecast
    {
        public float[] EnergyKwh { get; set; } = [];

        public float[] LowerKwh { get; set; } = [];

        public float[] UpperKwh { get; set; } = [];
    }
}
