using System.Net;
using System.Net.Http.Headers;
using System.Text;

namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for edifact-energy-parser: market communication messages (Marktkommunikation) such as MSCONS and UTILMD.</summary>
public sealed class EdifactParserClient(HttpClient http) : UpstreamClient(http, ServiceName)
{
    public const string ServiceName = "edifact-energy-parser";

    // A rejected message is still a stored message with an ID: the parser says so with 422, not with an error.
    private static readonly HashSet<HttpStatusCode> ReceiveAnswers = [HttpStatusCode.UnprocessableEntity];

    /// <summary>The inbox, newest first.</summary>
    public Task<IReadOnlyList<ParserMessageSummary>> GetMessagesAsync(int take, CancellationToken cancellationToken) =>
        GetJsonAsync<IReadOnlyList<ParserMessageSummary>>($"api/messages?take={take}", cancellationToken);

    /// <summary>State, errors and history of one message; <c>null</c> if the parser does not know it.</summary>
    public Task<ParserMessageStatus?> FindMessageAsync(Guid id, CancellationToken cancellationToken) =>
        FindJsonAsync<ParserMessageStatus>($"api/messages/{id}", cancellationToken);

    /// <summary>The raw EDIFACT as received; <c>null</c> if the parser does not know the message.</summary>
    public Task<string?> FindContentAsync(Guid id, CancellationToken cancellationToken) =>
        FindTextAsync($"api/messages/{id}/content", cancellationToken);

    /// <summary>
    /// Hands an uploaded file to the parser as it came, bytes and charset unchanged: a UNOC file may be
    /// ISO 8859-1, and only the parser knows how to read it.
    /// </summary>
    public Task<UpstreamAnswer<ParserMessageStatus>> ReceiveAsync(byte[] content, MediaTypeHeaderValue contentType, CancellationToken cancellationToken)
    {
        var body = new ByteArrayContent(content);
        body.Headers.ContentType = contentType;
        return PostAsync<ParserMessageStatus>("api/messages", body, ReceiveAnswers, cancellationToken);
    }

    /// <summary>
    /// Explains EDIFACT segment by segment. Text that cannot be split into segments is an
    /// <see cref="UpstreamException"/> with <see cref="UpstreamException.UpstreamStatus"/> 422.
    /// </summary>
    public async Task<IReadOnlyList<ParserSegment>> ExplainAsync(string content, CancellationToken cancellationToken) =>
        (await PostAsync<IReadOnlyList<ParserSegment>>(
            "api/messages/explain", new StringContent(content, Encoding.UTF8, "text/plain"), new HashSet<HttpStatusCode>(), cancellationToken)).Value;
}

/// <summary>One inbox row as edifact-energy-parser sends it.</summary>
public sealed record ParserMessageSummary(
    Guid Id,
    DateTimeOffset ReceivedAt,
    string State,
    IReadOnlyList<string> MessageTypes,
    string? Sender,
    string? ControlReference,
    int ErrorCount);

/// <summary>Where a message stands in the parser's workflow.</summary>
public sealed record ParserMessageStatus(Guid Id, string State, IReadOnlyList<ParserMessageError> Errors, IReadOnlyList<ParserStateChange> History);

/// <summary>A rejection reason (Ablehnungsgrund) and the segment it is about.</summary>
public sealed record ParserMessageError(string Segment, string Message);

/// <summary>One step of a message's history; <see cref="From"/> is null for the receipt.</summary>
public sealed record ParserStateChange(string? From, string To, DateTimeOffset At);

/// <summary>One explained segment.</summary>
public sealed record ParserSegment(string Segment, string Description, IReadOnlyList<ParserField> Fields);

/// <summary>One explained value of a segment.</summary>
public sealed record ParserField(string Name, string Value, string Meaning);
