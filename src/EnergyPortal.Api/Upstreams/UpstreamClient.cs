using System.Diagnostics;

namespace EnergyPortal.Api.Upstreams;

/// <summary>
/// Common part of the typed clients for the backend services. Each service gets its own subclass, so the
/// page endpoints can ask for exactly the client they need and each has its own base address.
/// </summary>
public abstract class UpstreamClient(HttpClient http)
{
    protected HttpClient Http { get; } = http;

    /// <summary>
    /// Sends a GET to the service root and returns the status code; throws <see cref="HttpRequestException"/>
    /// when the service cannot be reached at all.
    /// </summary>
    /// <remarks>
    /// The services have no dedicated health endpoint yet, so any HTTP answer proves the process is up and
    /// serving. Only the headers are read: the body of the root path is irrelevant.
    /// </remarks>
    public async Task<UpstreamPing> PingAsync(CancellationToken cancellationToken)
    {
        var started = Stopwatch.GetTimestamp();
        using var request = new HttpRequestMessage(HttpMethod.Get, (Uri?)null);
        using var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        return new UpstreamPing((int)response.StatusCode, Stopwatch.GetElapsedTime(started));
    }
}

/// <summary>The answer of one ping: HTTP status code and round-trip time.</summary>
public sealed record UpstreamPing(int StatusCode, TimeSpan Duration);
