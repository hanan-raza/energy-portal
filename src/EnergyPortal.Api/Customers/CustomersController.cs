using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EnergyPortal.Api.Customers;

/// <summary>Customers (Endkunden) and their supply contracts (Lieferverträge), from the billing engine.</summary>
[ApiController]
[Route("bff/customers")]
public sealed class CustomersController(BillingEngineClient billing) : ControllerBase
{
    /// <summary>All customers for the customer table.</summary>
    /// <response code="200">One row per customer, ordered by name.</response>
    /// <response code="403">The user is a customer; the list is for staff.</response>
    /// <response code="502">The billing engine is unavailable.</response>
    [HttpGet]
    [Authorize(Roles = PortalUser.StaffRole)]
    [ProducesResponseType<IReadOnlyList<CustomerRow>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IReadOnlyList<CustomerRow>> List(CancellationToken cancellationToken)
    {
        var customers = await billing.GetCustomersAsync(cancellationToken);
        return [.. customers.Select(CustomerRow.From)];
    }

    /// <summary>One customer with all contracts, for the detail page: two billing calls, one answer.</summary>
    /// <response code="200">The customer and the contracts, ordered by start of supply.</response>
    /// <response code="404">The billing engine does not know the customer.</response>
    /// <response code="502">The billing engine is unavailable.</response>
    [HttpGet("{id:guid}/contracts")]
    [OwnDataOnly(OwnedResource.Customer, "id")]
    [ProducesResponseType<CustomerContracts>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Contracts(Guid id, CancellationToken cancellationToken)
    {
        // Both reads are independent, so they run at the same time; the page waits for the slower one only.
        var customerTask = billing.FindCustomerAsync(id, cancellationToken);
        var contractsTask = billing.FindContractsAsync(id, cancellationToken);
        var customer = await customerTask;
        var contracts = await contractsTask;

        if (customer is null || contracts is null)
        {
            return Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown customer", detail: $"No customer with key {id}.");
        }

        return Ok(new CustomerContracts(
            new CustomerHeader(customer.Id, customer.CustomerNumber, customer.Name),
            [.. contracts.Select(ContractRow.From)]));
    }
}
