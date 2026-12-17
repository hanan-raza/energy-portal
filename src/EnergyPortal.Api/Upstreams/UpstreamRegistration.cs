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

        services.AddHttpClient<MeterDataClient>((sp, http) => Configure(http, Urls(sp).MeterData));
        services.AddHttpClient<EdifactParserClient>((sp, http) => Configure(http, Urls(sp).EdifactParser));
        services.AddHttpClient<BillingEngineClient>((sp, http) => Configure(http, Urls(sp).BillingEngine));

        services.AddProblemDetails();
        services.AddExceptionHandler<UpstreamExceptionHandler>();
        return services;
    }

    private static void Configure(HttpClient http, Uri? baseAddress)
    {
        http.BaseAddress = baseAddress;

        // The default of 100 s would leave a page spinning long after the user gave up; 10 s fails visibly instead.
        http.Timeout = TimeSpan.FromSeconds(10);
    }

    private static ServiceUrls Urls(IServiceProvider services) => services.GetRequiredService<IOptions<ServiceUrls>>().Value;
}
