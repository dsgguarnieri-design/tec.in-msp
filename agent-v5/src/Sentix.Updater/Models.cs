using System;

namespace Sentix.Updater
{
    public sealed class UpdaterConfig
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

        public UpdaterConfig()
        {
            Channel = "stable";
            AgentVersion = "0.0.0";
            UpdaterVersion = Program.Version;
            PollIntervalSeconds = 900;
        }
    }

    public sealed class EnrollmentResponse
    {
        public bool success { get; set; }
        public string error { get; set; }
        public string device_id { get; set; }
        public string device_token { get; set; }
        public string asset_id { get; set; }
        public string client_id { get; set; }
        public string channel { get; set; }
        public int poll_interval_seconds { get; set; }
    }

    public sealed class CheckResponse
    {
        public bool success { get; set; }
        public string error { get; set; }
        public bool update_available { get; set; }
        public string reason { get; set; }
        public string next_retry_at { get; set; }
        public int poll_interval_seconds { get; set; }
        public ReleaseInfo release { get; set; }
    }

    public sealed class ReleaseInfo
    {
        public string version { get; set; }
        public string channel { get; set; }
        public string artifact_url { get; set; }
        public string sha256 { get; set; }
        public long file_size { get; set; }
        public string entry_point { get; set; }
        public string service_name { get; set; }
        public int health_timeout_seconds { get; set; }
        public string publisher { get; set; }
        public string publisher_thumbprint { get; set; }
        public string min_updater_version { get; set; }
        public bool mandatory { get; set; }
        public string release_notes { get; set; }
    }

    public sealed class ReportResponse
    {
        public bool success { get; set; }
        public bool duplicate { get; set; }
        public string error { get; set; }
    }

    public sealed class UpdateState
    {
        public int ConsecutiveFailures { get; set; }
        public DateTime NextRetryUtc { get; set; }
        public string CurrentVersion { get; set; }
        public string CurrentEntryPoint { get; set; }
        public string PreviousVersion { get; set; }
        public string PreviousEntryPoint { get; set; }
        public string LastErrorCode { get; set; }
        public string LastErrorMessage { get; set; }
    }

    public sealed class HealthMarker
    {
        public string version { get; set; }
        public string status { get; set; }
        public string updated_at { get; set; }
    }
}
