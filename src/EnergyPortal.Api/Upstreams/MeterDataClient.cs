using System.Globalization;

namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for meter-data-service: 15-minute values per market location (Marktlokation, MaLo).</summary>
public sealed class MeterDataClient(HttpClient http) : UpstreamClient(http, ServiceName)
{
    public const string ServiceName = "meter-data-service";

    /// <summary>
    /// Energy of a market location over German calendar days, summed per <paramref name="bucket"/>
    /// (<c>Day</c> or <c>Month</c>); <c>null</c> if meter-data-service does not know the market location.
    /// </summary>
    public Task<MeterConsumptionReport?> FindConsumptionAsync(
        string maLoId, DateOnly from, DateOnly to, string bucket, CancellationToken cancellationToken) =>
        FindJsonAsync<MeterConsumptionReport>(
            string.Create(
                CultureInfo.InvariantCulture,
                $"api/market-locations/{Uri.EscapeDataString(maLoId)}/consumption?from={from:yyyy-MM-dd}&to={to:yyyy-MM-dd}&granularity={bucket}"),
            cancellationToken);

    /// <summary>
    /// The stored 15-minute values (Lastgang) of a market location with their status; <c>null</c> if meter-data-service
    /// does not know the market location. Intervals without a value are left out.
    /// </summary>
    public Task<MeterSeries?> FindQuarterHoursAsync(string maLoId, DateOnly from, DateOnly to, CancellationToken cancellationToken) =>
        FindJsonAsync<MeterSeries>(
            string.Create(
                CultureInfo.InvariantCulture,
                $"api/market-locations/{Uri.EscapeDataString(maLoId)}/measurements?from={from:yyyy-MM-dd}&to={to:yyyy-MM-dd}&granularity=QuarterHour"),
            cancellationToken);
}

/// <summary>Energy series of meter-data-service at 15-minute granularity.</summary>
public sealed record MeterSeries(string MarketLocationId, string ObisCode, DateOnly From, DateOnly To, IReadOnlyList<MeterPoint> Points);

/// <summary>One stored 15-minute value; <see cref="Start"/> carries the German offset in effect at that instant.</summary>
/// <param name="Status"><c>Measured</c>, <c>Estimated</c> or <c>Replaced</c> (substitute value, Ersatzwert).</param>
public sealed record MeterPoint(DateTimeOffset Start, DateTimeOffset End, decimal EnergyKwh, string? Status);

/// <summary>Consumption report of meter-data-service (Energiemenge im Auswertungszeitraum).</summary>
/// <param name="Direction"><c>Consumption</c> or <c>Generation</c> (feed-in, Einspeisung).</param>
/// <param name="CompletenessPercent">Stored 15-minute values as a share of the intervals the period has.</param>
/// <param name="MeasuredPercent">Values with status <c>Measured</c> as a share of the intervals the period has.</param>
public sealed record MeterConsumptionReport(
    string MarketLocationId,
    string Direction,
    DateOnly From,
    DateOnly To,
    string Granularity,
    decimal TotalEnergyKwh,
    int Intervals,
    int ExpectedIntervals,
    int MeasuredIntervals,
    decimal CompletenessPercent,
    decimal MeasuredPercent,
    IReadOnlyList<MeterEnergyTotal> Totals);

/// <summary>Energy of one bucket; <see cref="Start"/> carries the German offset in effect at that instant.</summary>
public sealed record MeterEnergyTotal(DateTimeOffset Start, DateTimeOffset End, decimal EnergyKwh, int Intervals, int MeasuredIntervals);
