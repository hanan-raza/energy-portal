namespace EnergyPortal.Api.Live;

/// <summary>
/// One 15-minute energy value (Viertelstundenwert) from the simulated meter. <see cref="Sequence"/> counts up
/// without gaps, so a client that reconnects can tell which pushed readings it already has.
/// </summary>
public sealed record LiveMeterReading(long Sequence, DateTimeOffset IntervalStart, DateTimeOffset IntervalEnd, decimal EnergyKwh);
