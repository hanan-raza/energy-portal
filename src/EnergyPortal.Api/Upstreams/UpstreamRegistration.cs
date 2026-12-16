using Microsoft.Extensions.Options;

namespace EnergyPortal.Api.Upstreams;

public static class UpstreamRegistration
{
    /// <summary>
    /// Registers one typed <see cref="HttpClient"/> per backend service. A missing URL fails at start-up,
    /// not at the first request that happens to need it.
    /// </summary>
    public static IServiceCollection AddUpstreamClients(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<ServiceUrls>()
            .Bind(configuration.GetSection(ServiceUrls.Section))
            .ValidateDataAnnotations()
            .ValidateOnStart();

        services.AddHttpClient<MeterDataClient>((sp, http) => http.BaseAddress = Urls(sp).MeterData);
        services.AddHttpClient<EdifactParserClient>((sp, http) => http.BaseAddress = Urls(sp).EdifactParser);
        services.AddHttpClient<BillingEngineClient>((sp, http) => http.BaseAddress = Urls(sp).BillingEngine);
        return services;
    }

    private static ServiceUrls Urls(IServiceProvider services) => services.GetRequiredService<IOptions<ServiceUrls>>().Value;
}
