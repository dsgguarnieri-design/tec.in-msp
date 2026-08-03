using Microsoft.Win32;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Web.Script.Serialization;

namespace Sentix.Bootstrap
{
    public sealed class InstallerConfig
    {
        public string ApiUrl { get; set; }
        public string ClientId { get; set; }
        public string DeviceId { get; set; }
        public string DeviceToken { get; set; }
        public string EnrollmentToken { get; set; }
        public string Channel { get; set; }
        public string AgentVersion { get; set; }
        public string UpdaterVersion { get; set; }
        public int PollIntervalSeconds { get; set; }
    }

    public static class Program
    {
        private const string DefaultApiUrl = "https://base44.app/api/apps/6a4bce411a4d574894ff6f46/functions/agentUpdater";

        public static int Main(string[] args)
        {
            try
            {
                if (!IsAdministrator()) throw new UnauthorizedAccessException("Execute o instalador como administrador.");
                Dictionary<string, string> options = ParseArguments(args);
                string enrollmentToken;
                if (!options.TryGetValue("enrollment-token", out enrollmentToken) || string.IsNullOrWhiteSpace(enrollmentToken))
                    throw new ArgumentException("Use --enrollment-token TOKEN_GERADO_NO_SENTIX");
                string apiUrl = GetOption(options, "api-url", DefaultApiUrl);
                Uri parsedApi;
                if (!Uri.TryCreate(apiUrl, UriKind.Absolute, out parsedApi) || parsedApi.Scheme != Uri.UriSchemeHttps)
                    throw new ArgumentException("--api-url deve ser HTTPS");

                string programFilesRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Sentix Agent", "updater");
                string programDataRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Sentix");
                Directory.CreateDirectory(programFilesRoot);
                Directory.CreateDirectory(programDataRoot);
                SecureDirectory(programDataRoot);

                string updaterPath = Path.Combine(programFilesRoot, "SentixUpdater.exe");
                ExtractUpdater(updaterPath);
                InstallerConfig config = new InstallerConfig();
                config.ApiUrl = apiUrl;
                config.ClientId = GetOption(options, "client-id", string.Empty);
                config.DeviceId = BuildDeviceId();
                config.DeviceToken = string.Empty;
                config.EnrollmentToken = enrollmentToken;
                config.Channel = GetOption(options, "channel", "stable");
                config.AgentVersion = GetOption(options, "agent-version", "0.0.0");
                config.UpdaterVersion = "1.0.0";
                config.PollIntervalSeconds = 900;
                string configPath = Path.Combine(programDataRoot, "updater.json");
                File.WriteAllText(configPath, new JavaScriptSerializer().Serialize(config), new UTF8Encoding(false));
                SecureFile(configPath);

                StopAndDeleteExistingService();
                string binPath = "\"" + updaterPath + "\" --service";
                RunSc("create SentixUpdater binPath= " + QuoteArgument(binPath) + " start= auto obj= LocalSystem DisplayName= " + QuoteArgument("Sentix Updater"));
                RunSc("description SentixUpdater " + QuoteArgument("Atualizador seguro, retomavel e com rollback do Sentix Agent"));
                RunSc("failure SentixUpdater reset= 86400 actions= restart/60000/restart/300000/restart/900000");
                RunSc("start SentixUpdater");
                Console.WriteLine("Sentix Updater instalado. A inscricao sera confirmada automaticamente no painel.");
                return 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine("Falha na instalacao: " + error.Message);
                return 1;
            }
        }

        private static bool IsAdministrator()
        {
            WindowsIdentity identity = WindowsIdentity.GetCurrent();
            WindowsPrincipal principal = new WindowsPrincipal(identity);
            return principal.IsInRole(WindowsBuiltInRole.Administrator);
        }

        private static Dictionary<string, string> ParseArguments(string[] args)
        {
            Dictionary<string, string> result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int index = 0; index < args.Length; index++)
            {
                if (!args[index].StartsWith("--")) continue;
                string key = args[index].Substring(2);
                string value = index + 1 < args.Length && !args[index + 1].StartsWith("--") ? args[++index] : "true";
                result[key] = value;
            }
            return result;
        }

        private static string GetOption(Dictionary<string, string> options, string key, string fallback)
        {
            string value;
            return options.TryGetValue(key, out value) && !string.IsNullOrWhiteSpace(value) ? value : fallback;
        }

        private static string BuildDeviceId()
        {
            string machineGuid = string.Empty;
            using (RegistryKey key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography"))
                if (key != null) machineGuid = Convert.ToString(key.GetValue("MachineGuid"));
            using (SHA256 sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(machineGuid + "|" + Environment.MachineName.ToUpperInvariant()));
                return "win-" + BitConverter.ToString(hash).Replace("-", string.Empty).ToLowerInvariant().Substring(0, 32);
            }
        }

        private static void ExtractUpdater(string destination)
        {
            string source = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "SentixUpdater.exe");
            if (!File.Exists(source)) throw new FileNotFoundException("Mantenha SentixUpdater.exe ao lado do instalador.", source);
            File.Copy(source, destination, true);
        }

        private static void SecureDirectory(string path)
        {
            DirectorySecurity security = new DirectorySecurity();
            security.SetAccessRuleProtection(true, false);
            security.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
            security.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null), FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
            Directory.SetAccessControl(path, security);
        }

        private static void SecureFile(string path)
        {
            FileSecurity security = new FileSecurity();
            security.SetAccessRuleProtection(true, false);
            security.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), FileSystemRights.FullControl, AccessControlType.Allow));
            security.AddAccessRule(new FileSystemAccessRule(new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null), FileSystemRights.FullControl, AccessControlType.Allow));
            File.SetAccessControl(path, security);
        }

        private static void StopAndDeleteExistingService()
        {
            RunScAllowFailure("stop SentixUpdater");
            RunScAllowFailure("delete SentixUpdater");
        }

        private static void RunSc(string arguments)
        {
            int exitCode = Run("sc.exe", arguments);
            if (exitCode != 0) throw new InvalidOperationException("sc.exe retornou " + exitCode + " para " + arguments);
        }

        private static void RunScAllowFailure(string arguments)
        {
            try { Run("sc.exe", arguments); } catch { }
        }

        private static int Run(string fileName, string arguments)
        {
            ProcessStartInfo start = new ProcessStartInfo(fileName, arguments);
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            using (Process process = Process.Start(start))
            {
                if (process == null) return -1;
                if (!process.WaitForExit(30000)) { process.Kill(); return -2; }
                return process.ExitCode;
            }
        }

        private static string QuoteArgument(string value)
        {
            return "\"" + (value ?? string.Empty).Replace("\"", "\\\"") + "\"";
        }
    }
}
