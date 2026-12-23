using EnergyPortal.Api.Auth;
using EnergyPortal.Api.Co2;
using EnergyPortal.Api.Forecast;
using EnergyPortal.Api.Health;
using EnergyPortal.Api.Live;
using EnergyPortal.Api.Tariffs;
using EnergyPortal.Api.Upstreams;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddUpstreamClients(builder.Configuration);
builder.Services.AddPortalAuthentication(builder.Configuration);
builder.Services.AddUpstreamHealthChecks();
builder.Services.AddLiveMeter(builder.Configuration);
builder.Services.AddForecasts(builder.Configuration);
builder.Services.AddCo2Estimates(builder.Configuration);
builder.Services.AddTariffAdvisor(builder.Configuration);
builder.Services.AddControllers();
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseExceptionHandler();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
}

app.MapControllers();
// Open, so docker and a load balancer can probe it; it names the services, not any customer data.
app.MapUpstreamHealth().AllowAnonymous();
app.MapHub<LiveMeterHub>(LiveMeterHub.Path);

app.Run();

/// <summary>Entry point; public so the tests can host the API with WebApplicationFactory.</summary>
public partial class Program;
