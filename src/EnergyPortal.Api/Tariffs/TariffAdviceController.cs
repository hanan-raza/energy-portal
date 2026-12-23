using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Upstreams;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.Extensions.Options;

namespace EnergyPortal.Api.Tariffs;

/// <summary>Tariff advisor (Tarifberater): would the dynamic tariff have been cheaper for this customer?</summary>
[ApiController]
[Route("bff/customers/{id:guid}/tariff-advice")]
[OwnDataOnly(OwnedResource.Customer, "id")]
public sealed class TariffAdviceController(BillingEngineClient billing, IOptions<TariffAdvisorOptions> options) : ControllerBase
{
    /// <summary>The comparison covers a year at most: the page asks for a month or a year so far.</summary>
    public const int MaxDays = 366;

    /// <summary>The customer's fixed tariffs against the configured dynamic tariff, priced by the billing engine.</summary>
    /// <param name="id">Technical key of the customer.</param>
    /// <param name="periodStart">First day (<c>yyyy-MM-dd</c>).</param>
    /// <param name="periodEnd">Last day, inclusive; at most 366 days after <paramref name="periodStart"/>.</param>
    /// <param name="cancellationToken">Aborts the upstream call when the browser goes away.</param>
    /// <response code="200">The totals, which tariff was cheaper and by how much, in total and per contract.</response>
    /// <response code="400">Missing or reversed dates, or more than 366 days.</response>
    /// <response code="404">The billing engine does not know the customer.</response>
    /// <response code="422">The billing engine cannot compare, e.g. no contract supplies in the period or values are missing.</response>
    /// <response code="502">The billing engine is unavailable.</response>
    /// <response code="503">No dynamic tariff is configured for the portal.</response>
    [HttpGet]
    [ProducesResponseType<TariffAdvice>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status422UnprocessableEntity)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Get(
        Guid id,
        [FromQuery, BindRequired] DateOnly periodStart,
        [FromQuery, BindRequired] DateOnly periodEnd,
        CancellationToken cancellationToken = default)
    {
        if (ModelState.IsValid && periodEnd < periodStart)
        {
            ModelState.AddModelError(nameof(periodEnd), "The period ends before it starts.");
        }
        else if (ModelState.IsValid && periodEnd.DayNumber - periodStart.DayNumber + 1 > MaxDays)
        {
            ModelState.AddModelError(nameof(periodEnd), $"The period can cover at most {MaxDays} days.");
        }

        if (!ModelState.IsValid)
        {
            return ValidationProblem(ModelState);
        }

        if (options.Value.DynamicTariffId is not { } dynamicTariffId)
        {
            return Problem(
                statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "No dynamic tariff configured",
                detail: $"Set {TariffAdvisorOptions.Section}:{nameof(TariffAdvisorOptions.DynamicTariffId)} to the billing engine key of the dynamic tariff.");
        }

        try
        {
            var comparison = await billing.FindTariffComparisonAsync(id, periodStart, periodEnd, dynamicTariffId, cancellationToken);
            return comparison is null
                ? Problem(statusCode: StatusCodes.Status404NotFound, title: "Unknown customer", detail: $"No customer with key {id}.")
                : Ok(TariffAdvice.From(id, comparison));
        }
        catch (UpstreamException ex) when (ex.UpstreamStatus == StatusCodes.Status422UnprocessableEntity)
        {
            // The billing engine explains why it cannot compare (no supply, missing values); the page shows that sentence.
            return Problem(statusCode: StatusCodes.Status422UnprocessableEntity, title: ex.UpstreamTitle ?? "The tariffs cannot be compared", detail: ex.UpstreamDetail);
        }
    }
}
