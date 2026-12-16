using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace EnergyPortal.Api.Health;

/// <summary>Body of <c>GET /health</c>: the overall status and one entry per backend service.</summary>
public sealed record HealthResponse(string Status, double TotalDurationMs, IReadOnlyList<UpstreamHealth> Upstreams);

/// <summary>Status of one backend service, with what it answered.</summary>
public sealed record UpstreamHealth(string Name, string Status, string? Description, double DurationMs);

public static class HealthEndpoint
{
    // An unreachable service only breaks the pages that use it, so the portal reports Degraded, not Unhealthy.
    // Degraded keeps HTTP 200: a container orchestrator must not restart a working portal for someone else's outage.
    private const HealthStatus UpstreamFailure = HealthStatus.Degraded;

    // Well below the browser's patience; a service that needs longer to answer a GET is not usable anyway.
    private static readonly TimeSpan PingTimeout = TimeSpan.FromSeconds(3);

    public static IServiceCollection AddUpstreamHealthChecks(this IServiceCollection services)
    {
        services.AddHealthChecks()
            .AddCheck<UpstreamHealthCheck<MeterDataClient>>(MeterDataClient.ServiceName, UpstreamFailure, timeout: PingTimeout)
            .AddCheck<UpstreamHealthCheck<EdifactParserClient>>(EdifactParserClient.ServiceName, UpstreamFailure, timeout: PingTimeout)
            .AddCheck<UpstreamHealthCheck<BillingEngineClient>>(BillingEngineClient.ServiceName, UpstreamFailure, timeout: PingTimeout);
        return services;
    }

    public static IEndpointConventionBuilder MapUpstreamHealth(this IEndpointRouteBuilder endpoints) =>
        endpoints.MapHealthChecks("/health", new HealthCheckOptions { ResponseWriter = WriteAsync });

    private static Task WriteAsync(HttpContext context, HealthReport report)
    {
        var body = new HealthResponse(
            report.Status.ToString(),
            Math.Round(report.TotalDuration.TotalMilliseconds, 1),
            [.. report.Entries.Select(e => new UpstreamHealth(
                e.Key,
                e.Value.Status.ToString(),
                e.Value.Description,
                Math.Round(e.Value.Duration.TotalMilliseconds, 1)))]);

        return context.Response.WriteAsJsonAsync(body);
    }
}
