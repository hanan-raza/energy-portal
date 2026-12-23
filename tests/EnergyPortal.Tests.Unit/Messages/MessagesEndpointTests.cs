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

namespace EnergyPortal.Tests.Unit.Messages;

/// <summary>The message inbox endpoints of the real portal API, with edifact-energy-parser replaced by a stub.</summary>
public sealed class MessagesEndpointTests
{
    private static readonly Guid MessageId = Guid.Parse("019b3f6a-0000-7000-8000-000000000001");
    private static readonly string[] MsconsOnly = ["MSCONS"];
    private const string Mscons = "UNB+UNOC:3+9900000000003:500+9900000000010:500+260116:0630+REF1'\nUNH+1+MSCONS:D:04B:UN:2.4c'";

    private static readonly object Status = new
    {
        id = MessageId,
        state = "Rejected",
        errors = new[] { new { segment = "QTY", message = "Message 1: quantity -1 is negative." } },
        history = new[]
        {
            new { from = (string?)null, to = "Received", at = "2026-10-25T00:30:00+00:00" },
            new { from = (string?)"Received", to = "Rejected", at = "2026-10-25T00:30:01+00:00" },
        },
    };

    private static readonly object Explanation = new[]
    {
        new { segment = "UNB", description = "Interchange header", fields = new[] { new { name = "Sender identification", value = "9900000000003", meaning = "BDEW code" } } },
        new { segment = "UNH", description = "Message header", fields = new[] { new { name = "Message type", value = "MSCONS", meaning = "Metered services consumption report" } } },
    };

    [Fact]
    public async Task The_inbox_lists_what_the_parser_reports_newest_first()
    {
        var parser = StubHandler.Json(("/api/messages", new[]
        {
            new { id = MessageId, receivedAt = "2026-12-21T09:00:00+00:00", state = "Processed", messageTypes = MsconsOnly, sender = (string?)"9900000000003", controlReference = (string?)"REF1", errorCount = 0 },
            new { id = Guid.NewGuid(), receivedAt = "2026-12-21T08:00:00+00:00", state = "Rejected", messageTypes = Array.Empty<string>(), sender = (string?)null, controlReference = (string?)null, errorCount = 1 },
        }));
        await using var portal = Portal(parser);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri("/bff/messages?take=20", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        parser.LastRequestUri!.Query.ShouldBe("?take=20");
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var rows = json.RootElement.EnumerateArray().ToList();
        rows.Count.ShouldBe(2);
        rows[0].GetProperty("messageTypes")[0].GetString().ShouldBe("MSCONS");
        rows[0].GetProperty("controlReference").GetString().ShouldBe("REF1");
        rows[0].GetProperty("receivedAt").GetDateTimeOffset().ShouldBe(new DateTimeOffset(2026, 12, 21, 9, 0, 0, TimeSpan.Zero));
        rows[1].GetProperty("sender").ValueKind.ShouldBe(JsonValueKind.Null);
        rows[1].GetProperty("errorCount").GetInt32().ShouldBe(1);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(501)]
    public async Task A_take_out_of_range_is_400_without_asking_the_parser(int take)
    {
        var parser = StubHandler.Answering(HttpStatusCode.OK);
        await using var portal = Portal(parser);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"/bff/messages?take={take}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        parser.Requests.ShouldBe(0);
    }

    [Fact]
    public async Task The_detail_combines_state_raw_text_and_explanation()
    {
        string? explained = null;
        var parser = StubHandler.Responding(request => request.RequestUri!.AbsolutePath switch
        {
            var p when p == $"/api/messages/{MessageId}" => new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(Status) },
            var p when p == $"/api/messages/{MessageId}/content" => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(Mscons, Encoding.UTF8, "text/plain") },
            "/api/messages/explain" => Explain(request, out explained),
            _ => new HttpResponseMessage(HttpStatusCode.NotFound),
        });
        await using var portal = Portal(parser);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"/bff/messages/{MessageId}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        explained.ShouldBe(Mscons);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = json.RootElement;
        root.GetProperty("state").GetString().ShouldBe("Rejected");
        root.GetProperty("receivedAt").GetDateTimeOffset().ShouldBe(new DateTimeOffset(2026, 10, 25, 0, 30, 0, TimeSpan.Zero));
        root.GetProperty("messageTypes")[0].GetString().ShouldBe("MSCONS");
        root.GetProperty("errors")[0].GetProperty("segment").GetString().ShouldBe("QTY");
        root.GetProperty("history").GetArrayLength().ShouldBe(2);
        root.GetProperty("content").GetString().ShouldBe(Mscons);
        root.GetProperty("segments")[1].GetProperty("fields")[0].GetProperty("meaning").GetString().ShouldBe("Metered services consumption report");
        root.GetProperty("explanationError").ValueKind.ShouldBe(JsonValueKind.Null);

        static HttpResponseMessage Explain(HttpRequestMessage request, out string? body)
        {
            request.Content!.Headers.ContentType!.MediaType.ShouldBe("text/plain");
            body = request.Content.ReadAsStringAsync().GetAwaiter().GetResult();
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(Explanation) };
        }
    }

    [Fact]
    public async Task Text_that_is_not_EDIFACT_is_shown_with_the_reason_instead_of_an_explanation()
    {
        var parser = StubHandler.Responding(request => request.RequestUri!.AbsolutePath switch
        {
            var p when p == $"/api/messages/{MessageId}" => new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(Status) },
            var p when p == $"/api/messages/{MessageId}/content" => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("hello", Encoding.UTF8, "text/plain") },
            "/api/messages/explain" => Problem(HttpStatusCode.UnprocessableEntity, "Not EDIFACT", "Not readable as EDIFACT at line 1, column 6: expected '+'"),
            _ => new HttpResponseMessage(HttpStatusCode.NotFound),
        });
        await using var portal = Portal(parser);
        using var http = portal.CreateClient();

        using var response = await http.GetAsync(new Uri($"/bff/messages/{MessageId}", UriKind.Relative));

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        json.RootElement.GetProperty("segments").ValueKind.ShouldBe(JsonValueKind.Null);
        json.RootElement.GetProperty("messageTypes").GetArrayLength().ShouldBe(0);
        json.RootElement.GetProperty("explanationError").GetString().ShouldBe("Not readable as EDIFACT at line 1, column 6: expected '+'");
    }

    [Fact]
    public async Task An_unknown_message_is_404_and_a_failing_explainer_is_502()
    {
        await using (var portal = Portal(StubHandler.Answering(HttpStatusCode.NotFound)))
        {
            using var http = portal.CreateClient();
            using var response = await http.GetAsync(new Uri($"/bff/messages/{MessageId}", UriKind.Relative));
            response.StatusCode.ShouldBe(HttpStatusCode.NotFound);
        }

        var broken = StubHandler.Responding(request => request.RequestUri!.AbsolutePath == "/api/messages/explain"
            ? new HttpResponseMessage(HttpStatusCode.InternalServerError)
            : new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = request.RequestUri.AbsolutePath.EndsWith("/content", StringComparison.Ordinal)
                    ? new StringContent(Mscons)
                    : JsonContent.Create(Status),
            });
        await using (var portal = Portal(broken))
        {
            using var http = portal.CreateClient();
            using var response = await http.GetAsync(new Uri($"/bff/messages/{MessageId}", UriKind.Relative));
            response.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        }
    }

    [Theory]
    [InlineData(HttpStatusCode.OK, "Processed")]
    [InlineData(HttpStatusCode.UnprocessableEntity, "Rejected")]
    public async Task An_upload_is_passed_on_byte_for_byte_and_a_rejection_is_a_result_not_an_error(HttpStatusCode parserStatus, string state)
    {
        byte[]? forwarded = null;
        MediaTypeHeaderValue? forwardedType = null;
        var parser = StubHandler.Responding(request =>
        {
            forwarded = request.Content!.ReadAsByteArrayAsync().GetAwaiter().GetResult();
            forwardedType = request.Content.Headers.ContentType;
            return new HttpResponseMessage(parserStatus)
            {
                Content = JsonContent.Create(new { id = MessageId, state, errors = Array.Empty<object>(), history = Array.Empty<object>() }),
            };
        });
        await using var portal = Portal(parser);
        using var http = portal.CreateClient();
        // A UNOC file in ISO 8859-1: "ß" is one byte, 0xDF. Re-encoding it as UTF-8 would corrupt the name.
        var latin1 = Encoding.Latin1.GetBytes("UNB+UNOC:3+9900000000003:500+9900000000010:500+260116:0630+REF1'NAD+DP++Groß'");
        using var body = new ByteArrayContent(latin1);
        body.Headers.ContentType = MediaTypeHeaderValue.Parse("text/plain; charset=iso-8859-1");

        using var response = await http.PostAsync(new Uri("/bff/messages", UriKind.Relative), body);

        response.StatusCode.ShouldBe(HttpStatusCode.Created);
        response.Headers.Location!.OriginalString.ShouldBe($"/bff/messages/{MessageId}");
        (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("state").GetString().ShouldBe(state);
        parser.LastRequestUri!.AbsolutePath.ShouldBe("/api/messages");
        forwarded.ShouldBe(latin1);
        forwardedType!.CharSet.ShouldBe("iso-8859-1");
    }

    [Fact]
    public async Task An_empty_or_unreadable_upload_is_400_and_a_wrong_type_415()
    {
        var parser = StubHandler.Responding(_ => Problem(HttpStatusCode.BadRequest, "Not readable", "The body is not valid UTF-8."));
        await using var portal = Portal(parser);
        using var http = portal.CreateClient();

        using var empty = await http.PostAsync(new Uri("/bff/messages", UriKind.Relative), new StringContent("", Encoding.UTF8, "text/plain"));
        empty.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        parser.Requests.ShouldBe(0);

        using var unreadable = await http.PostAsync(new Uri("/bff/messages", UriKind.Relative), new ByteArrayContent([0xC3, 0x28]) { Headers = { ContentType = new MediaTypeHeaderValue("text/plain") } });
        unreadable.StatusCode.ShouldBe(HttpStatusCode.BadRequest);
        (await unreadable.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("detail").GetString().ShouldBe("The body is not valid UTF-8.");

        using var json = await http.PostAsync(new Uri("/bff/messages", UriKind.Relative), JsonContent.Create(new { content = "UNB" }));
        json.StatusCode.ShouldBe(HttpStatusCode.UnsupportedMediaType);
    }

    [Fact]
    public async Task A_parser_that_is_down_gives_502()
    {
        await using var portal = Portal(StubHandler.Down());
        using var http = portal.CreateClient();

        using var list = await http.GetAsync(new Uri("/bff/messages", UriKind.Relative));
        using var upload = await http.PostAsync(new Uri("/bff/messages", UriKind.Relative), new StringContent(Mscons, Encoding.UTF8, "text/plain"));

        list.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
        upload.StatusCode.ShouldBe(HttpStatusCode.BadGateway);
    }

    private static HttpResponseMessage Problem(HttpStatusCode status, string title, string detail) =>
        new(status) { Content = JsonContent.Create(new { title, detail, status = (int)status }, mediaType: new MediaTypeHeaderValue("application/problem+json")) };

    private static WebApplicationFactory<Program> Portal(StubHandler parser) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:EdifactParser", "http://parser.test/");
            host.ConfigureTestServices(services =>
                services.AddHttpClient<EdifactParserClient>().ConfigurePrimaryHttpMessageHandler(() => parser));
        });
}
