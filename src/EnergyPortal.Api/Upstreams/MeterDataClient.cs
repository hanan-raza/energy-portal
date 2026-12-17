namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for meter-data-service: 15-minute values per market location (Marktlokation, MaLo).</summary>
public sealed class MeterDataClient(HttpClient http) : UpstreamClient(http, ServiceName)
{
    public const string ServiceName = "meter-data-service";
}
