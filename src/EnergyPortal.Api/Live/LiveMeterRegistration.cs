using Microsoft.Extensions.DependencyInjection.Extensions;

namespace EnergyPortal.Api.Live;

public static class LiveMeterRegistration
{
    public static IServiceCollection AddLiveMeter(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<LiveMeterOptions>()
            .Bind(configuration.GetSection(LiveMeterOptions.Section))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.TryAddSingleton(TimeProvider.System);
        services.AddSingleton<LiveMeterFeed>();
        services.AddHostedService<LiveMeterBroadcaster>();
        services.AddSignalR();
        return services;
    }
}
