namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for edifact-energy-parser: market communication messages (Marktkommunikation) such as MSCONS and UTILMD.</summary>
public sealed class EdifactParserClient(HttpClient http) : UpstreamClient(http, ServiceName)
{
    public const string ServiceName = "edifact-energy-parser";
}
