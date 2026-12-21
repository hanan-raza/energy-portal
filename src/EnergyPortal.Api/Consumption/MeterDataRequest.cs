using Microsoft.AspNetCore.Mvc.ModelBinding;

namespace EnergyPortal.Api.Consumption;

/// <summary>Checks shared by the pages that read a market location's meter data for a period of German calendar days.</summary>
public static class MeterDataRequest
{
    /// <summary>
    /// Adds an error per bad field: the MaLo-ID check digit, reversed dates and a period longer than
    /// <paramref name="maxDays"/>. Both days are inclusive.
    /// </summary>
    public static void Validate(ModelStateDictionary modelState, string maLoId, DateOnly from, DateOnly to, int maxDays)
    {
        ArgumentNullException.ThrowIfNull(modelState);

        if (!MarketLocationIds.IsValid(maLoId))
        {
            modelState.AddModelError(nameof(maLoId), $"'{maLoId}' is not a valid MaLo-ID (11 digits with check digit).");
        }

        if (to < from)
        {
            modelState.AddModelError(nameof(to), $"'to' ({to:yyyy-MM-dd}) is before 'from' ({from:yyyy-MM-dd}).");
        }
        else if (to.DayNumber - from.DayNumber + 1 > maxDays)
        {
            modelState.AddModelError(nameof(to), $"At most {maxDays} days can be charted at once.");
        }
    }
}
