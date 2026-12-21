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
        SendAsync(path, notFoundIsNull: true, (content, ct) => content.ReadFromJsonAsync<T>(ct), cancellationToken);

    /// <summary>GETs a file (e.g. a PDF) that may not exist: 404 gives <c>null</c>, other failures an <see cref="UpstreamException"/>.</summary>
    protected Task<UpstreamFile?> FindFileAsync(string path, CancellationToken cancellationToken) =>
        SendAsync<UpstreamFile>(
            path,
            notFoundIsNull: true,
            async (content, ct) => new UpstreamFile(
                await content.ReadAsByteArrayAsync(ct),
                content.Headers.ContentType?.MediaType ?? "application/octet-stream",
                content.Headers.ContentDisposition?.FileNameStar ?? content.Headers.ContentDisposition?.FileName?.Trim('"')),
            cancellationToken);

    private Task<T?> SendAsync<T>(string path, bool notFoundIsNull, CancellationToken cancellationToken) =>
        SendAsync(path, notFoundIsNull, (content, ct) => content.ReadFromJsonAsync<T>(ct), cancellationToken);

    private async Task<T?> SendAsync<T>(
        string path, bool notFoundIsNull, Func<HttpContent, CancellationToken, Task<T?>> read, CancellationToken cancellationToken)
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
                var problem = await ReadProblemAsync(response.Content, cancellationToken);
                throw new UpstreamException(Service, $"{Service} answered {(int)response.StatusCode} for {path}.")
                {
                    UpstreamStatus = (int)response.StatusCode,
                    UpstreamTitle = problem?.Title,
                    UpstreamDetail = problem?.Detail,
                };
            }

            return await read(response.Content, cancellationToken);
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

    // An error body is a bonus, not a requirement: a proxy or a crash may send HTML or nothing at all.
    private static async Task<UpstreamProblem?> ReadProblemAsync(HttpContent content, CancellationToken cancellationToken)
    {
        try
        {
            return await content.ReadFromJsonAsync<UpstreamProblem>(cancellationToken);
        }
        catch (Exception ex) when (ex is JsonException or NotSupportedException)
        {
            return null;
        }
    }
}

/// <summary>A file a service sent: its bytes, media type and suggested file name.</summary>
public sealed record UpstreamFile(byte[] Content, string ContentType, string? FileName);

/// <summary>The two fields of RFC 9457 problem details the portal passes on.</summary>
internal sealed record UpstreamProblem(string? Title, string? Detail);

/// <summary>The answer of one ping: HTTP status code and round-trip time.</summary>
public sealed record UpstreamPing(int StatusCode, TimeSpan Duration);
