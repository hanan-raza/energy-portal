# ADR 001 — Train the consumption forecast on the last 13 weeks

- Status: Accepted
- Date: 2026-12-22

## Context

The consumption page shows a 7-day forecast with a confidence band. The BFF trains ML.NET's singular spectrum analysis
(SSA, `ForecastBySsa`) on daily energy from meter-data-service when a chart asks for it, and caches the result for an hour.

SSA splits a series into trend, periodic parts and noise. For a few days ahead, the periodic part that matters most is
the weekly rhythm: a household uses more at the weekend, an office less. The first version trained on a whole year,
because more data sounded better. On the dev data it produced a flat line for the household (10.34 kWh every day) and
missed the weekend bump that is plainly visible in the bars next to it.

## Decision

Train on the **last 91 complete days** (13 weeks) with a window of 14 days. Ask meter-data-service for 119 days, so a
few incomplete days at the end (the latest import is often partial) still leave a full quarter. Incomplete or missing
days inside the series are interpolated and reported as `filledDays`; incomplete days at the end are dropped, so the
forecast starts after the last complete day.

The choice comes from a backtest on the two dev locations. Each of the last three weeks was hidden in turn and
forecast from the days before it. Errors are mean absolute error per day; the baseline repeats the previous week.

| Training data | Household | PV plant |
|---|---|---|
| Whole year (350 days) | 0.385 kWh | 2.28 kWh |
| Last 91 days | **0.073 kWh** | **2.20 kWh** |
| Repeat last week (baseline) | 0.225 kWh | 2.98 kWh |

With a year of data, the seasonal swing (winter use rising, summer PV) is larger than the weekly rhythm, so SSA spends
its components on the season and the forecast flattens. A quarter is long enough for 13 repetitions of the week and
short enough that the season is only a mild trend. An explicit `rank` was also tried (3, 5, 7); it changed nothing,
so the automatic choice stays.

## Consequences

- The household forecast now has the weekend in it and beats the naive baseline by a factor of three on the dev
  data. The PV forecast is only slightly better than the baseline, and its band is wide: sunshine is weather, and a
  meter history cannot predict weather. The band says so honestly.
- Fewer than 31 complete days give 422 instead of a forecast. One month is the least that shows the weekly pattern
  more than four times.
- The numbers come from synthetic dev data. With real customer data the window should be backtested again, which is
  why the training length is one constant (`SsaForecaster.TrainingDays`).
- The lower bound is cut at 0, since energy cannot be negative. In winter the PV band therefore often starts at 0.
