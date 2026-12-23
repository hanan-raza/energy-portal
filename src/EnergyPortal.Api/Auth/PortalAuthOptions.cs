using System.ComponentModel.DataAnnotations;

namespace EnergyPortal.Api.Auth;

/// <summary>The OpenID Connect provider (Keycloak) the portal signs users in with. Section <c>Authentication</c>.</summary>
public sealed class PortalAuthOptions
{
    public const string Section = "Authentication";

    /// <summary>The issuer as the browser and the tokens know it, e.g. <c>http://localhost:8180/realms/energy-portal</c>.</summary>
    [Required]
    public string Authority { get; set; } = "";

    /// <summary>
    /// Where the BFF itself reads the provider's metadata, when that differs from <see cref="Authority"/>: in Docker
    /// the provider is <c>keycloak:8080</c> for the BFF but <c>localhost:8180</c> for the browser.
    /// </summary>
    public string? MetadataAddress { get; set; }

    [Required]
    public string ClientId { get; set; } = "";

    [Required]
    public string ClientSecret { get; set; } = "";

    /// <summary>Only for a local provider on plain HTTP; production keeps the default.</summary>
    public bool RequireHttpsMetadata { get; set; } = true;
}
