namespace EnergyPortal.Api.Consumption;

/// <summary>The 11-digit ID of a market location (Marktlokations-ID, MaLo-ID).</summary>
/// <remarks>
/// meter-data-service checks the ID as well, but its 400 would reach the browser as a 502 (a backend answered with an
/// error). Checking here first turns a mistyped ID into the 400 it is, without a round trip.
/// </remarks>
public static class MarketLocationIds
{
    public const int Length = 11;

    /// <summary>11 digits, no leading zero, and a valid check digit (Prüfziffer).</summary>
    public static bool IsValid(string? value)
    {
        if (value is null || value.Length != Length || value[0] == '0' || !value.All(char.IsAsciiDigit))
        {
            return false;
        }

        // Digits at odd positions count once, at even positions twice; the check digit tops the sum up to a multiple of ten.
        var sum = 0;
        for (var i = 0; i < Length - 1; i++)
        {
            var digit = value[i] - '0';
            sum += i % 2 == 0 ? digit : digit * 2;
        }

        return value[^1] - '0' == (10 - (sum % 10)) % 10;
    }
}
