using System.Security.Claims;

namespace EnergyPortal.Api.Auth;

/// <summary>The roles and claims the portal reads from the identity provider's ID token.</summary>
public static class PortalUser
{
    /// <summary>Supplier staff: every customer, the EDIFACT inbox, the live meter.</summary>
    public const string StaffRole = "staff";

    /// <summary>An end customer (Endkunde): only their own data.</summary>
    public const string CustomerRole = "customer";

    public const string RoleClaim = "roles";
    public const string NameClaim = "name";

    /// <summary>The billing engine's key of the customer this user is, set per user in Keycloak.</summary>
    public const string CustomerIdClaim = "customer_id";

    public static bool IsStaff(this ClaimsPrincipal user) => user.IsInRole(StaffRole);

    /// <summary>
    /// The customer key of a customer user, or <c>null</c> for staff and for a customer user without a valid key
    /// (who then sees no data at all rather than an error).
    /// </summary>
    public static Guid? CustomerId(this ClaimsPrincipal user) =>
        user.IsInRole(CustomerRole) && Guid.TryParse(user.FindFirst(CustomerIdClaim)?.Value, out var id) ? id : null;
}
