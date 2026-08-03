using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Sentix.Updater
{
    public sealed class ControlPlaneClient : IDisposable
    {
        private readonly UpdaterConfig config;
        private readonly HttpClient http;
        private readonly JavaScriptSerializer serializer;

        public ControlPlaneClient(UpdaterConfig config)
        {
            this.config = config;
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            HttpClientHandler handler = new HttpClientHandler();
            handler.AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate;
            http = new HttpClient(handler);
            http.Timeout = TimeSpan.FromSeconds(60);
            serializer = new JavaScriptSerializer();
        }

        public async Task EnrollAsync(CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(config.EnrollmentToken)) return;
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["action"] = "enroll";
            payload["enrollment_token"] = config.EnrollmentToken;
            payload["hostname"] = Environment.MachineName;
            payload["device_id"] = config.DeviceId;
            payload["updater_version"] = Program.Version;
            payload["agent_version"] = config.AgentVersion;
            EnrollmentResponse response = await PostAsync<EnrollmentResponse>(payload, false, cancellationToken).ConfigureAwait(false);
            if (response == null || !response.success || string.IsNullOrWhiteSpace(response.device_token))
                throw new InvalidOperationException(response == null ? "Resposta vazia no enrollment" : response.error ?? "Enrollment recusado");

            config.DeviceId = response.device_id;
            config.DeviceToken = response.device_token;
            config.ClientId = response.client_id;
            config.Channel = string.IsNullOrWhiteSpace(response.channel) ? config.Channel : response.channel;
            config.PollIntervalSeconds = response.poll_interval_seconds > 0 ? response.poll_interval_seconds : 900;
            config.EnrollmentToken = string.Empty;
            JsonFile.WriteAtomic(Paths.ConfigFile, config);
            Log.Info("Dispositivo inscrito com credencial individual.");
        }

        public Task<CheckResponse> CheckAsync(CancellationToken cancellationToken)
        {
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["action"] = "check";
            payload["agent_version"] = config.AgentVersion;
            payload["updater_version"] = Program.Version;
            return PostAsync<CheckResponse>(payload, true, cancellationToken);
        }

        public Task<ReportResponse> ReportAsync(string status, ReleaseInfo release, int progress, string errorCode, string errorMessage, DateTime? nextRetryUtc, Dictionary<string, object> details, CancellationToken cancellationToken)
        {
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["action"] = "report";
            payload["event_id"] = Guid.NewGuid().ToString("N");
            payload["status"] = status;
            payload["from_version"] = config.AgentVersion;
            payload["current_version"] = config.AgentVersion;
            payload["target_version"] = release == null ? string.Empty : release.version;
            payload["updater_version"] = Program.Version;
            payload["progress"] = progress;
            payload["error_code"] = errorCode ?? string.Empty;
            payload["error_message"] = errorMessage ?? string.Empty;
            if (nextRetryUtc.HasValue) payload["next_retry_at"] = nextRetryUtc.Value.ToString("o");
            if (details != null) payload["details"] = details;
            return PostAsync<ReportResponse>(payload, true, cancellationToken);
        }

        private async Task<T> PostAsync<T>(Dictionary<string, object> payload, bool authenticate, CancellationToken cancellationToken) where T : class
        {
            string json = serializer.Serialize(payload);
            using (HttpRequestMessage request = new HttpRequestMessage(HttpMethod.Post, config.ApiUrl))
            {
                request.Content = new StringContent(json, Encoding.UTF8, "application/json");
                request.Headers.Add("User-Agent", "Sentix-Updater/" + Program.Version);
                if (authenticate)
                {
                    request.Headers.Add("x-sentix-device-id", config.DeviceId);
                    request.Headers.Add("x-sentix-device-token", config.DeviceToken);
                }
                using (HttpResponseMessage response = await http.SendAsync(request, cancellationToken).ConfigureAwait(false))
                {
                    string responseBody = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
                    if (!response.IsSuccessStatusCode)
                        throw new InvalidOperationException("Control plane HTTP " + (int)response.StatusCode + ": " + responseBody);
                    return serializer.Deserialize<T>(responseBody);
                }
            }
        }

        public void Dispose()
        {
            http.Dispose();
        }
    }
}
