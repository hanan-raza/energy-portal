using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace EnergyPortal.Api.Consumption;

/// <summary>Energy of a market location (Marktlokation, MaLo) for the consumption charts, from meter-data-service.</summary>
[ApiController]
[Route("bff/market-locations/{maLoId}/consumption")]
public sealed class ConsumptionController(MeterDataClient meterData) : ControllerBase
{
    /// <summary>Longest period one chart asks for: the monthly view shows one year, a leap year included.</summary>
    public const int MaxDays = 366;

    /// <summary>Totals per German calendar day or month, ready to plot.</summary>
    /// <param name="maLoId">11-digit MaLo-ID with a valid check digit.</param>
    /// <param name="from">First German calendar day, inclusive (<c>yyyy-MM-dd</c>).</param>
    /// <param name="to">Last German calendar day, inclusive (<c>yyyy-MM-dd</c>).</param>
    /// <param name="granularity"><c>daily</c> (default) or <c>monthly</c>.</param>
    /// <param name="cancellationToken">Aborts the upstream call when the browser goes away.</param>
    /// <response code="200">The chart data; without stored values the total is 0 and <c>points</c> is empty.</response>
    /// <response code="400">Malformed MaLo-ID, unknown granularity, missing or reversed dates, or more than 366 days.</response>
    /// <response code="404">meter-data-service does not know the market location.</response>
    /// <response code="502">meter-data-service is unavailable.</response>
    [HttpGet]
    [ProducesResponseType<ConsumptionChart>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Get(
        string maLoId,
        [FromQuery, BindRequired] DateOnly from,
        [FromQuery, BindRequired] DateOnly to,
        [FromQuery] string granularity = ConsumptionGranularity.Daily,
        CancellationToken cancellationToken = default)
    {
        if (!MarketLocationIds.IsValid(maLoId))
        {
            ModelState.AddModelError(nameof(maLoId), $"'{maLoId}' is not a valid MaLo-ID (11 digits with check digit).");
        }

        var bucket = ConsumptionGranularity.ToMeterDataBucket(granularity);
        if (bucket is null)
        {
            ModelState.AddModelError(nameof(granularity), $"'{granularity}' is not a granularity; use '{ConsumptionGranularity.Daily}' or '{ConsumptionGranularity.Monthly}'.");
        }

        if (to < from)
        {
            ModelState.AddModelError(nameof(to), $"'to' ({to:yyyy-MM-dd}) is before 'from' ({from:yyyy-MM-dd}).");
        }
        else if (to.DayNumber - from.DayNumber + 1 > MaxDays)
        {
            ModelState.AddModelError(nameof(to), $"At most {MaxDays} days can be charted at once.");
        }

        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var report = await meterData.FindConsumptionAsync(maLoId, from, to, bucket!, cancellationToken);
        return report is null
            ? Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown market location", detail: $"No market location '{maLoId}'.")
            : Ok(ConsumptionChart.Create(report, granularity.ToLowerInvariant()));
    }
}
