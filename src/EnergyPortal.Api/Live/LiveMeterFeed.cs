using Microsoft.Extensions.Options;

namespace EnergyPortal.Api.Live;

/// <summary>
/// The simulated meter plus the last day of its readings. A browser that opens the page, or reconnects, reads the
/// buffer first, so its chart is full at once instead of filling up one point every few seconds.
/// </summary>
public sealed class LiveMeterFeed
{
    /// <summary>One day of quarter-hours (96 on a normal day).</summary>
    public const int Capacity = 96;

    private readonly SyntheticMeter _meter;
    private readonly Queue<LiveMeterReading> _recent = new(Capacity);
    private readonly Lock _gate = new();

    public LiveMeterFeed(TimeProvider time, IOptions<LiveMeterOptions> options)
    {
        // The history ends at the current quarter-hour, so the first screen shows "the last 24 hours"; after that the
        // simulated clock runs ahead of real time at one quarter-hour per push.
        var now = time.GetUtcNow();
        var currentQuarter = new DateTimeOffset(now.Ticks - (now.Ticks % TimeSpan.FromMinutes(15).Ticks), TimeSpan.Zero);
        _meter = new SyntheticMeter(currentQuarter.AddMinutes(-15 * Capacity), options.Value.Seed);
        for (var i = 0; i < Capacity; i++)
        {
            _recent.Enqueue(_meter.Next());
        }
    }

    public IReadOnlyList<LiveMeterReading> Recent()
    {
        lock (_gate)
        {
            return [.. _recent];
        }
    }

    public LiveMeterReading Advance()
    {
        lock (_gate)
        {
            var reading = _meter.Next();
            if (_recent.Count == Capacity)
            {
                _recent.Dequeue();
            }

            _recent.Enqueue(reading);
            return reading;
        }
    }
}
