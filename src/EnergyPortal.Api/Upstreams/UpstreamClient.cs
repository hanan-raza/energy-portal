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

    /// <summary>GETs a text resource that may not exist: 404 gives <c>null</c>, other failures an <see cref="UpstreamException"/>.</summary>
    protected Task<string?> FindTextAsync(string path, CancellationToken cancellationToken) =>
        SendAsync<string>(path, notFoundIsNull: true, async (content, ct) => await content.ReadAsStringAsync(ct), cancellationToken);

    /// <summary>
    /// POSTs a body and reads the JSON answer together with its status code. <paramref name="answers"/> lists the
    /// non-success codes that are answers rather than failures, e.g. 422 for a message the service rejected.
    /// </summary>
    protected async Task<UpstreamAnswer<T>> PostAsync<T>(
        string path, HttpContent body, IReadOnlySet<HttpStatusCode> answers, CancellationToken cancellationToken)
    {
        var answer = await SendAsync(HttpMethod.Post, path, body, notFoundIsNull: false, answers,
            async (response, ct) => new UpstreamAnswer<T>(
                (int)response.StatusCode,
                await response.Content.ReadFromJsonAsync<T>(ct) ?? throw new JsonException("Empty body.")),
            cancellationToken);
        return answer!;
    }

    private Task<T?> SendAsync<T>(string path, bool notFoundIsNull, CancellationToken cancellationToken) =>
        SendAsync(path, notFoundIsNull, (content, ct) => content.ReadFromJsonAsync<T>(ct), cancellationToken);

    private Task<T?> SendAsync<T>(
        string path, bool notFoundIsNull, Func<HttpContent, CancellationToken, Task<T?>> read, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get, path, null, notFoundIsNull, answers: null, (response, ct) => read(response.Content, ct), cancellationToken);

    private async Task<T?> SendAsync<T>(
        HttpMethod method,
        string path,
        HttpContent? body,
        bool notFoundIsNull,
        IReadOnlySet<HttpStatusCode>? answers,
        Func<HttpResponseMessage, CancellationToken, Task<T?>> read,
        CancellationToken cancellationToken)
    {
        try
        {
            using var request = new HttpRequestMessage(method, new Uri(path, UriKind.Relative)) { Content = body };
            using var response = await Http.SendAsync(request, cancellationToken);
            if (notFoundIsNull && response.StatusCode == HttpStatusCode.NotFound)
            {
                return default;
            }

            if (!response.IsSuccessStatusCode && answers?.Contains(response.StatusCode) != true)
            {
                var problem = await ReadProblemAsync(response.Content, cancellationToken);
                throw new UpstreamException(Service, $"{Service} answered {(int)response.StatusCode} for {path}.")
                {
                    UpstreamStatus = (int)response.StatusCode,
                    UpstreamTitle = problem?.Title,
                    UpstreamDetail = problem?.Detail,
                };
            }

            return await read(response, cancellationToken);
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

/// <summary>A service's JSON answer with its status code, for calls where more than one code is a valid answer.</summary>
public sealed record UpstreamAnswer<T>(int StatusCode, T Value);
