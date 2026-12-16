using EnergyPortal.Api.Upstreams;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace EnergyPortal.Api.Health;

/// <summary>Reports whether one backend service answers, using its typed client.</summary>
public sealed partial class UpstreamHealthCheck<TClient>(TClient client, ILogger<UpstreamHealthCheck<TClient>> logger) : IHealthCheck
    where TClient : UpstreamClient
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(context);
        var name = context.Registration.Name;

        try
        {
            var ping = await client.PingAsync(cancellationToken);
            var answer = $"HTTP {ping.StatusCode} in {ping.Duration.TotalMilliseconds:F0} ms";

            // 4xx still proves the service is up (the root path has no endpoint); 5xx means it is failing.
            if (ping.StatusCode >= 500)
            {
                LogUnhealthy(logger, name, answer);
                return new HealthCheckResult(context.Registration.FailureStatus, $"Error response: {answer}");
            }

            return HealthCheckResult.Healthy($"Reachable: {answer}");
        }
        catch (HttpRequestException ex)
        {
            LogUnreachable(logger, name, ex);
            return new HealthCheckResult(context.Registration.FailureStatus, $"Not reachable: {ex.Message}", ex);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Upstream {Service} answered with an error: {Answer}")]
    private static partial void LogUnhealthy(ILogger logger, string service, string answer);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Upstream {Service} is not reachable")]
    private static partial void LogUnreachable(ILogger logger, string service, Exception exception);
}
