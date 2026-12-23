# Build context is the repository root, because Directory.Build.props sits there.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /repo

# Project file first so the restore layer is cached until a dependency changes.
COPY Directory.Build.props .editorconfig ./
COPY src/EnergyPortal.Api/EnergyPortal.Api.csproj src/EnergyPortal.Api/
RUN dotnet restore src/EnergyPortal.Api/EnergyPortal.Api.csproj

COPY src/ src/
RUN dotnet publish src/EnergyPortal.Api/EnergyPortal.Api.csproj \
    -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
# The SSA forecast runs on Intel MKL, whose Linux build needs Intel's OpenMP runtime (libiomp5.so), and
# no NuGet package ships that for Linux. LLVM's libomp is ABI-compatible with it, so install that and
# give it the name MKL looks for. The image is x64 only, as ML.NET has no MKL build for arm64.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libomp5-18 \
    && rm -rf /var/lib/apt/lists/* \
    && ln -s libomp.so.5 /usr/lib/x86_64-linux-gnu/libiomp5.so
# The keys that encrypt the session cookie; compose mounts a volume here so a rebuild does not sign everyone out.
# Created now so the volume starts out owned by the app user, not root.
RUN mkdir -p /home/app/.aspnet/DataProtection-Keys && chown -R $APP_UID /home/app/.aspnet
WORKDIR /app
COPY --from=build /app ./
ENV ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "EnergyPortal.Api.dll"]
