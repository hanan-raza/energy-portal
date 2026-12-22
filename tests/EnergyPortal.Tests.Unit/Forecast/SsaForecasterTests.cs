using EnergyPortal.Api.Forecast;
using Shouldly;

namespace EnergyPortal.Tests.Unit.Forecast;

public sealed class SsaForecasterTests
{
    /// <summary>A household quarter: 10 kWh on weekdays, 12 kWh at weekends, small repeatable wobble. Day 0 is a Monday.</summary>
    private static List<decimal> WeeklyHistory(int days) =>
        [.. Enumerable.Range(0, days).Select(d => (d % 7 >= 5 ? 12m : 10m) + (((d * 37) % 11) - 5) * 0.02m)];

    [Fact]
    public void Learns_the_weekly_rhythm_so_the_weekend_is_forecast_higher()
    {
        var history = WeeklyHistory(91); // ends on a Sunday, so the forecast starts on a Monday

        var forecast = SsaForecaster.Forecast(history, horizon: 7);

        forecast.Count.ShouldBe(7);
        var weekdays = forecast.Take(5).Average(f => f.EnergyKwh);
        var weekend = forecast.Skip(5).Average(f => f.EnergyKwh);
        (weekend - weekdays).ShouldBeInRange(1.5m, 2.5m);
        forecast.ShouldAllBe(f => Math.Abs(f.EnergyKwh - 10.5m) < 2m);
    }

    [Fact]
    public void Every_value_lies_inside_its_confidence_band()
    {
        var forecast = SsaForecaster.Forecast(WeeklyHistory(60), horizon: 14);

        forecast.ShouldAllBe(f => f.LowerKwh <= f.EnergyKwh && f.EnergyKwh <= f.UpperKwh && f.UpperKwh > f.LowerKwh);
    }

    [Fact]
    public void The_band_widens_with_more_noise()
    {
        var calm = WeeklyHistory(91);
        var random = new Random(11);
        var noisy = calm.Select(v => v + (decimal)((random.NextDouble() - 0.5) * 4)).ToList();

        static decimal Width(IReadOnlyList<ForecastValue> f) => f.Average(v => v.UpperKwh - v.LowerKwh);

        Width(SsaForecaster.Forecast(noisy, 7)).ShouldBeGreaterThan(2 * Width(SsaForecaster.Forecast(calm, 7)));
    }

    [Fact]
    public void The_same_history_gives_the_same_forecast()
    {
        var history = WeeklyHistory(91);

        SsaForecaster.Forecast(history, 7).ShouldBe(SsaForecaster.Forecast(history, 7));
    }

    [Fact]
    public void Only_the_last_thirteen_weeks_are_used()
    {
        var recent = WeeklyHistory(SsaForecaster.TrainingDays);
        var withOldWinter = Enumerable.Repeat(40m, 200).Concat(recent).ToList();

        SsaForecaster.Forecast(withOldWinter, 7).ShouldBe(SsaForecaster.Forecast(recent, 7));
    }

    [Fact]
    public void Energy_and_its_bounds_are_never_negative()
    {
        // A PV plant in late autumn: feed-in falling towards zero, with sunny and grey days.
        var history = Enumerable.Range(0, 60).Select(d => Math.Max(0m, 6m - (d * 0.1m)) + (d % 3 == 0 ? 3m : 0m)).ToList();

        var forecast = SsaForecaster.Forecast(history, 14);

        forecast.ShouldAllBe(f => f.EnergyKwh >= 0m && f.LowerKwh >= 0m && f.UpperKwh >= 0m);
        forecast.ShouldContain(f => f.LowerKwh == 0m);
    }

    [Fact]
    public void Values_have_watt_hour_resolution()
    {
        SsaForecaster.Forecast(WeeklyHistory(40), 7).ShouldAllBe(f =>
            decimal.Round(f.EnergyKwh, 3) == f.EnergyKwh && decimal.Round(f.LowerKwh, 3) == f.LowerKwh && decimal.Round(f.UpperKwh, 3) == f.UpperKwh);
    }

    [Fact]
    public void Less_than_a_month_of_history_is_refused()
    {
        Should.Throw<ArgumentOutOfRangeException>(() => SsaForecaster.Forecast(WeeklyHistory(30), 7));
        SsaForecaster.Forecast(WeeklyHistory(31), 7).Count.ShouldBe(7);
    }
}
