using EnergyPortal.Tests.Unit.Auth;
using EnergyPortal.Api.Live;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Live;

/// <summary>The real hub and background push over SignalR, against the API hosted in memory.</summary>
public sealed class LiveMeterHubTests
{
    [Fact]
    public async Task A_client_gets_the_last_day_on_request_and_then_new_readings_pushed()
    {
        await using var portal = Portal(interval: "00:00:00.050");
        await using var connection = Connect(portal);
        var pushed = new TaskCompletionSource<LiveMeterReading>(TaskCreationOptions.RunContinuationsAsynchronously);
        connection.On<LiveMeterReading>(nameof(ILiveMeterClient.Reading), reading => pushed.TrySetResult(reading));

        await connection.StartAsync();
        var recent = await connection.InvokeAsync<IReadOnlyList<LiveMeterReading>>(nameof(LiveMeterHub.GetRecent));
        var next = await pushed.Task.WaitAsync(TimeSpan.FromSeconds(10));

        recent.Count.ShouldBe(LiveMeterFeed.Capacity);
        next.Sequence.ShouldBeGreaterThan(LiveMeterFeed.Capacity);
        next.EnergyKwh.ShouldBeGreaterThan(0m);
    }

    [Fact]
    public async Task Every_connected_client_gets_the_same_readings()
    {
        await using var portal = Portal(interval: "00:00:00.050");
        await using var first = Connect(portal);
        await using var second = Connect(portal);
        var firstSeen = new List<long>();
        var secondSeen = new List<long>();
        var bothHaveThree = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        void Check()
        {
            lock (firstSeen)
            {
                if (firstSeen.Intersect(secondSeen).Count() >= 3)
                {
                    bothHaveThree.TrySetResult();
                }
            }
        }

        first.On<LiveMeterReading>(nameof(ILiveMeterClient.Reading), r => { lock (firstSeen) { firstSeen.Add(r.Sequence); } Check(); });
        second.On<LiveMeterReading>(nameof(ILiveMeterClient.Reading), r => { lock (firstSeen) { secondSeen.Add(r.Sequence); } Check(); });
        await first.StartAsync();
        await second.StartAsync();

        await bothHaveThree.Task.WaitAsync(TimeSpan.FromSeconds(10));
    }

    [Fact]
    public async Task A_zero_interval_is_rejected_at_start_up()
    {
        await using var portal = Portal(interval: "00:00:00");

        Should.Throw<Exception>(() => portal.CreateClient()).ToString().ShouldContain("Interval");
    }

    private static WebApplicationFactory<Program> Portal(string interval) =>
        new SignedInPortal().WithWebHostBuilder(host =>
        {
            host.UseSetting("Services:MeterData", "http://meter-data.test/");
            host.UseSetting("Services:EdifactParser", "http://edifact.test/");
            host.UseSetting("Services:BillingEngine", "http://billing.test/");
            host.UseSetting("LiveMeter:Interval", interval);
        });

    private static HubConnection Connect(WebApplicationFactory<Program> portal) =>
        new HubConnectionBuilder()
            .WithUrl(new Uri(portal.Server.BaseAddress, LiveMeterHub.Path), options =>
            {
                // The in-memory test server has no sockets, so the client talks to it over long polling.
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => portal.Server.CreateHandler();
            })
            .Build();
}
