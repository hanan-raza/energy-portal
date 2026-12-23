using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;

namespace EnergyPortal.Api.Auth;

public static class AuthRegistration
{
    public const string CookieName = "energy-portal.session";

    /// <summary>
    /// Sign-in with OpenID Connect (authorization code + PKCE) where the BFF is the client: the tokens stay on the
    /// server and the browser only holds an HttpOnly session cookie, so script in the page can never read a token.
    /// </summary>
    public static IServiceCollection AddPortalAuthentication(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<PortalAuthOptions>()
            .Bind(configuration.GetSection(PortalAuthOptions.Section))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddAuthentication(options =>
            {
                // API calls authenticate and are challenged with the cookie (401, never a redirect a fetch can't
                // follow); only GET /bff/auth/login challenges with OpenID Connect.
                options.DefaultScheme = CookieAuthenticationDefaults.AuthenticationScheme;
                options.DefaultChallengeScheme = CookieAuthenticationDefaults.AuthenticationScheme;
            })
            .AddCookie(options =>
            {
                options.Cookie.Name = CookieName;
                options.Cookie.HttpOnly = true;
                // Lax, not Strict: the browser comes back from the sign-in page with a top-level redirect, and the
                // session cookie must travel with that request. Lax still keeps it off cross-site POSTs.
                options.Cookie.SameSite = SameSiteMode.Lax;
                options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
                options.ExpireTimeSpan = TimeSpan.FromHours(1);
                options.SlidingExpiration = true;
                options.Events.OnRedirectToLogin = context => WriteProblemAsync(context.HttpContext, StatusCodes.Status401Unauthorized, "Sign-in required");
                options.Events.OnRedirectToAccessDenied = context => WriteProblemAsync(context.HttpContext, StatusCodes.Status403Forbidden, "Not allowed");
            })
            .AddOpenIdConnect();

        services.AddOptions<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme)
            .Configure<IOptions<PortalAuthOptions>>((options, auth) => Configure(options, auth.Value));

        services.AddAuthorizationBuilder()
            // Every endpoint needs a signed-in user with one of the portal's roles unless it says otherwise
            // (/health, the sign-in endpoints): a new controller cannot be public by forgetting an attribute.
            .SetFallbackPolicy(new AuthorizationPolicyBuilder()
                .RequireAuthenticatedUser()
                .RequireRole(PortalUser.StaffRole, PortalUser.CustomerRole)
                .Build());

        services.AddMemoryCache();
        services.AddScoped<CustomerAccess>();
        return services;
    }

    private static void Configure(OpenIdConnectOptions options, PortalAuthOptions auth)
    {
        options.Authority = auth.Authority;
        if (!string.IsNullOrWhiteSpace(auth.MetadataAddress))
        {
            options.MetadataAddress = auth.MetadataAddress;
        }

        options.ClientId = auth.ClientId;
        options.ClientSecret = auth.ClientSecret;
        options.RequireHttpsMetadata = auth.RequireHttpsMetadata;
        options.ResponseType = OpenIdConnectResponseType.Code;
        options.UsePkce = true;
        // A GET redirect back instead of a cross-site form POST, so Lax cookies (correlation, nonce) come along.
        options.ResponseMode = OpenIdConnectResponseMode.Query;
        // Under /bff so the same proxy rule (nginx, Vite) that forwards the API forwards the sign-in round trip.
        options.CallbackPath = "/bff/auth/callback";
        options.SignedOutCallbackPath = "/bff/auth/signed-out";
        // The ID token carries name, roles and customer_id; no second call to the userinfo endpoint is needed.
        options.GetClaimsFromUserInfoEndpoint = false;
        // Kept for the id_token_hint on sign-out, which ends the Keycloak session without a confirmation page.
        options.SaveTokens = true;
        options.Events.OnTokenValidated = context =>
        {
            // The BFF calls no API with the access or refresh token, so the session cookie does not carry them:
            // a smaller cookie (proxies limit header size) and nothing usable against an API if it ever leaked.
            var idToken = context.Properties?.GetTokenValue(OpenIdConnectParameterNames.IdToken);
            if (idToken is not null)
            {
                context.Properties!.StoreTokens([new AuthenticationToken { Name = OpenIdConnectParameterNames.IdToken, Value = idToken }]);
            }

            return Task.CompletedTask;
        };
        options.MapInboundClaims = false;
        options.TokenValidationParameters.NameClaimType = PortalUser.NameClaim;
        options.TokenValidationParameters.RoleClaimType = PortalUser.RoleClaim;
        // The defaults (SameSite=None, Secure) are dropped by browsers on plain HTTP; Lax works with the GET
        // redirect above, and over HTTPS the cookies are still marked Secure.
        options.CorrelationCookie.SameSite = SameSiteMode.Lax;
        options.CorrelationCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        options.NonceCookie.SameSite = SameSiteMode.Lax;
        options.NonceCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    }

    private static Task WriteProblemAsync(HttpContext context, int status, string title)
    {
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(
            new ProblemDetails { Status = status, Title = title },
            options: null,
            contentType: "application/problem+json");
    }
}
