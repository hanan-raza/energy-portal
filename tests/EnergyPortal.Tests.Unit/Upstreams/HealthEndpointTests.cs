using System.Net;
using System.Net.Http.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Health;
using EnergyPortal.Api.Live;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Upstreams;

/// <summary>The real API in memory, with the three backend services replaced by stubs.</summary>
public sealed class HealthEndpointTests
{
    [Fact]
    public async Task All_services_up_gives_healthy_with_one_entry_per_service()
    {
        await using var portal = Portal(meterData: StubHandler.Answering(HttpStatusCode.OK),
            edifact: StubHandler.Answering(HttpStatusCode.NotFound), billing: StubHandler.Answering(HttpStatusCode.OK));

        var (status, body) = await GetHealthAsync(portal);

        status.ShouldBe(HttpStatusCode.OK);
        body.Status.ShouldBe("Healthy");
        body.Upstreams.Select(u => u.Name).ShouldBe(
            ["meter-data-service", "edifact-energy-parser", "energy-billing-engine"], ignoreOrder: true);
        body.Upstreams.ShouldAllBe(u => u.Status == "Healthy");
    }

    [Fact]
    public async Task One_service_down_gives_degraded_and_names_it()
    {
        await using var portal = Portal(meterData: StubHandler.Answering(HttpStatusCode.OK),
            edifact: StubHandler.Down(), billing: StubHandler.Answering(HttpStatusCode.OK));

        var (status, body) = await GetHealthAsync(portal);

        // Still 200: the portal works, only the pages that need the EDIFACT service do not.
        status.ShouldBe(HttpStatusCode.OK);
        body.Status.ShouldBe("Degraded");

        var edifact = body.Upstreams.Single(u => u.Name == "edifact-energy-parser");
        edifact.Status.ShouldBe("Degraded");
        edifact.Description!.ShouldContain("Not reachable");

        body.Upstreams.Where(u => u.Name != "edifact-energy-parser").ShouldAllBe(u => u.Status == "Healthy");
    }

    [Fact]
    public async Task A_server_error_counts_as_down()
    {
        await using var portal = Portal(meterData: StubHandler.Answering(HttpStatusCode.OK),
            edifact: StubHandler.Answering(HttpStatusCode.OK), billing: StubHandler.Answering(HttpStatusCode.InternalServerError));

        var (_, body) = await GetHealthAsync(portal);

        body.Status.ShouldBe("Degraded");
        body.Upstreams.Single(u => u.Name == "energy-billing-engine").Description!.ShouldStartWith("Error response: HTTP 500");
    }

    [Fact]
    public async Task Every_service_is_pinged_at_its_own_configured_address()
    {
        var meterData = StubHandler.Answering(HttpStatusCode.OK);
        var edifact = StubHandler.Answering(HttpStatusCode.OK);
        var billing = StubHandler.Answering(HttpStatusCode.OK);
        await using var portal = Portal(meterData, edifact, billing);

        await GetHealthAsync(portal);

        meterData.LastRequestUri.ShouldBe(new Uri("http://meter-data.test/"));
        edifact.LastRequestUri.ShouldBe(new Uri("http://edifact.test/"));
        billing.LastRequestUri.ShouldBe(new Uri("http://billing.test/"));
    }

    [Fact]
    public async Task The_live_meter_hub_accepts_signalr_negotiation()
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.OK),
            StubHandler.Answering(HttpStatusCode.OK), StubHandler.Answering(HttpStatusCode.OK));
        using var http = portal.CreateClient();

        using var response = await http.PostAsync(new Uri($"{LiveMeterHub.Path}/negotiate?negotiateVersion=1", UriKind.Relative), content: null);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.Content.ReadAsStringAsync()).ShouldContain("connectionToken");
    }

    private static WebApplicationFactory<Program> Portal(StubHandler meterData, StubHandler edifact, StubHandler billing) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            host.ConfigureTestServices(services =>
            {
                services.AddHttpClient<MeterDataClient>().ConfigurePrimaryHttpMessageHandler(() => meterData);
                services.AddHttpClient<EdifactParserClient>().ConfigurePrimaryHttpMessageHandler(() => edifact);
                services.AddHttpClient<BillingEngineClient>().ConfigurePrimaryHttpMessageHandler(() => billing);
            });
        });

    private static async Task<(HttpStatusCode Status, HealthResponse Body)> GetHealthAsync(WebApplicationFactory<Program> portal)
    {
        using var http = portal.CreateClient();
        using var response = await http.GetAsync(new Uri("/health", UriKind.Relative));
        var body = await response.Content.ReadFromJsonAsync<HealthResponse>();
        return (response.StatusCode, body.ShouldNotBeNull());
    }
}
