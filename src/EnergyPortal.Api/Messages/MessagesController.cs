using System.Net.Http.Headers;
using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EnergyPortal.Api.Messages;

/// <summary>The EDIFACT message inbox: received market messages, their state and explanation, and uploads.</summary>
[ApiController]
// Market communication with other companies is back-office work; customers never see it.
[Authorize(Roles = PortalUser.StaffRole)]
public sealed class MessagesController(EdifactParserClient parser) : ControllerBase
{
    /// <summary>Largest upload accepted. A month of 15-minute values for 100 metering points is well under 2 MB.</summary>
    public const int MaxUploadBytes = 10 * 1024 * 1024;

    /// <summary>Received messages, newest first, for the inbox table.</summary>
    /// <param name="take">How many messages, 1 to 500.</param>
    /// <response code="200">The inbox; empty when nothing has arrived.</response>
    /// <response code="400"><paramref name="take"/> is out of range.</response>
    /// <response code="502">edifact-energy-parser is unavailable.</response>
    [HttpGet("bff/messages")]
    [ProducesResponseType<IReadOnlyList<MessageRow>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> List([FromQuery] int take = 100, CancellationToken cancellationToken = default)
    {
        if (take is < 1 or > 500)
        {
            ModelState.AddModelError(nameof(take), "Take must be between 1 and 500.");
            return ValidationProblem(ModelState);
        }

        var messages = await parser.GetMessagesAsync(take, cancellationToken);
        return Ok(messages.Select(MessageRow.From).ToList());
    }

    /// <summary>One message: state and history, rejection reasons, the raw text and its segment-by-segment explanation.</summary>
    /// <response code="200">The message. <c>segments</c> is null and <c>explanationError</c> says why when the text is not EDIFACT.</response>
    /// <response code="404">No message with this ID.</response>
    /// <response code="502">edifact-energy-parser is unavailable.</response>
    [HttpGet("bff/messages/{id:guid}")]
    [ProducesResponseType<MessageDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Get(Guid id, CancellationToken cancellationToken)
    {
        var statusTask = parser.FindMessageAsync(id, cancellationToken);
        var contentTask = parser.FindContentAsync(id, cancellationToken);
        var status = await statusTask;
        var content = await contentTask;
        if (status is null || content is null)
        {
            return Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown message", detail: $"No message with ID {id}.");
        }

        IReadOnlyList<ParserSegment>? segments = null;
        string? explanationError = null;
        try
        {
            segments = await parser.ExplainAsync(content, cancellationToken);
        }
        catch (UpstreamException ex) when (ex.UpstreamStatus == StatusCodes.Status422UnprocessableEntity)
        {
            // Garbage that was received and rejected is still worth showing; only the explanation is missing.
            explanationError = ex.UpstreamDetail ?? ex.UpstreamTitle ?? "The text cannot be split into EDIFACT segments.";
        }

        var types = segments?
            .Where(s => s.Segment == "UNH")
            .SelectMany(s => s.Fields.Where(f => f.Name == "Message type").Select(f => f.Value))
            .Distinct(StringComparer.Ordinal)
            .ToList() ?? [];

        return Ok(new MessageDetail(
            status.Id, status.State, status.History[0].At, types, status.Errors, status.History, content, segments, explanationError));
    }

    /// <summary>Uploads an EDIFACT file. The parser stores it, checks it and processes or rejects it.</summary>
    /// <remarks>The body is the file as it is (<c>text/plain</c>, with a charset for non-UTF-8 files).</remarks>
    /// <response code="201">The message was stored; <c>state</c> says whether it was processed or rejected, <c>errors</c> why.</response>
    /// <response code="400">The body is empty, or the parser cannot read it as text in the given charset.</response>
    /// <response code="413">The file is larger than 10 MB.</response>
    /// <response code="415">The body is not <c>text/plain</c>.</response>
    /// <response code="502">edifact-energy-parser is unavailable.</response>
    [HttpPost("bff/messages")]
    [Consumes("text/plain")]
    [RequestSizeLimit(MaxUploadBytes)]
    [ProducesResponseType<UploadResult>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status413PayloadTooLarge)]
    [ProducesResponseType(StatusCodes.Status415UnsupportedMediaType)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Upload(CancellationToken cancellationToken)
    {
        using var buffer = new MemoryStream();
        await Request.Body.CopyToAsync(buffer, cancellationToken);
        if (buffer.Length == 0)
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Empty file", detail: "The file contains no EDIFACT text.");
        }

        var contentType = MediaTypeHeaderValue.Parse(Request.ContentType!);
        try
        {
            var answer = await parser.ReceiveAsync(buffer.ToArray(), contentType, cancellationToken);
            var message = answer.Value;
            return Created($"/bff/messages/{message.Id}", new UploadResult(message.Id, message.State, message.Errors));
        }
        catch (UpstreamException ex) when (ex.UpstreamStatus == StatusCodes.Status400BadRequest)
        {
            // The parser could not decode the bytes (e.g. ISO 8859-1 sent as UTF-8): the file's fault, not an outage.
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "File not readable", detail: ex.UpstreamDetail ?? ex.UpstreamTitle);
        }
    }
}
