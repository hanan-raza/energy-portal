using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace EnergyPortal.Api.Auth;

/// <summary>What kind of key a route value is, for <see cref="OwnDataOnlyAttribute"/>.</summary>
public enum OwnedResource
{
    Customer,
    MarketLocation,
    Invoice,
}

/// <summary>
/// Lets a customer through only to their own customer, market locations and invoices; staff always pass. Anything
/// else answers exactly like a key that does not exist, so a customer cannot even learn that another customer's
/// invoice or market location is there.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class OwnDataOnlyAttribute(OwnedResource resource, string routeKey) : Attribute, IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var http = context.HttpContext;
        if (!http.User.IsStaff() && !await MaySeeAsync(http, context.RouteData.Values[routeKey]?.ToString() ?? ""))
        {
            context.Result = NotFound(context.RouteData.Values[routeKey]);
            return;
        }

        await next();
    }

    private Task<bool> MaySeeAsync(HttpContext http, string key)
    {
        var access = http.RequestServices.GetRequiredService<CustomerAccess>();
        return resource switch
        {
            OwnedResource.Customer => Task.FromResult(Guid.TryParse(key, out var id) && CustomerAccess.MaySeeCustomer(http.User, id)),
            OwnedResource.MarketLocation => access.MaySeeMarketLocationAsync(http.User, key, http.RequestAborted),
            OwnedResource.Invoice => Guid.TryParse(key, out var id)
                ? access.MaySeeInvoiceAsync(http.User, id, http.RequestAborted)
                : Task.FromResult(false),
            _ => Task.FromResult(false),
        };
    }

    // The same titles and details the controllers answer for keys that do not exist.
    private ObjectResult NotFound(object? key)
    {
        var (title, detail) = resource switch
        {
            OwnedResource.Customer => ("Unknown customer", $"No customer with key {key}."),
            OwnedResource.MarketLocation => ("Unknown market location", $"No market location '{key}'."),
            _ => ("Unknown invoice", $"No invoice with key {key}."),
        };

        return new ObjectResult(new ProblemDetails { Status = StatusCodes.Status404NotFound, Title = title, Detail = detail })
        {
            StatusCode = StatusCodes.Status404NotFound,
            ContentTypes = { "application/problem+json" },
        };
    }
}
