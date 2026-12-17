namespace EnergyPortal.Api.Upstreams;

/// <summary>
/// A backend service could not deliver: not reachable, too slow, or answered with an error. The portal answers
/// 502 for it, so the browser can tell "the data does not exist" (404) from "the service behind it failed".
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
}
