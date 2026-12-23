using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Upstreams;
using EnergyPortal.Tests.Unit.Upstreams;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Invoices;

/// <summary>The invoice endpoints of the real portal API, with the billing engine replaced by a stub.</summary>
public sealed class InvoicesEndpointTests
{
    private static readonly Guid CustomerId = Guid.Parse("6f1c2a5e-0000-4000-8000-000000000001");
    private static readonly Guid InvoiceId = Guid.Parse("0b9c4d1e-0000-4000-8000-0000000000aa");

    private static readonly object Customer = new { id = CustomerId, customerNumber = "K-1001", name = "Jürgen Groß" };

    private static readonly object InvoiceList = new[]
    {
        new
        {
            id = Guid.NewGuid(), invoiceNumber = "R-0000000002", contractNumber = "V-2001", type = "CreditNote", status = "Issued",
            issuedOn = (string?)"2041-02-03", cancelledInvoiceNumber = (string?)"R-0000000001", periodStart = "2041-01-01", periodEnd = "2041-01-31",
            currency = "EUR", grossTotal = -128.15m,
        },
        new
        {
            id = InvoiceId, invoiceNumber = "R-0000000001", contractNumber = "V-2001", type = "Invoice", status = "Cancelled",
            issuedOn = (string?)"2041-02-01", cancelledInvoiceNumber = (string?)null, periodStart = "2041-01-01", periodEnd = "2041-01-31",
            currency = "EUR", grossTotal = 128.15m,
        },
    };

    private static readonly object Invoice = new
    {
        id = InvoiceId, invoiceNumber = "R-0000000001", contractNumber = "V-2001", type = "Invoice", status = "Issued",
        issuedOn = "2041-02-01", cancelledInvoiceNumber = (string?)null, periodStart = "2041-01-01", periodEnd = "2041-01-31",
        currency = "EUR", netTotal = 107.69m, vatTotal = 20.46m, grossTotal = 128.15m,
        lines = new[]
        {
            new { position = 1, type = "BasePrice", description = "Base price", quantity = 31m, unit = "days", unitPrice = 0.328767m, amount = 10.19m },
            new { position = 2, type = "Vat", description = "VAT 19 %", quantity = 107.69m, unit = "EUR", unitPrice = 0.19m, amount = 20.46m },
        },
    };

    private static readonly object Tree = new
    {
        label = "Gross total", result = 128.15m, unit = "EUR", formula = "net total + VAT",
        inputs = new object[]
        {
            new
            {
                label = "Energy", result = 75.00m, unit = "EUR", formula = "250 kWh × 0.30 EUR/kWh",
                inputs = new object[] { new { label = "Consumption", result = 250m, unit = "kWh", inputs = Array.Empty<object>() } },
            },
        },
    };

    [Fact]
    public async Task The_invoice_list_comes_with_the_customer_newest_first()
    {
        await using var portal = Portal(StubHandler.Json(
            ($"/api/billing/customers/{CustomerId}", Customer),
            ($"/api/billing/customers/{CustomerId}/invoices", InvoiceList)));
        using var http = portal.CreateClient();

        var body = await http.GetFromJsonAsync<JsonElement>($"bff/customers/{CustomerId}/invoices");

        body.GetProperty("customer").GetProperty("name").GetString().ShouldBe("Jürgen Groß");
        var rows = body.GetProperty("invoices").EnumerateArray().ToList();
        rows.Select(r => r.GetProperty("invoiceNumber").GetString()).ShouldBe(["R-0000000002", "R-0000000001"]);
        rows[0].GetProperty("type").GetString().ShouldBe("CreditNote");
        rows[0].GetProperty("cancelledInvoiceNumber").GetString().ShouldBe("R-0000000001");
        rows[0].GetProperty("grossTotal").GetDecimal().ShouldBe(-128.15m);
        rows[1].GetProperty("status").GetString().ShouldBe("Cancelled");
    }

    [Fact]
    public async Task Invoices_of_an_unknown_customer_are_404()
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.NotFound));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/customers/{CustomerId}/invoices", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("title").GetString().ShouldBe("Unknown customer");
    }

    [Fact]
    public async Task An_invoice_reads_with_totals_and_lines()
    {
        await using var portal = Portal(StubHandler.Json(($"/api/billing/invoices/{InvoiceId}", Invoice)));
        using var http = portal.CreateClient();

        var invoice = await http.GetFromJsonAsync<JsonElement>($"bff/invoices/{InvoiceId}");

        invoice.GetProperty("grossTotal").GetDecimal().ShouldBe(128.15m);
        invoice.GetProperty("vatTotal").GetDecimal().ShouldBe(20.46m);
        var lines = invoice.GetProperty("lines").EnumerateArray().ToList();
        lines.Select(l => l.GetProperty("type").GetString()).ShouldBe(["BasePrice", "Vat"]);
        lines[0].GetProperty("unitPrice").GetDecimal().ShouldBe(0.328767m);
    }

    [Fact]
    public async Task The_explanation_keeps_the_whole_tree_and_formulas()
    {
        await using var portal = Portal(StubHandler.Json(($"/api/billing/invoices/{InvoiceId}/explain", Tree)));
        using var http = portal.CreateClient();

        var root = await http.GetFromJsonAsync<JsonElement>($"bff/invoices/{InvoiceId}/explain");

        root.GetProperty("label").GetString().ShouldBe("Gross total");
        var energy = root.GetProperty("inputs")[0];
        energy.GetProperty("formula").GetString().ShouldBe("250 kWh × 0.30 EUR/kWh");
        var leaf = energy.GetProperty("inputs")[0];
        leaf.GetProperty("result").GetDecimal().ShouldBe(250m);
        leaf.GetProperty("formula").ValueKind.ShouldBe(JsonValueKind.Null);
        leaf.GetProperty("inputs").GetArrayLength().ShouldBe(0);
    }

    [Theory]
    [InlineData("explain", "No calculation recorded", "Invoice R-1 was created before calculation trees were recorded.")]
    [InlineData("pdf", "Invoice not complete", "Invoice R-1 has no VAT line and cannot be printed.")]
    public async Task A_conflict_from_the_billing_engine_is_passed_on_as_409_not_502(string action, string title, string detail)
    {
        var billing = StubHandler.Responding(_ => new HttpResponseMessage(HttpStatusCode.Conflict)
        {
            Content = new StringContent(JsonSerializer.Serialize(new { title, detail, status = 409 }), Encoding.UTF8, "application/problem+json"),
        });
        await using var portal = Portal(billing);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/invoices/{InvoiceId}/{action}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.Conflict);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        problem.GetProperty("title").GetString().ShouldBe(title);
        problem.GetProperty("detail").GetString().ShouldBe(detail);
    }

    [Fact]
    public async Task The_pdf_is_passed_through_as_a_download_named_after_the_invoice()
    {
        byte[] pdf = [.. "%PDF-1.7 test"u8];
        var billing = StubHandler.Responding(_ =>
        {
            var content = new ByteArrayContent(pdf);
            content.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
            content.Headers.ContentDisposition = new ContentDispositionHeaderValue("attachment") { FileName = "R-0000000001.pdf" };
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = content };
        });
        await using var portal = Portal(billing);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/invoices/{InvoiceId}/pdf", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.ShouldBe("application/pdf");
        response.Content.Headers.ContentDisposition!.DispositionType.ShouldBe("attachment");
        response.Content.Headers.ContentDisposition.FileName!.Trim('"').ShouldBe("R-0000000001.pdf");
        (await response.Content.ReadAsByteArrayAsync()).ShouldBe(pdf);
        billing.LastRequestUri!.AbsolutePath.ShouldBe($"/api/billing/invoices/{InvoiceId}/pdf");
    }

    [Theory]
    [InlineData("")]
    [InlineData("/explain")]
    [InlineData("/pdf")]
    public async Task An_unknown_invoice_is_404(string action)
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.NotFound));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/invoices/{InvoiceId}{action}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("title").GetString().ShouldBe("Unknown invoice");
    }

    [Fact]
    public async Task Any_other_billing_error_is_still_502()
    {
        await using var portal = Portal(StubHandler.Answering(HttpStatusCode.InternalServerError));
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"bff/invoices/{InvoiceId}/explain", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
    }

    private static WebApplicationFactory<Program> Portal(StubHandler billing) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            host.ConfigureTestServices(services =>
                services.AddHttpClient<BillingEngineClient>().ConfigurePrimaryHttpMessageHandler(() => billing));
        });
}
