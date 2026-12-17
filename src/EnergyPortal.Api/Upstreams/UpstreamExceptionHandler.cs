using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace EnergyPortal.Api.Upstreams;

/// <summary>
/// Turns an <see cref="UpstreamException"/> from any endpoint into 502 Bad Gateway with problem details,
/// so endpoints do not repeat the same try/catch. Other exceptions go on to the default handler.
/// </summary>
public sealed partial class UpstreamExceptionHandler(IProblemDetailsService problemDetails, ILogger<UpstreamExceptionHandler> logger)
    : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(httpContext);
        if (exception is not UpstreamException upstream)
        {
            return false;
        }

        LogUpstreamFailure(logger, upstream.Service, httpContext.Request.Path, upstream);
        httpContext.Response.StatusCode = StatusCodes.Status502BadGateway;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status502BadGateway,
                Title = "A backend service is unavailable",
                Detail = upstream.Message,
                Extensions = { ["service"] = upstream.Service },
            },
        });
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Upstream {Service} failed while serving {Path}")]
    private static partial void LogUpstreamFailure(ILogger logger, string service, string path, Exception exception);
}
