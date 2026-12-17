using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace EnergyPortal.Api.Upstreams;

/// <summary>
/// Common part of the typed clients for the backend services. Each service gets its own subclass, so the
/// page endpoints can ask for exactly the client they need and each has its own base address.
/// </summary>
public abstract class UpstreamClient(HttpClient http, string service)
{
    protected HttpClient Http { get; } = http;

    /// <summary>Name of the backend service, used in error messages.</summary>
    public string Service { get; } = service;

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

    /// <summary>GETs a resource that must exist; anything but success is an <see cref="UpstreamException"/>.</summary>
    protected async Task<T> GetJsonAsync<T>(string path, CancellationToken cancellationToken) =>
        await SendAsync<T>(path, notFoundIsNull: false, cancellationToken)
        ?? throw new UpstreamException(Service, $"{Service} returned an empty body for {path}.");

    /// <summary>GETs a resource that may not exist: 404 gives <c>null</c>, other failures an <see cref="UpstreamException"/>.</summary>
    protected Task<T?> FindJsonAsync<T>(string path, CancellationToken cancellationToken) =>
        SendAsync<T>(path, notFoundIsNull: true, cancellationToken);

    private async Task<T?> SendAsync<T>(string path, bool notFoundIsNull, CancellationToken cancellationToken)
    {
        try
        {
            using var response = await Http.GetAsync(new Uri(path, UriKind.Relative), cancellationToken);
            if (notFoundIsNull && response.StatusCode == HttpStatusCode.NotFound)
            {
                return default;
            }

            if (!response.IsSuccessStatusCode)
            {
                throw new UpstreamException(Service, $"{Service} answered {(int)response.StatusCode} for {path}.");
            }

            return await response.Content.ReadFromJsonAsync<T>(cancellationToken);
        }
        catch (HttpRequestException ex)
        {
            throw new UpstreamException(Service, $"{Service} is not reachable.", ex);
        }
        catch (JsonException ex)
        {
            throw new UpstreamException(Service, $"{Service} sent a response for {path} that does not match the expected shape.", ex);
        }
        catch (TaskCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            // HttpClient.Timeout fired; a cancelled browser request is not a service failure and is rethrown as is.
            throw new UpstreamException(Service, $"{Service} did not answer in time.", ex);
        }
    }
}

/// <summary>The answer of one ping: HTTP status code and round-trip time.</summary>
public sealed record UpstreamPing(int StatusCode, TimeSpan Duration);
