using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Consumption;
using Microsoft.AspNetCore.Mvc;

namespace EnergyPortal.Api.Forecast;

/// <summary>Daily consumption forecast of a market location (Marktlokation, MaLo).</summary>
[ApiController]
[Route("bff/market-locations/{maLoId}/forecast")]
[OwnDataOnly(OwnedResource.MarketLocation, "maLoId")]
public sealed class ForecastController(ForecastService forecasts) : ControllerBase
{
    public const int MaxDays = 31;

    /// <summary>Forecast for the days after the last complete day of history, with a 95 % confidence band.</summary>
    /// <param name="maLoId">11-digit MaLo-ID with a valid check digit.</param>
    /// <param name="days">Days to forecast, 1 to 31 (default 7).</param>
    /// <param name="cancellationToken">Aborts the upstream call when the browser goes away.</param>
    /// <response code="200">The forecast.</response>
    /// <response code="400">Malformed MaLo-ID or days outside 1–31.</response>
    /// <response code="404">meter-data-service does not know the market location.</response>
    /// <response code="422">Not enough complete days of history to train on.</response>
    /// <response code="502">meter-data-service is unavailable.</response>
    [HttpGet]
    [ProducesResponseType<ConsumptionForecast>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    public async Task<IActionResult> Get(string maLoId, [FromQuery] int days = 7, CancellationToken cancellationToken = default)
    {
        if (!MarketLocationIds.IsValid(maLoId))
        {
            ModelState.AddModelError(nameof(maLoId), $"'{maLoId}' is not a valid MaLo-ID (11 digits with check digit).");
        }

        if (days is < 1 or > MaxDays)
        {
            ModelState.AddModelError(nameof(days), $"'days' must be between 1 and {MaxDays}.");
        }

        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        return await forecasts.ForecastAsync(maLoId, days, cancellationToken) switch
        {
            ForecastResult.Ready ready => Ok(ready.Forecast),
            ForecastResult.NotEnoughHistory tooShort => Problem(
                statusCode: StatusCodes.Status422UnprocessableEntity,
                title: "Not enough history for a forecast",
                detail: $"The forecast needs at least {SsaForecaster.MinimumHistoryDays} complete days of meter data in the last {ForecastService.RequestedDays} days; '{maLoId}' has {tooShort.HistoryDays}."),
            _ => Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown market location", detail: $"No market location '{maLoId}'."),
        };
    }
}
