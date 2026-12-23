using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Consumption;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace EnergyPortal.Api.Co2;

/// <summary>CO₂ estimate of a market location (Marktlokation, MaLo): monthly energy from meter-data-service × a grid factor.</summary>
[ApiController]
[Route("bff/market-locations/{maLoId}/co2")]
[OwnDataOnly(OwnedResource.MarketLocation, "maLoId")]
public sealed class Co2Controller(MeterDataClient meterData, EmissionFactorService factors) : ControllerBase
{
    /// <summary>Monthly kg CO₂ for German calendar months.</summary>
    /// <param name="maLoId">11-digit MaLo-ID with a valid check digit.</param>
    /// <param name="from">First German calendar day, inclusive (<c>yyyy-MM-dd</c>).</param>
    /// <param name="to">Last German calendar day, inclusive; at most 366 days after <paramref name="from"/>.</param>
    /// <param name="cancellationToken">Aborts the upstream call when the browser goes away.</param>
    /// <response code="200">One entry per month with values, the total and the factor source.</response>
    /// <response code="400">Malformed MaLo-ID, missing or reversed dates, or more than 366 days.</response>
    /// <response code="404">meter-data-service does not know the market location.</response>
    /// <response code="502">meter-data-service is unavailable.</response>
    [HttpGet]
    [ProducesResponseType<Co2Report>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Get(
        string maLoId,
        [FromQuery, BindRequired] DateOnly from,
        [FromQuery, BindRequired] DateOnly to,
        CancellationToken cancellationToken = default)
    {
        MeterDataRequest.Validate(ModelState, maLoId, from, to, ConsumptionController.MaxDays);
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var report = await meterData.FindConsumptionAsync(maLoId, from, to, "Month", cancellationToken);
        if (report is null)
        {
            return Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown market location", detail: $"No market location '{maLoId}'.");
        }

        var months = report.Totals.Select(ConsumptionPoint.From).Select(point =>
        {
            var factor = factors.GramsPerKwh(point.Day.Month);
            var kg = decimal.Round(point.EnergyKwh * factor / 1000m, 2, MidpointRounding.AwayFromZero);
            return new Co2Month(point.Day, point.EnergyKwh, factor, kg, point.CompletenessPercent);
        }).ToList();

        return Ok(new Co2Report(
            report.MarketLocationId,
            report.Direction,
            report.From,
            report.To,
            report.TotalEnergyKwh,
            months.Sum(m => m.Co2Kg),
            report.CompletenessPercent,
            factors.Source,
            months));
    }
}
