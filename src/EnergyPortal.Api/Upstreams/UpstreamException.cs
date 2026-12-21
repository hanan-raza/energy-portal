namespace EnergyPortal.Api.Upstreams;

/// <summary>
/// A backend service could not deliver: not reachable, too slow, or answered with an error. The portal answers
/// 502 for it, so the browser can tell "the data does not exist" (404) from "the service behind it failed".
/// An endpoint may instead pass on a status that means something to the page, such as 409, from <see cref="UpstreamStatus"/>.
/// </summary>
public sealed class UpstreamException : Exception
{
    public UpstreamException()
    {
        Service = string.Empty;
    }

    public UpstreamException(string message)
        : base(message)
    {
        Service = string.Empty;
    }

    public UpstreamException(string message, Exception innerException)
        : base(message, innerException)
    {
        Service = string.Empty;
    }

    public UpstreamException(string service, string message, Exception? innerException = null)
        : base(message, innerException)
    {
        Service = service;
    }

    /// <summary>Name of the backend service that failed, e.g. <c>energy-billing-engine</c>.</summary>
    public string Service { get; }

    /// <summary>The HTTP status the service answered with; <c>null</c> when it did not answer (unreachable, timeout).</summary>
    public int? UpstreamStatus { get; init; }

    /// <summary>Title of the service's problem details, if it sent any.</summary>
    public string? UpstreamTitle { get; init; }

    /// <summary>Detail of the service's problem details, if it sent any.</summary>
    public string? UpstreamDetail { get; init; }
}
