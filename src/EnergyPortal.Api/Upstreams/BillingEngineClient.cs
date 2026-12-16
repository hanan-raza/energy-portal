namespace EnergyPortal.Api.Upstreams;

/// <summary>Client for energy-billing-engine: invoices (Rechnungen), their calculation trees and tariff comparison (Tarifvergleich).</summary>
public sealed class BillingEngineClient(HttpClient http) : UpstreamClient(http)
{
    public const string ServiceName = "energy-billing-engine";
}
