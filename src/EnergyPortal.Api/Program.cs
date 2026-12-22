using EnergyPortal.Api.Co2;
using EnergyPortal.Api.Forecast;
using EnergyPortal.Api.Health;
using EnergyPortal.Api.Live;
using EnergyPortal.Api.Tariffs;
using EnergyPortal.Api.Upstreams;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddUpstreamClients(builder.Configuration);
builder.Services.AddUpstreamHealthChecks();
builder.Services.AddLiveMeter(builder.Configuration);
builder.Services.AddForecasts(builder.Configuration);
builder.Services.AddCo2Estimates(builder.Configuration);
builder.Services.AddTariffAdvisor(builder.Configuration);
builder.Services.AddControllers();
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapControllers();
app.MapUpstreamHealth();
app.MapHub<LiveMeterHub>(LiveMeterHub.Path);

app.Run();

/// <summary>Entry point; public so the tests can host the API with WebApplicationFactory.</summary>
public partial class Program;
