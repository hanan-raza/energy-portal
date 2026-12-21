using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;

namespace EnergyPortal.Api.Live;

/// <summary>Pushes the next simulated reading to every connected browser once per configured interval.</summary>
public sealed partial class LiveMeterBroadcaster(
    LiveMeterFeed feed,
    IHubContext<LiveMeterHub, ILiveMeterClient> hub,
    TimeProvider time,
    IOptions<LiveMeterOptions> options,
    ILogger<LiveMeterBroadcaster> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(options.Value.Interval, time);
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                var reading = feed.Advance();
                try
                {
                    await hub.Clients.All.Reading(reading);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    // One failed broadcast must not end the stream for good; the next tick tries again, and clients
                    // that missed a reading fill the gap from the buffer when they reconnect.
                    LogBroadcastFailed(logger, ex, reading.Sequence);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            // Normal shutdown.
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Broadcasting live meter reading {Sequence} failed")]
    private static partial void LogBroadcastFailed(ILogger logger, Exception exception, long sequence);
}
