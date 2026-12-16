using System.ComponentModel.DataAnnotations;

namespace EnergyPortal.Api.Upstreams;

/// <summary>
/// Base URLs of the backend services. Set in <c>appsettings.json</c> for local runs and overridden by
/// environment variables in Docker, e.g. <c>Services__MeterData=http://meter-data-service:8080</c>.
/// </summary>
public sealed class ServiceUrls
{
    public const string Section = "Services";

    [Required]
    public Uri? MeterData { get; set; }

    [Required]
    public Uri? EdifactParser { get; set; }

    [Required]
    public Uri? BillingEngine { get; set; }
}
