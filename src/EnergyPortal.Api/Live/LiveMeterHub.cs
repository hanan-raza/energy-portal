using Microsoft.AspNetCore.SignalR;

namespace EnergyPortal.Api.Live;

/// <summary>What the server calls on a connected browser.</summary>
public interface ILiveMeterClient
{
    Task Reading(LiveMeterReading reading);
}

/// <summary>
/// SignalR hub the browser connects to for live meter values. New readings are pushed by
/// <see cref="LiveMeterBroadcaster"/>; the one method a client calls is <see cref="GetRecent"/>, to fill its chart on
/// connect and after a reconnect.
/// </summary>
public sealed class LiveMeterHub(LiveMeterFeed feed) : Hub<ILiveMeterClient>
{
    public const string Path = "/hubs/live-meter";

    public IReadOnlyList<LiveMeterReading> GetRecent() => feed.Recent();
}
