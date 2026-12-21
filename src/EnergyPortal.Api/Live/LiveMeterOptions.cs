using System.ComponentModel.DataAnnotations;

namespace EnergyPortal.Api.Live;

/// <summary>Settings for the simulated smart meter behind the live page (section <c>LiveMeter</c>).</summary>
public sealed class LiveMeterOptions
{
    public const string Section = "LiveMeter";

    /// <summary>
    /// Wall-clock time between two pushed readings. Each reading still covers 15 minutes of simulated time, so the
    /// default of 5 s plays one day in 8 minutes: fast enough to watch the daily curve form during a demo.
    /// </summary>
    [Range(typeof(TimeSpan), "00:00:00.010", "01:00:00")]
    public TimeSpan Interval { get; set; } = TimeSpan.FromSeconds(5);

    /// <summary>Fixes the random noise for reproducible runs; empty gives a different curve on every start.</summary>
    public int? Seed { get; set; }
}
