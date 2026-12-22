using EnergyPortal.Api.Forecast;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Forecast;

public sealed class ForecastHistoryTests
{
    private static readonly DateOnly First = new(2026, 12, 1);

    private static DailyEnergy Day(int offset, decimal kwh, decimal completeness = 100m) => new(First.AddDays(offset), kwh, completeness);

    [Fact]
    public void Complete_days_pass_through_in_calendar_order()
    {
        var history = ForecastHistory.Build([Day(2, 12m), Day(0, 10m), Day(1, 11m)]).ShouldNotBeNull();

        history.From.ShouldBe(First);
        history.To.ShouldBe(First.AddDays(2));
        history.Values.ShouldBe([10m, 11m, 12m]);
        history.FilledDays.ShouldBe(0);
    }

    [Fact]
    public void Missing_and_partly_stored_days_inside_are_interpolated()
    {
        // Day 1 is missing entirely and day 2 has only half its values: both would read as a drop in use.
        var history = ForecastHistory.Build([Day(0, 10m), Day(2, 6m, completeness: 50m), Day(3, 13m)]).ShouldNotBeNull();

        history.Values.ShouldBe([10m, 11m, 12m, 13m]);
        history.FilledDays.ShouldBe(2);
    }

    [Fact]
    public void Incomplete_days_at_the_end_are_left_out_so_the_forecast_starts_after_the_last_complete_day()
    {
        var history = ForecastHistory.Build([Day(0, 10m), Day(1, 11m), Day(2, 4m, completeness: 37.5m)]).ShouldNotBeNull();

        history.To.ShouldBe(First.AddDays(1));
        history.Values.ShouldBe([10m, 11m]);
    }

    [Fact]
    public void Incomplete_days_at_the_start_are_left_out()
    {
        var history = ForecastHistory.Build([Day(0, 2m, completeness: 20m), Day(1, 11m)]).ShouldNotBeNull();

        history.From.ShouldBe(First.AddDays(1));
        history.Days.ShouldBe(1);
    }

    [Fact]
    public void Only_the_newest_days_are_kept_and_only_their_gaps_counted()
    {
        // Day 1 is missing (before the window kept), day 4 is missing (inside it).
        var history = ForecastHistory.Build([Day(0, 1m), Day(2, 3m), Day(3, 4m), Day(5, 6m)], maxDays: 3).ShouldNotBeNull();

        history.From.ShouldBe(First.AddDays(3));
        history.Values.ShouldBe([4m, 5m, 6m]);
        history.FilledDays.ShouldBe(1);
    }

    [Fact]
    public void Without_a_complete_day_there_is_no_history()
    {
        ForecastHistory.Build([Day(0, 2m, completeness: 20m)]).ShouldBeNull();
        ForecastHistory.Build([]).ShouldBeNull();
    }
}
