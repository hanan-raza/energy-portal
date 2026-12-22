namespace EnergyPortal.Api.Forecast;

/// <summary>Settings for forecasts (section <c>Forecast</c>).</summary>
public sealed class ForecastOptions
{
    public const string Section = "Forecast";

    /// <summary>MaLo-IDs to train right after start-up, so the first chart that asks does not wait for training.</summary>
    public IReadOnlyList<string> WarmUp { get; set; } = [];
}

/// <summary>Trains the 7-day forecast of each configured market location in the background after start-up.</summary>
public sealed partial class ForecastWarmUp(
    IServiceScopeFactory scopes,
    Microsoft.Extensions.Options.IOptions<ForecastOptions> options,
    ILogger<ForecastWarmUp> logger) : BackgroundService
{
    public const int Days = 7;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        foreach (var maLoId in options.Value.WarmUp)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var result = await scope.ServiceProvider.GetRequiredService<ForecastService>().ForecastAsync(maLoId, Days, stoppingToken);
                LogWarmedUp(logger, maLoId, result.GetType().Name);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                // A service that is still starting must not stop the portal; the page trains on demand instead.
                LogWarmUpFailed(logger, ex, maLoId);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Forecast warm-up for {MaLoId}: {Result}")]
    private static partial void LogWarmedUp(ILogger logger, string maLoId, string result);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Forecast warm-up for {MaLoId} failed; it will be trained on first request")]
    private static partial void LogWarmUpFailed(ILogger logger, Exception exception, string maLoId);
}
