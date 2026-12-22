using Microsoft.Extensions.DependencyInjection.Extensions;

namespace EnergyPortal.Api.Forecast;

public static class ForecastRegistration
{
    public static IServiceCollection AddForecasts(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<ForecastOptions>().Bind(configuration.GetSection(ForecastOptions.Section));
        services.AddMemoryCache();
        services.TryAddSingleton(TimeProvider.System);
        services.AddScoped<ForecastService>();
        services.AddHostedService<ForecastWarmUp>();
        return services;
    }
}
