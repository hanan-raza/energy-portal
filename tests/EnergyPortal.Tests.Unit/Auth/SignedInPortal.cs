using System.Security.Claims;
using System.Text.Encodings.Web;
using EnergyPortal.Api.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace EnergyPortal.Tests.Unit.Auth;

/// <summary>
/// The real portal API with the sign-in replaced: each request is signed in as staff unless its
/// <see cref="TestUser.Header"/> says otherwise. The endpoint tests are about answers, not about Keycloak.
/// </summary>
public sealed class SignedInPortal : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder) =>
        builder.ConfigureTestServices(services =>
            services.AddAuthentication(options =>
                {
                    options.DefaultScheme = TestUser.SchemeName;
                    options.DefaultChallengeScheme = TestUser.SchemeName;
                })
                .AddScheme<AuthenticationSchemeOptions, TestUser>(TestUser.SchemeName, _ => { }));
}

/// <summary>
/// Signs a test request in from a header: none is staff, <c>anonymous</c> is nobody, <c>customer:{key}</c> is that
/// customer, <c>customer</c> a customer without a key and <c>no-role</c> a user with neither role.
/// </summary>
public sealed class TestUser(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "Test";
    public const string Header = "X-Test-User";

    public static string Customer(Guid customerId) => $"customer:{customerId}";

    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var who = Request.Headers[Header].ToString();
        if (who == "anonymous")
        {
            return Task.FromResult(AuthenticateResult.NoResult());
        }

        List<Claim> claims = [new(PortalUser.NameClaim, "Test User")];
        if (who.StartsWith(PortalUser.CustomerRole, StringComparison.Ordinal))
        {
            claims.Add(new(PortalUser.RoleClaim, PortalUser.CustomerRole));
            if (who.Split(':') is [_, var key])
            {
                claims.Add(new(PortalUser.CustomerIdClaim, key));
            }
        }
        else if (who != "no-role")
        {
            claims.Add(new(PortalUser.RoleClaim, PortalUser.StaffRole));
        }

        var identity = new ClaimsIdentity(claims, SchemeName, PortalUser.NameClaim, PortalUser.RoleClaim);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName)));
    }
}
