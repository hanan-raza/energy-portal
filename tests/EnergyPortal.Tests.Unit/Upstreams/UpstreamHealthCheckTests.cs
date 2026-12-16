using System.Net;
using EnergyPortal.Api.Health;
using EnergyPortal.Api.Upstreams;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Logging.Abstractions;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Upstreams;

public sealed class UpstreamHealthCheckTests
{
    [Theory]
    [InlineData(HttpStatusCode.OK)]
    [InlineData(HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.Unauthorized)]
    public async Task A_service_that_answers_below_500_is_healthy(HttpStatusCode status)
    {
        var result = await CheckAsync(StubHandler.Answering(status));

        result.Status.ShouldBe(HealthStatus.Healthy);
        result.Description.ShouldStartWith($"Reachable: HTTP {(int)status} in ");
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError)]
    [InlineData(HttpStatusCode.ServiceUnavailable)]
    public async Task A_service_that_answers_with_a_server_error_gets_the_failure_status(HttpStatusCode status)
    {
        var result = await CheckAsync(StubHandler.Answering(status));

        result.Status.ShouldBe(HealthStatus.Degraded);
        result.Description.ShouldStartWith($"Error response: HTTP {(int)status}");
    }

    [Fact]
    public async Task A_service_that_cannot_be_reached_gets_the_failure_status_with_the_reason()
    {
        var result = await CheckAsync(StubHandler.Down());

        result.Status.ShouldBe(HealthStatus.Degraded);
        var description = result.Description.ShouldNotBeNull();
        description.ShouldContain("Not reachable");
        description.ShouldContain("actively refused");
        result.Exception.ShouldBeOfType<HttpRequestException>();
    }

    [Fact]
    public async Task The_ping_goes_to_the_service_base_address()
    {
        var handler = StubHandler.Answering(HttpStatusCode.OK);

        await CheckAsync(handler);

        handler.Requests.ShouldBe(1);
        handler.LastRequestUri.ShouldBe(new Uri("http://meter-data:8080/"));
    }

    private static Task<HealthCheckResult> CheckAsync(StubHandler handler)
    {
        var client = new MeterDataClient(new HttpClient(handler) { BaseAddress = new Uri("http://meter-data:8080/") });
        var check = new UpstreamHealthCheck<MeterDataClient>(client, NullLogger<UpstreamHealthCheck<MeterDataClient>>.Instance);
        var context = new HealthCheckContext
        {
            Registration = new HealthCheckRegistration(MeterDataClient.ServiceName, check, HealthStatus.Degraded, tags: null),
        };
        return check.CheckHealthAsync(context);
    }
}
