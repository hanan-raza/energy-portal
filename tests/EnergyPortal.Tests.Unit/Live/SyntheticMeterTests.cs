using EnergyPortal.Api.Live;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Live;

public sealed class SyntheticMeterTests
{
    private static readonly TimeZoneInfo Berlin = TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");

    [Fact]
    public void Readings_are_back_to_back_quarter_hours_numbered_from_one()
    {
        var meter = new SyntheticMeter(new DateTimeOffset(2026, 6, 1, 22, 0, 0, TimeSpan.Zero), seed: 1);

        var readings = Enumerable.Range(0, 10).Select(_ => meter.Next()).ToList();

        readings.Select(r => r.Sequence).ShouldBe([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        readings.ShouldAllBe(r => r.IntervalEnd - r.IntervalStart == TimeSpan.FromMinutes(15));
        readings.Zip(readings.Skip(1)).ShouldAllBe(pair => pair.First.IntervalEnd == pair.Second.IntervalStart);
    }

    [Fact]
    public void Times_are_German_local_time_with_their_offset()
    {
        var summer = new SyntheticMeter(new DateTimeOffset(2026, 6, 1, 22, 0, 0, TimeSpan.Zero)).Next();
        var winter = new SyntheticMeter(new DateTimeOffset(2026, 12, 1, 23, 0, 0, TimeSpan.Zero)).Next();

        summer.IntervalStart.ShouldBe(new DateTimeOffset(2026, 6, 2, 0, 0, 0, TimeSpan.FromHours(2)));
        summer.IntervalStart.Offset.ShouldBe(TimeSpan.FromHours(2));
        winter.IntervalStart.Offset.ShouldBe(TimeSpan.FromHours(1));
    }

    [Theory]
    [InlineData(2026, 3, 29, 92)]   // clocks go forward: 23-hour day
    [InlineData(2026, 10, 25, 100)] // clocks go back: 25-hour day
    [InlineData(2026, 6, 15, 96)]
    public void A_German_day_has_as_many_quarter_hours_as_it_has_hours_times_four(int year, int month, int day, int expected)
    {
        var localMidnight = new DateTime(year, month, day, 0, 0, 0, DateTimeKind.Unspecified);
        var start = new DateTimeOffset(localMidnight, Berlin.GetUtcOffset(localMidnight));
        var meter = new SyntheticMeter(start);

        var count = 0;
        while (meter.Next().IntervalStart.Day == day)
        {
            count++;
        }

        count.ShouldBe(expected);
    }

    [Fact]
    public void The_same_seed_gives_the_same_values()
    {
        var start = new DateTimeOffset(2026, 6, 1, 0, 0, 0, TimeSpan.Zero);
        var first = new SyntheticMeter(start, seed: 42);
        var second = new SyntheticMeter(start, seed: 42);

        Enumerable.Range(0, 96).Select(_ => first.Next()).ShouldBe(Enumerable.Range(0, 96).Select(_ => second.Next()));
    }

    [Fact]
    public void Values_are_positive_with_meter_resolution_of_one_watt_hour()
    {
        var meter = new SyntheticMeter(new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero), seed: 7);

        var values = Enumerable.Range(0, 96 * 7).Select(_ => meter.Next().EnergyKwh).ToList();

        values.ShouldAllBe(v => v > 0m);
        values.ShouldAllBe(v => decimal.Round(v, 3) == v);
    }

    [Fact]
    public void The_daily_shape_has_an_evening_peak_above_the_night_base()
    {
        static double At(int hour) => SyntheticMeter.TypicalKwh(new DateTimeOffset(2026, 6, 1, hour, 0, 0, TimeSpan.FromHours(2)));

        At(19).ShouldBeGreaterThan(At(7));
        At(7).ShouldBeGreaterThan(At(3));
        At(19).ShouldBeGreaterThan(3 * At(3));
    }

    [Fact]
    public void A_year_adds_up_to_a_typical_household_consumption()
    {
        var meter = new SyntheticMeter(new DateTimeOffset(2025, 12, 31, 23, 0, 0, TimeSpan.Zero), seed: 3);

        var year = Enumerable.Range(0, 365 * 96).Sum(_ => meter.Next().EnergyKwh);

        year.ShouldBeInRange(3000m, 4000m);
    }
}
