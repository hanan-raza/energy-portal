using System.Net;
using System.Net.Http.Json;

namespace EnergyPortal.Tests.Unit.Upstreams;

/// <summary>A fake backend service: answers from a function of the request, or fails like a service that is not running.</summary>
internal sealed class StubHandler : HttpMessageHandler
{
    private readonly Func<HttpRequestMessage, HttpResponseMessage>? _answer;

    private StubHandler(Func<HttpRequestMessage, HttpResponseMessage>? answer) => _answer = answer;

    public int Requests { get; private set; }

    public Uri? LastRequestUri { get; private set; }

    /// <summary>Every request gets the same status code and no body.</summary>
    public static StubHandler Answering(HttpStatusCode status) => new(_ => new HttpResponseMessage(status));

    /// <summary>Answers by path (e.g. <c>/api/billing/customers</c>) with a JSON body; unknown paths get 404.</summary>
    public static StubHandler Json(params (string Path, object Body)[] routes) => new(request =>
    {
        foreach (var (path, body) in routes)
        {
            if (request.RequestUri!.AbsolutePath == path)
            {
                return new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(body) };
            }
        }

        return new HttpResponseMessage(HttpStatusCode.NotFound);
    });

    /// <summary>Answers each request with whatever <paramref name="answer"/> builds, e.g. an error body or a file.</summary>
    public static StubHandler Responding(Func<HttpRequestMessage, HttpResponseMessage> answer) => new(answer);

    /// <summary>Throws what <see cref="HttpClient"/> throws when nothing listens on the port.</summary>
    public static StubHandler Down() => new(null);

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Requests++;
        LastRequestUri = request.RequestUri;
        return _answer is null
            ? throw new HttpRequestException("No connection could be made because the target machine actively refused it.")
            : Task.FromResult(_answer(request));
    }
}
