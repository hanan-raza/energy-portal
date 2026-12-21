using EnergyPortal.Api.Customers;
using EnergyPortal.Api.Upstreams;

namespace EnergyPortal.Api.Invoices;

/// <summary>Body of the invoice list page: the customer and their invoices.</summary>
public sealed record CustomerInvoices(CustomerHeader Customer, IReadOnlyList<InvoiceRow> Invoices);

/// <summary>A row of the invoice list: number, kind, period, date, total and status.</summary>
/// <param name="Type"><c>Invoice</c> or <c>CreditNote</c> (Stornorechnung).</param>
/// <param name="Status"><c>Draft</c>, <c>Issued</c> or <c>Cancelled</c>.</param>
/// <param name="GrossTotal">Amount to pay; negative for a credit note.</param>
public sealed record InvoiceRow(
    Guid Id,
    string InvoiceNumber,
    string ContractNumber,
    string Type,
    string Status,
    DateOnly? IssuedOn,
    string? CancelledInvoiceNumber,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    string Currency,
    decimal GrossTotal)
{
    public static InvoiceRow From(BillingInvoiceSummary invoice)
    {
        ArgumentNullException.ThrowIfNull(invoice);
        return new InvoiceRow(
            invoice.Id, invoice.InvoiceNumber, invoice.ContractNumber, invoice.Type, invoice.Status, invoice.IssuedOn,
            invoice.CancelledInvoiceNumber, invoice.PeriodStart, invoice.PeriodEnd, invoice.Currency, invoice.GrossTotal);
    }
}

/// <summary>An invoice for the detail page: header, totals and lines.</summary>
public sealed record InvoiceDetail(
    Guid Id,
    string InvoiceNumber,
    string ContractNumber,
    string Type,
    string Status,
    DateOnly? IssuedOn,
    string? CancelledInvoiceNumber,
    DateOnly PeriodStart,
    DateOnly PeriodEnd,
    string Currency,
    decimal NetTotal,
    decimal VatTotal,
    decimal GrossTotal,
    IReadOnlyList<InvoiceLineRow> Lines)
{
    public static InvoiceDetail From(BillingInvoice invoice)
    {
        ArgumentNullException.ThrowIfNull(invoice);
        return new InvoiceDetail(
            invoice.Id, invoice.InvoiceNumber, invoice.ContractNumber, invoice.Type, invoice.Status, invoice.IssuedOn,
            invoice.CancelledInvoiceNumber, invoice.PeriodStart, invoice.PeriodEnd, invoice.Currency,
            invoice.NetTotal, invoice.VatTotal, invoice.GrossTotal,
            [.. invoice.Lines.Select(l => new InvoiceLineRow(l.Position, l.Type, l.Description, l.Quantity, l.Unit, l.UnitPrice, l.Amount))]);
    }
}

/// <summary>A line of the invoice table: quantity × unit price = amount.</summary>
public sealed record InvoiceLineRow(int Position, string Type, string Description, decimal Quantity, string Unit, decimal UnitPrice, decimal Amount);

/// <summary>One node of the calculation tree; the same shape repeats down to the plain inputs.</summary>
/// <param name="Formula">How the value follows from <paramref name="Inputs"/>; <c>null</c> for plain inputs.</param>
public sealed record CalculationNode(string Label, decimal Result, string Unit, string? Formula, IReadOnlyList<CalculationNode> Inputs)
{
    public static CalculationNode From(BillingCalculationNode node)
    {
        ArgumentNullException.ThrowIfNull(node);
        return new CalculationNode(node.Label, node.Result, node.Unit, node.Formula, [.. (node.Inputs ?? []).Select(From)]);
    }
}
