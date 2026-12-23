using System.Net;
using EnergyPortal.Api.Auth;
using Microsoft.AspNetCore.Authentication.OpenIdConnect;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Auth;

/// <summary>
/// The real cookie and OpenID Connect set-up, without the test sign-in. The provider's metadata is given here, so
/// no Keycloak is needed: the tests check what the BFF sends the browser.
/// </summary>
public sealed class SignInTests
{
    private const string Issuer = "http://keycloak.test/realms/energy-portal";

    [Fact]
    public async Task An_API_call_without_a_session_is_401_not_a_redirect()
    {
        await using var portal = Portal();
        using var http = portal.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        using var response = await http.GetAsync(new Uri("bff/customers", UriKind.Relative));

        // A fetch() cannot follow a redirect to a sign-in page; the page needs the status to offer "Sign in".
        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
        response.Content.Headers.ContentType?.MediaType.ShouldBe("application/problem+json");
    }

    [Fact]
    public async Task Login_redirects_to_the_provider_with_code_flow_PKCE_and_the_callback_under_bff()
    {
        await using var portal = Portal();
        using var http = portal.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        using var response = await http.GetAsync(new Uri("bff/auth/login?returnUrl=/invoices", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.Redirect);
        var location = response.Headers.Location!.ToString();
        location.ShouldStartWith($"{Issuer}/protocol/openid-connect/auth?");
        location.ShouldContain("client_id=energy-portal-bff");
        location.ShouldContain("response_type=code");
        location.ShouldContain("code_challenge_method=S256");
        // Query is the code flow's default, so it is left out; a form_post would be a cross-site POST without the Lax cookies.
        location.ShouldNotContain("form_post");
        location.ShouldContain("redirect_uri=http%3A%2F%2Flocalhost%2Fbff%2Fauth%2Fcallback");
        // The correlation and nonce cookies must survive the trip over plain HTTP in the demo.
        response.Headers.GetValues("Set-Cookie").ShouldAllBe(c => c.Contains("samesite=lax", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task Logout_ends_the_provider_session_and_comes_back_through_the_bff()
    {
        await using var portal = Portal();
        using var http = portal.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        using var response = await http.PostAsync(new Uri("bff/auth/logout", UriKind.Relative), content: null);

        response.StatusCode.ShouldBe(HttpStatusCode.Redirect);
        var location = response.Headers.Location!.ToString();
        location.ShouldStartWith($"{Issuer}/protocol/openid-connect/logout?");
        location.ShouldContain("post_logout_redirect_uri=http%3A%2F%2Flocalhost%2Fbff%2Fauth%2Fsigned-out");
    }

    [Theory]
    [InlineData(null, "/")]
    [InlineData("", "/")]
    [InlineData("/customers/1/invoices?x=1", "/customers/1/invoices?x=1")]
    [InlineData("https://evil.example/", "/")]
    [InlineData("//evil.example/", "/")]
    [InlineData("/\\evil.example/", "/")]
    [InlineData("customers", "/")]
    public void Only_paths_inside_the_portal_are_accepted_as_return_URL(string? returnUrl, string expected) =>
        AuthController.SafeReturnUrl(returnUrl).ShouldBe(expected);

    [Fact]
    public void A_missing_client_secret_stops_the_start_up()
    {
        using var portal = Portal(clientSecret: "");

        Should.Throw<OptionsValidationException>(() => portal.CreateClient()).Message.ShouldContain("ClientSecret");
    }

    private static WebApplicationFactory<Program> Portal(string clientSecret = "test-secret") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            host.UseSetting("Authentication:Authority", Issuer);
            host.UseSetting("Authentication:ClientSecret", clientSecret);
            host.ConfigureTestServices(services =>
                services.PostConfigure<OpenIdConnectOptions>(OpenIdConnectDefaults.AuthenticationScheme, options =>
                {
                    // The framework has already built a manager that would download the metadata; replace it.
                    options.ConfigurationManager = new StaticConfigurationManager<OpenIdConnectConfiguration>(new OpenIdConnectConfiguration
                    {
                        Issuer = Issuer,
                        AuthorizationEndpoint = $"{Issuer}/protocol/openid-connect/auth",
                        TokenEndpoint = $"{Issuer}/protocol/openid-connect/token",
                        EndSessionEndpoint = $"{Issuer}/protocol/openid-connect/logout",
                    });
                }));
        });
}
