namespace EnergyPortal.Api.Forecast;

/// <summary>Daily energy forecast for one market location (Prognose), drawn over the consumption chart.</summary>
/// <param name="Direction"><c>Consumption</c> or <c>Generation</c> (feed-in).</param>
/// <param name="HistoryFrom">First day the model was trained on.</param>
/// <param name="HistoryTo">Last complete day of history; the forecast starts the day after.</param>
/// <param name="FilledDays">History days that were missing or incomplete and were interpolated before training.</param>
/// <param name="ConfidencePercent">Probability that a day's energy falls between its lower and upper bound.</param>
/// <param name="TrainedAt">When the model was trained; forecasts are cached for an hour.</param>
public sealed record ConsumptionForecast(
    string MarketLocationId,
    string Direction,
    DateOnly HistoryFrom,
    DateOnly HistoryTo,
    int HistoryDays,
    int FilledDays,
    int ConfidencePercent,
    DateTimeOffset TrainedAt,
    IReadOnlyList<ForecastPoint> Points);

/// <summary>One forecast day.</summary>
public sealed record ForecastPoint(DateOnly Day, decimal EnergyKwh, decimal LowerKwh, decimal UpperKwh);

/// <summary>What a forecast request came to.</summary>
public abstract record ForecastResult
{
    private ForecastResult()
    {
    }

    public sealed record Ready(ConsumptionForecast Forecast) : ForecastResult;

    /// <summary>meter-data-service does not know the market location.</summary>
    public sealed record UnknownMarketLocation : ForecastResult;

    /// <summary>Fewer complete days than the model needs.</summary>
    public sealed record NotEnoughHistory(int HistoryDays) : ForecastResult;
}
