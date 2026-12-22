namespace EnergyPortal.Api.Tariffs;

/// <summary>Settings of the tariff advisor (Tarifberater).</summary>
public sealed class TariffAdvisorOptions
{
    public const string Section = "TariffAdvisor";

    /// <summary>
    /// Billing engine key of the dynamic tariff (dynamischer Stromtarif, §41a EnWG) the customer's fixed tariffs are
    /// compared with. The supplier offers one dynamic product, so the portal decides, not the customer.
    /// </summary>
    /// <remarks>
    /// Optional, so the rest of the portal starts on a billing database without a dynamic tariff; the advisor
    /// endpoint then answers 503 and says what is missing.
    /// </remarks>
    public Guid? DynamicTariffId { get; set; }
}
