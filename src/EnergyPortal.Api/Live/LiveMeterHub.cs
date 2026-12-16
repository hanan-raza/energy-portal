using Microsoft.AspNetCore.SignalR;

namespace EnergyPortal.Api.Live;

/// <summary>
/// SignalR hub the browser connects to for live meter values. The server pushes to clients, so the hub
/// itself has no client-callable methods; the meter stream that pushes the values is added separately.
/// </summary>
public sealed class LiveMeterHub : Hub
{
    public const string Path = "/hubs/live-meter";
}
