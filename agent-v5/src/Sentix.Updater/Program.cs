using System;
using System.IO;
using System.ServiceProcess;
using System.Threading;
using System.Threading.Tasks;

namespace Sentix.Updater
{
    public static class Program
    {
        public const string Version = "1.0.0";

        public static int Main(string[] args)
        {
            Paths.EnsureAll();
            if (HasArgument(args, "--service"))
            {
                ServiceBase.Run(new SentixUpdaterService());
                return 0;
            }

            try
            {
                if (HasArgument(args, "--loop"))
                {
                    RunLoopAsync(CancellationToken.None).GetAwaiter().GetResult();
                    return 0;
                }
                RunOnceAsync(CancellationToken.None).GetAwaiter().GetResult();
                return 0;
            }
            catch (Exception error)
            {
                Log.Error("Execucao manual falhou: " + error);
                Console.Error.WriteLine(error.Message);
                return 1;
            }
        }

        internal static async Task RunOnceAsync(CancellationToken cancellationToken)
        {
            if (!File.Exists(Paths.ConfigFile))
                throw new FileNotFoundException("Configuracao do atualizador nao encontrada", Paths.ConfigFile);
            UpdaterConfig config = JsonFile.Read<UpdaterConfig>(Paths.ConfigFile);
            ValidateConfig(config);
            UpdateEngine engine = new UpdateEngine(config);
            await engine.RunOnceAsync(cancellationToken).ConfigureAwait(false);
        }

        internal static async Task RunLoopAsync(CancellationToken cancellationToken)
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                int delaySeconds = 900;
                try
                {
                    UpdaterConfig config = JsonFile.Read<UpdaterConfig>(Paths.ConfigFile);
                    ValidateConfig(config);
                    UpdateEngine engine = new UpdateEngine(config);
                    await engine.RunOnceAsync(cancellationToken).ConfigureAwait(false);
                    delaySeconds = Math.Max(60, config.PollIntervalSeconds);
                }
                catch (OperationCanceledException) { break; }
                catch (Exception error)
                {
                    Log.Error("Ciclo falhou: " + error.Message);
                    delaySeconds = 300;
                }
                await Task.Delay(TimeSpan.FromSeconds(delaySeconds), cancellationToken).ConfigureAwait(false);
            }
        }

        private static void ValidateConfig(UpdaterConfig config)
        {
            Uri api;
            if (config == null || !Uri.TryCreate(config.ApiUrl, UriKind.Absolute, out api) || api.Scheme != Uri.UriSchemeHttps)
                throw new InvalidDataException("ApiUrl HTTPS invalida no updater.json");
            if (string.IsNullOrWhiteSpace(config.DeviceId))
                throw new InvalidDataException("DeviceId ausente no updater.json");
            if (string.IsNullOrWhiteSpace(config.DeviceToken) && string.IsNullOrWhiteSpace(config.EnrollmentToken))
                throw new InvalidDataException("EnrollmentToken ou DeviceToken obrigatorio");
        }

        private static bool HasArgument(string[] args, string expected)
        {
            foreach (string arg in args)
                if (string.Equals(arg, expected, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }
    }

    public sealed class SentixUpdaterService : ServiceBase
    {
        private CancellationTokenSource cancellation;
        private Task worker;

        public SentixUpdaterService()
        {
            ServiceName = "SentixUpdater";
            CanStop = true;
            CanShutdown = true;
            AutoLog = true;
        }

        protected override void OnStart(string[] args)
        {
            cancellation = new CancellationTokenSource();
            worker = Task.Run(delegate { return Program.RunLoopAsync(cancellation.Token); });
            Log.Info("Servico Sentix Updater iniciado v" + Program.Version);
        }

        protected override void OnStop()
        {
            if (cancellation != null) cancellation.Cancel();
            if (worker != null)
            {
                try { worker.Wait(TimeSpan.FromSeconds(20)); } catch { }
            }
            if (cancellation != null) cancellation.Dispose();
            Log.Info("Servico Sentix Updater encerrado.");
        }

        protected override void OnShutdown()
        {
            OnStop();
            base.OnShutdown();
        }
    }
}
