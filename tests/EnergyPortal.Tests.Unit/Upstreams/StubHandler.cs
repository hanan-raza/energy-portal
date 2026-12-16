using System.Net;

namespace EnergyPortal.Tests.Unit.Upstreams;

/// <summary>Answers every request with a fixed status code, or fails like a service that is not running.</summary>
internal sealed class StubHandler : HttpMessageHandler
{
    private readonly HttpStatusCode? _status;

    private StubHandler(HttpStatusCode? status) => _status = status;

    public int Requests { get; private set; }

    public Uri? LastRequestUri { get; private set; }

    public static StubHandler Answering(HttpStatusCode status) => new(status);

    /// <summary>Throws what <see cref="HttpClient"/> throws when nothing listens on the port.</summary>
    public static StubHandler Down() => new(null);

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Requests++;
        LastRequestUri = request.RequestUri;
        return _status is { } status
            ? Task.FromResult(new HttpResponseMessage(status))
            : throw new HttpRequestException("No connection could be made because the target machine actively refused it.");
    }
}
