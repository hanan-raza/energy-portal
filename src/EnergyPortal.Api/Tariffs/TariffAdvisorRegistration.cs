namespace EnergyPortal.Api.Tariffs;

public static class TariffAdvisorRegistration
{
    public static IServiceCollection AddTariffAdvisor(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<TariffAdvisorOptions>()
            .Bind(configuration.GetSection(TariffAdvisorOptions.Section))
            .Validate(o => o.DynamicTariffId != Guid.Empty, "TariffAdvisor:DynamicTariffId cannot be the empty key; leave it out instead.")
            .ValidateOnStart();
        return services;
    }
}
