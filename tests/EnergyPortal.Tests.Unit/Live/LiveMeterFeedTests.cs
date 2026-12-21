using EnergyPortal.Api.Live;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Live;

public sealed class LiveMeterFeedTests
{
    private static LiveMeterFeed Feed(DateTimeOffset now) =>
        new(new FakeTimeProvider(now), Options.Create(new LiveMeterOptions { Seed = 5 }));

    [Fact]
    public void Starts_with_one_day_of_history_ending_at_the_current_quarter_hour()
    {
        var feed = Feed(new DateTimeOffset(2026, 12, 22, 9, 37, 12, TimeSpan.Zero));

        var recent = feed.Recent();

        recent.Count.ShouldBe(LiveMeterFeed.Capacity);
        recent[^1].IntervalEnd.ShouldBe(new DateTimeOffset(2026, 12, 22, 9, 30, 0, TimeSpan.Zero));
        recent[0].IntervalStart.ShouldBe(new DateTimeOffset(2026, 12, 21, 9, 30, 0, TimeSpan.Zero));
    }

    [Fact]
    public void Advancing_appends_the_next_quarter_hour_and_drops_the_oldest()
    {
        var feed = Feed(new DateTimeOffset(2026, 12, 22, 9, 30, 0, TimeSpan.Zero));
        var before = feed.Recent();

        var next = feed.Advance();
        var after = feed.Recent();

        next.Sequence.ShouldBe(before[^1].Sequence + 1);
        next.IntervalStart.ShouldBe(before[^1].IntervalEnd);
        after.Count.ShouldBe(LiveMeterFeed.Capacity);
        after[0].ShouldBe(before[1]);
        after[^1].ShouldBe(next);
    }

    [Fact]
    public void Recent_is_a_snapshot_that_later_readings_do_not_change()
    {
        var feed = Feed(new DateTimeOffset(2026, 12, 22, 9, 30, 0, TimeSpan.Zero));
        var snapshot = feed.Recent();
        var last = snapshot[^1];

        feed.Advance();

        snapshot[^1].ShouldBe(last);
    }
}
