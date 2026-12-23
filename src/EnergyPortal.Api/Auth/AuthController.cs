using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EnergyPortal.Api.Auth;

/// <summary>Sign-in, sign-out and "who am I" for the browser. The tokens never leave the BFF.</summary>
[ApiController]
[Route("bff/auth")]
public sealed class AuthController : ControllerBase
{
    /// <summary>Starts the sign-in at the identity provider and comes back to <paramref name="returnUrl"/>.</summary>
    /// <param name="returnUrl">A path in the portal; anything else (another site) is replaced by <c>/</c>.</param>
    /// <response code="302">Redirect to the identity provider's sign-in page.</response>
    [HttpGet("login")]
    [AllowAnonymous]
    public IActionResult Login(string? returnUrl = null) =>
        Challenge(new AuthenticationProperties { RedirectUri = SafeReturnUrl(returnUrl) }, OpenIdConnectDefaults.AuthenticationScheme);

    /// <summary>Ends the portal session and the identity provider's session, then returns to the portal's start page.</summary>
    /// <remarks>
    /// A POST from a form, so a link or an image on another site cannot sign the user out; the Lax session cookie
    /// is not sent with cross-site POSTs either.
    /// </remarks>
    /// <response code="302">Redirect to the identity provider's sign-out, which comes back to <c>/</c>.</response>
    [HttpPost("logout")]
    [AllowAnonymous]
    public IActionResult Logout() =>
        SignOut(new AuthenticationProperties { RedirectUri = "/" },
            CookieAuthenticationDefaults.AuthenticationScheme, OpenIdConnectDefaults.AuthenticationScheme);

    /// <summary>The signed-in user, for the page header and for what the navigation shows.</summary>
    /// <response code="200">Name, role and, for a customer, the billing customer key.</response>
    /// <response code="401">Nobody is signed in.</response>
    [HttpGet("me")]
    [ProducesResponseType<CurrentUser>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status401Unauthorized)]
    public CurrentUser Me() =>
        new(User.Identity?.Name ?? "", User.IsStaff() ? PortalUser.StaffRole : PortalUser.CustomerRole, User.CustomerId());

    /// <summary>Only a path inside the portal: an absolute or protocol-relative URL would make this an open redirect.</summary>
    internal static string SafeReturnUrl(string? returnUrl) =>
        returnUrl is { Length: > 0 } url && url[0] == '/' && !url.StartsWith("//", StringComparison.Ordinal) && !url.StartsWith("/\\", StringComparison.Ordinal)
            ? url
            : "/";
}

/// <summary>Who is signed in.</summary>
/// <param name="Role"><c>staff</c> or <c>customer</c>.</param>
/// <param name="CustomerId">The billing customer key of a customer; <c>null</c> for staff.</param>
public sealed record CurrentUser(string Name, string Role, Guid? CustomerId);
