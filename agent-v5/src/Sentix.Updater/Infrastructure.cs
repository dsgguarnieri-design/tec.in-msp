using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Sentix.Updater
{
    public static class Paths
    {
        public static readonly string ProgramDataRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Sentix");
        public static readonly string InstallRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Sentix Agent");
        public static readonly string VersionRoot = Path.Combine(InstallRoot, "versions");
        public static readonly string CacheRoot = Path.Combine(ProgramDataRoot, "cache");
        public static readonly string ConfigFile = Path.Combine(ProgramDataRoot, "updater.json");
        public static readonly string StateFile = Path.Combine(ProgramDataRoot, "update-state.json");
        public static readonly string HealthFile = Path.Combine(ProgramDataRoot, "agent-health.json");
        public static readonly string LogFile = Path.Combine(ProgramDataRoot, "logs", "updater.log");

        public static void EnsureAll()
        {
            Directory.CreateDirectory(ProgramDataRoot);
            Directory.CreateDirectory(InstallRoot);
            Directory.CreateDirectory(VersionRoot);
            Directory.CreateDirectory(CacheRoot);
            Directory.CreateDirectory(Path.GetDirectoryName(LogFile));
        }
    }

    public static class Log
    {
        private static readonly object Gate = new object();

        public static void Info(string message) { Write("INFO", message); }
        public static void Warn(string message) { Write("WARN", message); }
        public static void Error(string message) { Write("ERROR", message); }

        private static void Write(string level, string message)
        {
            try
            {
                lock (Gate)
                {
                    Paths.EnsureAll();
                    RotateIfNeeded();
                    File.AppendAllText(Paths.LogFile,
                        "[" + DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm:ss") + "Z] " + level + " " + message + Environment.NewLine,
                        new UTF8Encoding(false));
                }
            }
            catch { }
        }

        private static void RotateIfNeeded()
        {
            if (!File.Exists(Paths.LogFile)) return;
            if (new FileInfo(Paths.LogFile).Length < 10L * 1024L * 1024L) return;
            string previous = Paths.LogFile + ".1";
            if (File.Exists(previous)) File.Delete(previous);
            File.Move(Paths.LogFile, previous);
        }
    }

    public static class JsonFile
    {
        private static readonly JavaScriptSerializer Serializer = new JavaScriptSerializer();

        public static T Read<T>(string path) where T : new()
        {
            if (!File.Exists(path)) return new T();
            string json = File.ReadAllText(path, Encoding.UTF8);
            T result = Serializer.Deserialize<T>(json);
            return result == null ? new T() : result;
        }

        public static void WriteAtomic<T>(string path, T value)
        {
            string directory = Path.GetDirectoryName(path);
            if (!Directory.Exists(directory)) Directory.CreateDirectory(directory);
            string temporary = path + ".tmp";
            File.WriteAllText(temporary, Serializer.Serialize(value), new UTF8Encoding(false));
            if (File.Exists(path))
            {
                string backup = path + ".bak";
                File.Replace(temporary, path, backup, true);
                if (File.Exists(backup)) File.Delete(backup);
            }
            else
            {
                File.Move(temporary, path);
            }
        }
    }

    public sealed class SingleInstance : IDisposable
    {
        private readonly Mutex mutex;
        public bool Acquired { get; private set; }

        public SingleInstance(string name)
        {
            bool created;
            mutex = new Mutex(true, "Global\\" + name, out created);
            Acquired = created;
        }

        public void Dispose()
        {
            if (Acquired)
            {
                try { mutex.ReleaseMutex(); } catch { }
            }
            mutex.Dispose();
        }
    }

    public static class ProcessRunner
    {
        public static int Run(string fileName, string arguments, int timeoutMilliseconds)
        {
            ProcessStartInfo start = new ProcessStartInfo();
            start.FileName = fileName;
            start.Arguments = arguments;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.RedirectStandardOutput = true;
            start.RedirectStandardError = true;
            using (Process process = Process.Start(start))
            {
                if (process == null) throw new InvalidOperationException("Nao foi possivel iniciar " + fileName);
                if (!process.WaitForExit(timeoutMilliseconds))
                {
                    try { process.Kill(); } catch { }
                    throw new TimeoutException(fileName + " excedeu o tempo limite");
                }
                string output = process.StandardOutput.ReadToEnd();
                string error = process.StandardError.ReadToEnd();
                if (!string.IsNullOrWhiteSpace(output)) Log.Info(fileName + ": " + output.Trim());
                if (!string.IsNullOrWhiteSpace(error)) Log.Warn(fileName + ": " + error.Trim());
                return process.ExitCode;
            }
        }
    }

    public static class RetryPolicy
    {
        private static readonly int[] DelaysMinutes = { 5, 15, 60, 240, 720 };

        public static DateTime NextRetry(int consecutiveFailures)
        {
            int index = Math.Max(0, Math.Min(DelaysMinutes.Length - 1, consecutiveFailures - 1));
            int jitterSeconds;
            using (RandomNumberGenerator random = RandomNumberGenerator.Create())
            {
                byte[] bytes = new byte[2];
                random.GetBytes(bytes);
                jitterSeconds = BitConverter.ToUInt16(bytes, 0) % 61;
            }
            return DateTime.UtcNow.AddMinutes(DelaysMinutes[index]).AddSeconds(jitterSeconds);
        }
    }

    public static class Versioning
    {
        public static int Compare(string leftValue, string rightValue)
        {
            string[] left = Normalize(leftValue).Split('.');
            string[] right = Normalize(rightValue).Split('.');
            int length = Math.Max(left.Length, right.Length);
            for (int index = 0; index < length; index++)
            {
                int l = index < left.Length ? ParsePart(left[index]) : 0;
                int r = index < right.Length ? ParsePart(right[index]) : 0;
                if (l > r) return 1;
                if (l < r) return -1;
            }
            return 0;
        }

        public static string Normalize(string value)
        {
            string normalized = (value ?? string.Empty).Trim();
            return normalized.StartsWith("v", StringComparison.OrdinalIgnoreCase) ? normalized.Substring(1) : normalized;
        }

        private static int ParsePart(string part)
        {
            int separator = part.IndexOfAny(new[] { '-', '+' });
            if (separator >= 0) part = part.Substring(0, separator);
            int value;
            return int.TryParse(part, out value) ? value : 0;
        }
    }
}
