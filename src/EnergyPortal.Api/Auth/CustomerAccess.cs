using System.Security.Claims;
using EnergyPortal.Api.Upstreams;
using Microsoft.Extensions.Caching.Memory;

namespace EnergyPortal.Api.Auth;

/// <summary>
/// Decides whether a user may see a customer, a market location (Marktlokation) or an invoice. Staff see everything;
/// a customer sees what their contracts in the billing engine cover, which is the only place that link is recorded.
/// </summary>
public sealed class CustomerAccess(BillingEngineClient billing, IMemoryCache cache)
{
    // A page asks several endpoints for the same market location at once; one billing call serves them all. A new
    // contract shows up for its customer within this time.
    private static readonly TimeSpan ContractsLifetime = TimeSpan.FromMinutes(1);

    public static bool MaySeeCustomer(ClaimsPrincipal user, Guid customerId) =>
        user.IsStaff() || user.CustomerId() == customerId;

    public async Task<bool> MaySeeMarketLocationAsync(ClaimsPrincipal user, string maLoId, CancellationToken cancellationToken)
    {
        if (user.IsStaff())
        {
            return true;
        }

        var contracts = await ContractsOfAsync(user, cancellationToken);
        return contracts.Any(c => c.MarketLocationId == maLoId);
    }

    public async Task<bool> MaySeeInvoiceAsync(ClaimsPrincipal user, Guid invoiceId, CancellationToken cancellationToken)
    {
        if (user.IsStaff())
        {
            return true;
        }

        // The billing engine names an invoice's contract, not its customer; a contract belongs to exactly one.
        var contracts = await ContractsOfAsync(user, cancellationToken);
        if (contracts.Count == 0)
        {
            return false;
        }

        var invoice = await billing.FindInvoiceAsync(invoiceId, cancellationToken);
        return invoice is not null && contracts.Any(c => c.ContractNumber == invoice.ContractNumber);
    }

    private async Task<IReadOnlyList<BillingContract>> ContractsOfAsync(ClaimsPrincipal user, CancellationToken cancellationToken)
    {
        if (user.CustomerId() is not { } customerId)
        {
            return [];
        }

        return await cache.GetOrCreateAsync(("contracts", customerId), async entry =>
        {
            entry.AbsoluteExpirationRelativeToNow = ContractsLifetime;
            return await billing.FindContractsAsync(customerId, cancellationToken) ?? [];
        }) ?? [];
    }
}
