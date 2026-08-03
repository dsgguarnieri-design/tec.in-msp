using System;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Threading;
using System.Threading.Tasks;

namespace Sentix.Updater
{
    public static class ResumableDownloader
    {
        public static async Task DownloadAsync(string url, string destination, long expectedSize, Action<int> progress, CancellationToken cancellationToken)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(destination));
            long existing = File.Exists(destination) ? new FileInfo(destination).Length : 0;
            HttpWebRequest request = (HttpWebRequest)WebRequest.Create(url);
            request.Method = "GET";
            request.UserAgent = "Sentix-Updater/" + Program.Version;
            request.Timeout = 60000;
            request.ReadWriteTimeout = 60000;
            request.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            if (existing > 0) request.AddRange(existing);

            using (cancellationToken.Register(delegate { try { request.Abort(); } catch { } }))
            using (HttpWebResponse response = (HttpWebResponse)await request.GetResponseAsync().ConfigureAwait(false))
            {
                bool resumed = existing > 0 && response.StatusCode == HttpStatusCode.PartialContent;
                if (!resumed) existing = 0;
                FileMode mode = resumed ? FileMode.Append : FileMode.Create;
                long total = expectedSize > 0 ? expectedSize : existing + Math.Max(0, response.ContentLength);
                long received = existing;
                int lastProgress = -1;
                using (Stream input = response.GetResponseStream())
                using (FileStream output = new FileStream(destination, mode, FileAccess.Write, FileShare.None, 64 * 1024, true))
                {
                    byte[] buffer = new byte[64 * 1024];
                    while (true)
                    {
                        cancellationToken.ThrowIfCancellationRequested();
                        int count = await input.ReadAsync(buffer, 0, buffer.Length, cancellationToken).ConfigureAwait(false);
                        if (count <= 0) break;
                        await output.WriteAsync(buffer, 0, count, cancellationToken).ConfigureAwait(false);
                        received += count;
                        int currentProgress = total > 0 ? (int)Math.Min(100, (received * 100L) / total) : 0;
                        if (currentProgress != lastProgress && (currentProgress == 100 || currentProgress / 5 > lastProgress / 5))
                        {
                            lastProgress = currentProgress;
                            if (progress != null) progress(currentProgress);
                        }
                    }
                    await output.FlushAsync(cancellationToken).ConfigureAwait(false);
                }
                if (expectedSize > 0 && received != expectedSize)
                    throw new InvalidDataException("Tamanho do pacote divergente. Esperado=" + expectedSize + " recebido=" + received);
            }
        }
    }

    public static class PackageSecurity
    {
        public static string ComputeSha256(string path)
        {
            using (FileStream stream = File.OpenRead(path))
            using (SHA256 sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(stream);
                return BitConverter.ToString(hash).Replace("-", string.Empty).ToLowerInvariant();
            }
        }

        public static void ExtractSafe(string packagePath, string destination)
        {
            Directory.CreateDirectory(destination);
            string root = Path.GetFullPath(destination).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            using (ZipArchive archive = ZipFile.OpenRead(packagePath))
            {
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string target = Path.GetFullPath(Path.Combine(destination, entry.FullName));
                    if (!target.StartsWith(root, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Entrada ZIP fora do diretorio permitido: " + entry.FullName);
                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(target);
                        continue;
                    }
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    using (Stream input = entry.Open())
                    using (FileStream output = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None))
                        input.CopyTo(output);
                }
            }
        }

        public static void VerifyAuthenticode(string executablePath, string expectedThumbprint)
        {
            if (string.IsNullOrWhiteSpace(expectedThumbprint))
                throw new CryptographicException("Release sem thumbprint Authenticode configurado");
            int trustResult = WinTrust.VerifyEmbeddedSignature(executablePath);
            if (trustResult != 0)
                throw new CryptographicException("Assinatura Authenticode invalida. WinVerifyTrust=" + trustResult);

            X509Certificate certificate = X509Certificate.CreateFromSignedFile(executablePath);
            using (X509Certificate2 certificate2 = new X509Certificate2(certificate))
            {
                string actual = (certificate2.Thumbprint ?? string.Empty).Replace(" ", string.Empty).ToUpperInvariant();
                string expected = expectedThumbprint.Replace(" ", string.Empty).ToUpperInvariant();
                if (!string.Equals(actual, expected, StringComparison.OrdinalIgnoreCase))
                    throw new CryptographicException("Publicador inesperado. Thumbprint=" + actual);
            }
        }
    }

    internal static class WinTrust
    {
        private static readonly Guid ActionGenericVerifyV2 = new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE");

        [DllImport("wintrust.dll", ExactSpelling = true, SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern int WinVerifyTrust(IntPtr hwnd, [MarshalAs(UnmanagedType.LPStruct)] Guid actionId, WinTrustData data);

        public static int VerifyEmbeddedSignature(string fileName)
        {
            using (WinTrustFileInfo fileInfo = new WinTrustFileInfo(fileName))
            using (WinTrustData data = new WinTrustData(fileInfo))
                return WinVerifyTrust(IntPtr.Zero, ActionGenericVerifyV2, data);
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private sealed class WinTrustFileInfo : IDisposable
        {
            private uint cbStruct = (uint)Marshal.SizeOf(typeof(WinTrustFileInfo));
            private IntPtr pcwszFilePath;
            private IntPtr hFile = IntPtr.Zero;
            private IntPtr pgKnownSubject = IntPtr.Zero;

            public WinTrustFileInfo(string fileName)
            {
                pcwszFilePath = Marshal.StringToCoTaskMemUni(fileName);
            }

            public void Dispose()
            {
                if (pcwszFilePath != IntPtr.Zero) Marshal.FreeCoTaskMem(pcwszFilePath);
                pcwszFilePath = IntPtr.Zero;
            }
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private sealed class WinTrustData : IDisposable
        {
            private uint cbStruct = (uint)Marshal.SizeOf(typeof(WinTrustData));
            private IntPtr pPolicyCallbackData = IntPtr.Zero;
            private IntPtr pSIPClientData = IntPtr.Zero;
            private uint dwUIChoice = 2;
            private uint fdwRevocationChecks = 0;
            private uint dwUnionChoice = 1;
            private IntPtr pFile;
            private uint dwStateAction = 0;
            private IntPtr hWVTStateData = IntPtr.Zero;
            private IntPtr pwszURLReference = IntPtr.Zero;
            private uint dwProvFlags = 0x00000040;
            private uint dwUIContext = 0;

            public WinTrustData(WinTrustFileInfo fileInfo)
            {
                pFile = Marshal.AllocCoTaskMem(Marshal.SizeOf(typeof(WinTrustFileInfo)));
                Marshal.StructureToPtr(fileInfo, pFile, false);
            }

            public void Dispose()
            {
                if (pFile != IntPtr.Zero) Marshal.FreeCoTaskMem(pFile);
                pFile = IntPtr.Zero;
            }
        }
    }
}
