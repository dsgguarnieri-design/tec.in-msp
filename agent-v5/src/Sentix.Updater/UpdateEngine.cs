using System;
using System.Collections.Generic;
using System.IO;
using System.ServiceProcess;
using System.Threading;
using System.Threading.Tasks;

namespace Sentix.Updater
{
    public sealed class UpdateEngine
    {
        private readonly UpdaterConfig config;
        private readonly UpdateState state;

        public UpdateEngine(UpdaterConfig config)
        {
            this.config = config;
            state = JsonFile.Read<UpdateState>(Paths.StateFile);
            if (!string.IsNullOrWhiteSpace(state.CurrentVersion)) config.AgentVersion = state.CurrentVersion;
        }

        public async Task RunOnceAsync(CancellationToken cancellationToken)
        {
            Paths.EnsureAll();
            using (SingleInstance single = new SingleInstance("Sentix_Updater_Run"))
            {
                if (!single.Acquired)
                {
                    Log.Info("Outro ciclo de atualizacao ainda esta ativo.");
                    return;
                }

                using (ControlPlaneClient control = new ControlPlaneClient(config))
                {
                    await control.EnrollAsync(cancellationToken).ConfigureAwait(false);
                    if (string.IsNullOrWhiteSpace(config.DeviceToken))
                        throw new InvalidOperationException("Dispositivo sem enrollment e sem credencial individual");
                    if (state.NextRetryUtc > DateTime.UtcNow)
                    {
                        Log.Info("Proxima tentativa agendada para " + state.NextRetryUtc.ToString("o"));
                        return;
                    }

                    CheckResponse check = await control.CheckAsync(cancellationToken).ConfigureAwait(false);
                    if (check == null || !check.success)
                        throw new InvalidOperationException(check == null ? "Resposta vazia do control plane" : check.error ?? "Check recusado");
                    if (check.poll_interval_seconds >= 60) config.PollIntervalSeconds = check.poll_interval_seconds;
                    if (!check.update_available || check.release == null) return;
                    await InstallReleaseAsync(control, check.release, cancellationToken).ConfigureAwait(false);
                }
            }
        }

        private async Task InstallReleaseAsync(ControlPlaneClient control, ReleaseInfo release, CancellationToken cancellationToken)
        {
            string packagePath = Path.Combine(Paths.CacheRoot, "sentix-agent-" + SanitizeVersion(release.version) + ".zip.part");
            string stagingPath = Path.Combine(Paths.VersionRoot, ".staging-" + SanitizeVersion(release.version) + "-" + Guid.NewGuid().ToString("N"));
            string finalPath = Path.Combine(Paths.VersionRoot, SanitizeVersion(release.version));
            bool serviceChanged = false;
            Exception failure = null;
            string failureCode = string.Empty;
            try
            {
                if (Versioning.Compare(Program.Version, release.min_updater_version) < 0)
                    throw new UpdateException("UPDATER_TOO_OLD", "Este release exige Sentix Updater " + release.min_updater_version);

                await Report(control, "queued", release, 0, null, null, null, cancellationToken).ConfigureAwait(false);
                await Report(control, "downloading", release, 5, null, null, null, cancellationToken).ConfigureAwait(false);
                int loggedProgress = -1;
                await ResumableDownloader.DownloadAsync(release.artifact_url, packagePath, release.file_size, delegate(int value)
                {
                    int bucket = value / 10;
                    if (bucket != loggedProgress)
                    {
                        loggedProgress = bucket;
                        Log.Info("Download v" + release.version + ": " + value + "%");
                    }
                }, cancellationToken).ConfigureAwait(false);

                await Report(control, "verifying", release, 45, null, null, null, cancellationToken).ConfigureAwait(false);
                string actualHash = PackageSecurity.ComputeSha256(packagePath);
                if (!string.Equals(actualHash, release.sha256, StringComparison.OrdinalIgnoreCase))
                    throw new UpdateException("HASH_MISMATCH", "SHA-256 do pacote divergente");

                PackageSecurity.ExtractSafe(packagePath, stagingPath);
                string stagedEntryPoint = ResolveEntryPoint(stagingPath, release.entry_point);
                PackageSecurity.VerifyAuthenticode(stagedEntryPoint, release.publisher_thumbprint);
                await Report(control, "staged", release, 60, null, null, null, cancellationToken).ConfigureAwait(false);

                if (Directory.Exists(finalPath))
                {
                    string existingEntryPoint = ResolveEntryPoint(finalPath, release.entry_point);
                    PackageSecurity.VerifyAuthenticode(existingEntryPoint, release.publisher_thumbprint);
                    Directory.Delete(stagingPath, true);
                }
                else
                {
                    Directory.Move(stagingPath, finalPath);
                }

                string newEntryPoint = ResolveEntryPoint(finalPath, release.entry_point);
                await Report(control, "installing", release, 70, null, null, null, cancellationToken).ConfigureAwait(false);
                DateTime installStartedUtc = DateTime.UtcNow;
                StopService(release.service_name);
                ConfigureService(release.service_name, newEntryPoint);
                serviceChanged = true;
                StartService(release.service_name, TimeSpan.FromSeconds(60));

                await Report(control, "validating", release, 85, null, null, null, cancellationToken).ConfigureAwait(false);
                await WaitForHealthAsync(release, installStartedUtc, cancellationToken).ConfigureAwait(false);

                state.PreviousVersion = state.CurrentVersion;
                state.PreviousEntryPoint = state.CurrentEntryPoint;
                state.CurrentVersion = release.version;
                state.CurrentEntryPoint = newEntryPoint;
                state.ConsecutiveFailures = 0;
                state.NextRetryUtc = DateTime.MinValue;
                state.LastErrorCode = string.Empty;
                state.LastErrorMessage = string.Empty;
                JsonFile.WriteAtomic(Paths.StateFile, state);
                if (File.Exists(packagePath)) File.Delete(packagePath);
                await Report(control, "succeeded", release, 100, null, null, null, cancellationToken).ConfigureAwait(false);
                config.AgentVersion = release.version;
                JsonFile.WriteAtomic(Paths.ConfigFile, config);
                Log.Info("Atualizacao para v" + release.version + " confirmada.");
            }
            catch (Exception error)
            {
                failure = error;
                failureCode = error is UpdateException ? ((UpdateException)error).Code : "UPDATE_FAILED";
                Log.Error(failureCode + ": " + error.Message);
            }
            finally
            {
                if (Directory.Exists(stagingPath))
                {
                    try { Directory.Delete(stagingPath, true); } catch { }
                }
            }

            if (failure != null)
            {
                state.ConsecutiveFailures += 1;
                state.NextRetryUtc = RetryPolicy.NextRetry(state.ConsecutiveFailures);
                bool rollbackSucceeded = false;
                if (serviceChanged && !string.IsNullOrWhiteSpace(state.CurrentEntryPoint) && File.Exists(state.CurrentEntryPoint))
                {
                    await Report(control, "rolling_back", release, 90, failureCode, failure.Message, null, cancellationToken).ConfigureAwait(false);
                    try
                    {
                        StopService(release.service_name);
                        ConfigureService(release.service_name, state.CurrentEntryPoint);
                        StartService(release.service_name, TimeSpan.FromSeconds(60));
                        config.AgentVersion = state.CurrentVersion;
                        await Report(control, "rolled_back", release, 100, failureCode, failure.Message, state.NextRetryUtc, cancellationToken).ConfigureAwait(false);
                        rollbackSucceeded = true;
                        Log.Warn("Rollback concluido para v" + state.CurrentVersion);
                    }
                    catch (Exception rollbackError)
                    {
                        failureCode = "ROLLBACK_FAILED";
                        failure = new InvalidOperationException(failure.Message + " | Rollback: " + rollbackError.Message, failure);
                        Log.Error(failure.Message);
                    }
                }

                state.LastErrorCode = failureCode;
                state.LastErrorMessage = failure.Message;
                JsonFile.WriteAtomic(Paths.StateFile, state);
                if (!rollbackSucceeded)
                    await Report(control, "failed", release, 0, failureCode, failure.Message, state.NextRetryUtc, cancellationToken).ConfigureAwait(false);
                throw failure;
            }
        }

        private static async Task Report(ControlPlaneClient control, string status, ReleaseInfo release, int progress, string errorCode, string errorMessage, DateTime? nextRetryUtc, CancellationToken cancellationToken)
        {
            try
            {
                await control.ReportAsync(status, release, progress, errorCode, errorMessage, nextRetryUtc, null, cancellationToken).ConfigureAwait(false);
            }
            catch (Exception reportError)
            {
                Log.Warn("Falha ao transmitir telemetria " + status + ": " + reportError.Message);
            }
        }

        private static string ResolveEntryPoint(string versionPath, string relativeEntryPoint)
        {
            string root = Path.GetFullPath(versionPath).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            string target = Path.GetFullPath(Path.Combine(versionPath, relativeEntryPoint ?? "SentixAgent.exe"));
            if (!target.StartsWith(root, StringComparison.OrdinalIgnoreCase) || !File.Exists(target))
                throw new UpdateException("ENTRY_POINT_MISSING", "Executavel principal nao encontrado no pacote");
            return target;
        }

        private static string SanitizeVersion(string version)
        {
            foreach (char invalid in Path.GetInvalidFileNameChars()) version = version.Replace(invalid, '_');
            return version;
        }

        private static void StopService(string serviceName)
        {
            try
            {
                using (ServiceController service = new ServiceController(serviceName))
                {
                    ServiceControllerStatus status = service.Status;
                    if (status == ServiceControllerStatus.Stopped) return;
                    if (status != ServiceControllerStatus.StopPending) service.Stop();
                    service.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(60));
                }
            }
            catch (InvalidOperationException) { }
        }

        private static void ConfigureService(string serviceName, string executablePath)
        {
            bool exists;
            try
            {
                using (ServiceController service = new ServiceController(serviceName)) { ServiceControllerStatus ignored = service.Status; }
                exists = true;
            }
            catch { exists = false; }
            string serviceCommand = "\"" + executablePath + "\" --service";
            string arguments = exists
                ? "config " + QuoteArgument(serviceName) + " binPath= " + QuoteArgument(serviceCommand) + " start= auto obj= LocalSystem"
                : "create " + QuoteArgument(serviceName) + " binPath= " + QuoteArgument(serviceCommand) + " start= auto obj= LocalSystem DisplayName= " + QuoteArgument("Sentix Agent");
            int exitCode = ProcessRunner.Run("sc.exe", arguments, 30000);
            if (exitCode != 0) throw new UpdateException("SERVICE_CONFIG_FAILED", "sc.exe retornou " + exitCode);
            ProcessRunner.Run("sc.exe", "failure " + QuoteArgument(serviceName) + " reset= 86400 actions= restart/60000/restart/300000/restart/900000", 30000);
        }

        private static string QuoteArgument(string value)
        {
            return "\"" + (value ?? string.Empty).Replace("\"", "\\\"") + "\"";
        }

        private static void StartService(string serviceName, TimeSpan timeout)
        {
            using (ServiceController service = new ServiceController(serviceName))
            {
                service.Refresh();
                if (service.Status != ServiceControllerStatus.Running && service.Status != ServiceControllerStatus.StartPending) service.Start();
                service.WaitForStatus(ServiceControllerStatus.Running, timeout);
            }
        }

        private static async Task WaitForHealthAsync(ReleaseInfo release, DateTime installStartedUtc, CancellationToken cancellationToken)
        {
            DateTime deadline = DateTime.UtcNow.AddSeconds(Math.Max(30, release.health_timeout_seconds));
            while (DateTime.UtcNow < deadline)
            {
                cancellationToken.ThrowIfCancellationRequested();
                if (File.Exists(Paths.HealthFile) && File.GetLastWriteTimeUtc(Paths.HealthFile) >= installStartedUtc)
                {
                    HealthMarker marker = JsonFile.Read<HealthMarker>(Paths.HealthFile);
                    if (string.Equals(Versioning.Normalize(marker.version), Versioning.Normalize(release.version), StringComparison.OrdinalIgnoreCase)
                        && string.Equals(marker.status, "healthy", StringComparison.OrdinalIgnoreCase)) return;
                }
                await Task.Delay(TimeSpan.FromSeconds(5), cancellationToken).ConfigureAwait(false);
            }
            throw new UpdateException("HEALTH_TIMEOUT", "A nova versao nao confirmou saude dentro do prazo");
        }
    }

    public sealed class UpdateException : Exception
    {
        public string Code { get; private set; }
        public UpdateException(string code, string message) : base(message) { Code = code; }
    }
}
