using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace EnergyPortal.Api.Consumption;

/// <summary>The 15-minute load profile (Lastgang) of a market location for the heat-map, from meter-data-service.</summary>
[ApiController]
[Route("bff/market-locations/{maLoId}/load-profile")]
[OwnDataOnly(OwnedResource.MarketLocation, "maLoId")]
public sealed class LoadProfileController(MeterDataClient meterData) : ControllerBase
{
    /// <summary>Longest period: one month of quarter hours, which is also meter-data-service's limit at this granularity.</summary>
    public const int MaxDays = 31;

    /// <summary>Every stored 15-minute value, placed on its German calendar day and local clock time.</summary>
    /// <param name="maLoId">11-digit MaLo-ID with a valid check digit.</param>
    /// <param name="from">First German calendar day, inclusive (<c>yyyy-MM-dd</c>).</param>
    /// <param name="to">Last German calendar day, inclusive (<c>yyyy-MM-dd</c>).</param>
    /// <param name="cancellationToken">Aborts the upstream call when the browser goes away.</param>
    /// <response code="200">The intervals in time order; missing intervals are left out, never sent as zero.</response>
    /// <response code="400">Malformed MaLo-ID, missing or reversed dates, or more than 31 days.</response>
    /// <response code="404">meter-data-service does not know the market location.</response>
    /// <response code="502">meter-data-service is unavailable.</response>
    [HttpGet]
    [ProducesResponseType<LoadProfile>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Get(
        string maLoId,
        [FromQuery, BindRequired] DateOnly from,
        [FromQuery, BindRequired] DateOnly to,
        CancellationToken cancellationToken = default)
    {
        MeterDataRequest.Validate(ModelState, maLoId, from, to, MaxDays);
        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        var series = await meterData.FindQuarterHoursAsync(maLoId, from, to, cancellationToken);
        return series is null
            ? Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown market location", detail: $"No market location '{maLoId}'.")
            : Ok(LoadProfile.Create(series));
    }
}
