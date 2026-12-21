using EnergyPortal.Api.Upstreams;

namespace EnergyPortal.Api.Messages;

/// <summary>One row of the message inbox (Posteingang Marktkommunikation).</summary>
/// <param name="ReceivedAt">Arrival time in UTC; the page shows it in German time.</param>
/// <param name="State">Received, Validated, Processed or Rejected.</param>
/// <param name="MessageTypes">EDIFACT message types in the interchange, e.g. MSCONS; empty if the text was unreadable.</param>
/// <param name="Sender">Market partner ID of the sender (Absender-Codenummer), from UNB.</param>
/// <param name="ControlReference">Interchange control reference (Datenaustauschreferenz), from UNB.</param>
public sealed record MessageRow(
    Guid Id,
    DateTimeOffset ReceivedAt,
    string State,
    IReadOnlyList<string> MessageTypes,
    string? Sender,
    string? ControlReference,
    int ErrorCount)
{
    public static MessageRow From(ParserMessageSummary s) =>
        new(s.Id, s.ReceivedAt, s.State, s.MessageTypes, s.Sender, s.ControlReference, s.ErrorCount);
}

/// <summary>Everything the message page shows, from three parser calls.</summary>
/// <param name="MessageTypes">From the explanation's UNH segments; empty if the text could not be explained.</param>
/// <param name="Content">The raw EDIFACT as received.</param>
/// <param name="Segments">The segment-by-segment explanation; <c>null</c> when the text is not EDIFACT.</param>
/// <param name="ExplanationError">Why there is no explanation (line and column), when <paramref name="Segments"/> is null.</param>
public sealed record MessageDetail(
    Guid Id,
    string State,
    DateTimeOffset ReceivedAt,
    IReadOnlyList<string> MessageTypes,
    IReadOnlyList<ParserMessageError> Errors,
    IReadOnlyList<ParserStateChange> History,
    string Content,
    IReadOnlyList<ParserSegment>? Segments,
    string? ExplanationError);

/// <summary>What an upload led to: the new message's ID and state, and the reasons if it was rejected.</summary>
public sealed record UploadResult(Guid Id, string State, IReadOnlyList<ParserMessageError> Errors);
