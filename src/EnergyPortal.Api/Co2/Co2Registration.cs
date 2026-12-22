namespace EnergyPortal.Api.Co2;

public static class Co2Registration
{
    public static IServiceCollection AddCo2Estimates(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<EmissionFactorOptions>()
            .Bind(configuration.GetSection(EmissionFactorOptions.Section))
            .Validate(o => o.MonthlyFactors.Length is 0 or 12, "Co2:MonthlyFactors needs exactly 12 values, January to December.")
            .Validate(o => o.MonthlyFactors.All(f => f >= 0m), "Co2:MonthlyFactors cannot be negative.")
            .ValidateOnStart();
        services.AddSingleton<EmissionFactorService>();
        return services;
    }
}
