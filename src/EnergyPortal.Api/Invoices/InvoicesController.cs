using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Customers;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Mvc;

namespace EnergyPortal.Api.Invoices;

/// <summary>Invoices (Rechnungen), their calculation trees ("explain my bill") and PDFs, from the billing engine.</summary>
[ApiController]
public sealed class InvoicesController(BillingEngineClient billing) : ControllerBase
{
    /// <summary>A customer's invoices and credit notes for the invoice list, with the customer for the heading.</summary>
    /// <response code="200">The customer and the invoices, newest billing period first.</response>
    /// <response code="404">The billing engine does not know the customer.</response>
    /// <response code="502">The billing engine is unavailable.</response>
    [HttpGet("bff/customers/{id:guid}/invoices")]
    [OwnDataOnly(OwnedResource.Customer, "id")]
    [ProducesResponseType<CustomerInvoices>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> ForCustomer(Guid id, CancellationToken cancellationToken)
    {
        var customerTask = billing.FindCustomerAsync(id, cancellationToken);
        var invoicesTask = billing.FindInvoicesAsync(id, cancellationToken);
        var customer = await customerTask;
        var invoices = await invoicesTask;

        if (customer is null || invoices is null)
        {
            return Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown customer", detail: $"No customer with key {id}.");
        }

        return Ok(new CustomerInvoices(
            new CustomerHeader(customer.Id, customer.CustomerNumber, customer.Name),
            [.. invoices.Select(InvoiceRow.From)]));
    }

    /// <summary>One invoice with its lines and totals.</summary>
    /// <response code="200">The invoice.</response>
    /// <response code="404">No invoice with this key.</response>
    /// <response code="502">The billing engine is unavailable.</response>
    [HttpGet("bff/invoices/{id:guid}")]
    [OwnDataOnly(OwnedResource.Invoice, "id")]
    [ProducesResponseType<InvoiceDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Get(Guid id, CancellationToken cancellationToken) =>
        await billing.FindInvoiceAsync(id, cancellationToken) is { } invoice
            ? Ok(InvoiceDetail.From(invoice))
            : UnknownInvoice(id);

    /// <summary>How every amount of the invoice was calculated, as a tree from the gross total down to prices and readings.</summary>
    /// <response code="200">The calculation tree.</response>
    /// <response code="404">No invoice with this key.</response>
    /// <response code="409">The invoice has no recorded calculation (created before trees were stored).</response>
    /// <response code="502">The billing engine is unavailable.</response>
    [HttpGet("bff/invoices/{id:guid}/explain")]
    [OwnDataOnly(OwnedResource.Invoice, "id")]
    [ProducesResponseType<CalculationNode>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Explain(Guid id, CancellationToken cancellationToken)
    {
        try
        {
            return await billing.FindExplanationAsync(id, cancellationToken) is { } tree
                ? Ok(CalculationNode.From(tree))
                : UnknownInvoice(id);
        }
        catch (UpstreamException ex) when (ex.UpstreamStatus == StatusCodes.Status409Conflict)
        {
            return PassOnConflict(ex);
        }
    }

    /// <summary>The invoice as a PDF download, named after the invoice number.</summary>
    /// <response code="200">The PDF.</response>
    /// <response code="404">No invoice with this key.</response>
    /// <response code="409">The invoice is not complete and cannot be printed.</response>
    /// <response code="502">The billing engine is unavailable.</response>
    [HttpGet("bff/invoices/{id:guid}/pdf")]
    [OwnDataOnly(OwnedResource.Invoice, "id")]
    [Produces("application/pdf", "application/problem+json")]
    [ProducesResponseType<FileContentResult>(StatusCodes.Status200OK, "application/pdf")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Pdf(Guid id, CancellationToken cancellationToken)
    {
        try
        {
            var pdf = await billing.FindInvoicePdfAsync(id, cancellationToken);
            // The file name goes into Content-Disposition as an attachment, so the browser downloads instead of navigating.
            return pdf is null ? UnknownInvoice(id) : File(pdf.Content, "application/pdf", pdf.FileName ?? $"invoice-{id}.pdf");
        }
        catch (UpstreamException ex) when (ex.UpstreamStatus == StatusCodes.Status409Conflict)
        {
            return PassOnConflict(ex);
        }
    }

    private ObjectResult UnknownInvoice(Guid id) =>
        Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown invoice", detail: $"No invoice with key {id}.");

    // A 409 is the billing engine saying "this invoice can't do that", which the page explains; it is no outage, so not 502.
    private ObjectResult PassOnConflict(UpstreamException ex) =>
        Problem(statusCode: StatusCodes.Status409Conflict, title: ex.UpstreamTitle ?? "Conflict", detail: ex.UpstreamDetail);
}
