import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const ACCESS_URL = Deno.env.get("BITDEFENDER_ACCESS_URL") || "https://cloud.gravityzone.bitdefender.com/api";
const API_KEY = Deno.env.get("BITDEFENDER_API_KEY");

function makeAuthHeader() {
  // Bitdefender uses HTTP Basic Auth: API key as username, empty password
  const credentials = btoa(API_KEY + ":");
  return { "Authorization": `Basic ${credentials}` };
}

// Maps module keys from getManagedEndpointDetails to setPolicyModulesState settings paths
const MODULE_SETTINGS_PATHS: Record<string, string> = {
  antimalware: "antimalware.onAccess.onAccessScanning",
  firewall: "firewall.general.firewall",
  advancedThreatControl: "antimalware.onExecute.advancedThreatControl",
  advancedAntiExploit: "antimalware.advancedAntiExploit",
  antiTampering: "antimalware.antiTampering",
  hyperDetect: "antimalware.hyperDetect",
  networkAttackDefense: "networkProtection.networkAttacks.networkAttackDefense",
  antiphishing: "networkProtection.webProtection.antiphishing",
  trafficScan: "networkProtection.webProtection.webTrafficScan",
  contentControl: "networkProtection.contentControl.webAccessControl",
};

async function rpcCall(apiName: string, method: string, params: object = {}, version = "v1.0", urlSuffix = "") {
  const url = `${ACCESS_URL}/${version}/jsonrpc/${apiName}${urlSuffix}`;
  const body = JSON.stringify({
    id: crypto.randomUUID(),
    jsonrpc: "2.0",
    method,
    params
  });

  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...makeAuthHeader()
      },
      body
    });

    // Rate limit (429): wait and retry with progressive backoff
    if (response.status === 429 && attempt < 4) {
      const retryAfter = Number(response.headers.get("Retry-After")) || attempt * 2;
      await new Promise(r => setTimeout(r, retryAfter * 1000));
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Bitdefender API ${response.status}: ${text}`);
    }

    const data = await response.json();
    if (data.error) {
      throw new Error(`Bitdefender RPC error: ${data.error.message || JSON.stringify(data.error)}`);
    }
    return data.result;
  }

  throw new Error("Bitdefender API 429: limite de requisições excedido após várias tentativas");
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ success: false, error: "Unauthorized" });

    if (!API_KEY) return Response.json({ success: false, error: "BITDEFENDER_API_KEY not configured" });

    const body = await req.json();
    const { action, params } = body;

    const READ_ACTIONS = new Set(["listEndpoints","getEndpointDetails","listIncidents","listQuarantine","listScanTasks","getTaskStatus","getEndpointModules","getPoliciesList","getCompanies","getInstallationLinks","getLicenseInfo","getEndpointIsolationStatus","listBlocklist","getActiveTasks"]);
    const WRITE_ACTIONS = new Set(["triggerScan","isolateEndpoint","restoreEndpoint","setModuleState","assignPolicy","addToBlocklist","removeFromBlocklist","restoreQuarantine","removeQuarantine","emptyQuarantine","syncEndpoints","changeIncidentStatus","removeEndpoint"]);
    const canSecurity = (level: "read" | "write") => {
      if (user.role === "admin") return true;
      const defaults = (user.role === "gestor" || user.role === "tecnico") ? { read: true, write: false } : { read: false, write: false };
      const key = level === "read" ? "security.read" : "security.write";
      const override = user.permissions && user.permissions[key];
      return typeof override === "boolean" ? override : defaults[level];
    };
    if (READ_ACTIONS.has(action) && !canSecurity("read")) return Response.json({ success: false, error: "Permissão de leitura de segurança necessária" });
    if (WRITE_ACTIONS.has(action) && !canSecurity("write")) return Response.json({ success: false, error: "Permissão de escrita de segurança necessária" });

    let result;

    switch (action) {
      case "listEndpoints": {
        // Network API: getEndpointsList — returns all managed endpoints
        const endpoints = await rpcCall("network", "getEndpointsList", {
          perPage: params?.perPage || 100,
          page: params?.page || 1,
          ...params
        });
        result = endpoints;
        break;
      }

      case "getEndpointDetails": {
        // Network API: getManagedEndpointDetails — full info for a single endpoint
        // includeScanLogs: true returns lastSuccessfulScan with name + date
        if (!params?.endpointId) throw new Error("endpointId required");
        result = await rpcCall("network", "getManagedEndpointDetails", {
          endpointId: params.endpointId,
          options: { includeScanLogs: true }
        });
        break;
      }

      case "listIncidents": {
        // Incidents API v1.2: getIncidentsList — flat params (page, perPage, filters)
        // perPage must be 10-10000
        const perPage = Math.max(10, params?.perPage || 30);
        const incidents = await rpcCall("incidents", "getIncidentsList", {
          page: params?.page || 1,
          perPage,
          filters: params?.filters || {}
        }, "v1.2");
        result = incidents;
        break;
      }

      case "listQuarantine": {
        // Quarantine API: getQuarantineItemsList — filter by endpointId when provided
        const quarantineParams: any = {
          perPage: params?.perPage || 100,
          page: params?.page || 1
        };
        if (params?.endpointId) {
          quarantineParams.endpointId = params.endpointId;
        }
        // Quarantine API requires a service suffix: /computers or /exchange
        const items = await rpcCall("quarantine", "getQuarantineItemsList", quarantineParams, "v1.0", "/computers");
        result = items;
        break;
      }

      case "restoreQuarantine": {
        // Quarantine API: createRestoreQuarantineItemTask — restore quarantined items
        if (!params?.itemIds || !Array.isArray(params.itemIds)) {
          throw new Error("itemIds array required");
        }
        result = await rpcCall("quarantine", "createRestoreQuarantineItemTask", {
          quarantineItemsIds: params.itemIds
        }, "v1.0", "/computers");
        break;
      }

      case "removeQuarantine": {
        // Quarantine API: createRemoveQuarantineItemTask — permanently remove quarantined items
        if (!params?.itemIds || !Array.isArray(params.itemIds)) {
          throw new Error("itemIds array required");
        }
        result = await rpcCall("quarantine", "createRemoveQuarantineItemTask", {
          quarantineItemsIds: params.itemIds
        }, "v1.0", "/computers");
        break;
      }

      case "triggerScan": {
        // Network API: createScanTask — start a scan on endpoints
        if (!params?.endpointIds || !Array.isArray(params.endpointIds)) {
          throw new Error("endpointIds array required");
        }
        // Scan types: 1 = quick, 2 = full, 3 = memory, 4 = custom
        result = await rpcCall("network", "createScanTask", {
          targetIds: params.endpointIds,
          type: params?.scanType ?? 1,
          name: params?.name || "Sentix AI Scan"
        });
        // Mark target assets as scanning
        const scanStartedAt = new Date().toISOString();
        await Promise.all(
          params.endpointIds.map((epId: string) =>
            base44.asServiceRole.entities.Asset.updateMany(
              { av_endpoint_id: epId },
              { $set: { av_scan_in_progress: true, av_scan_started_at: scanStartedAt } }
            )
          )
        );
        break;
      }

      case "syncEndpoints": {
        // Sync Bitdefender endpoints with Sentix assets
        // 1. Get all endpoints (paginated, max 100 per page)
        const allEndpoints = [];
        let page = 1;
        const perPage = 100;
        while (true) {
          const pageData = await rpcCall("network", "getEndpointsList", { perPage, page });
          const items = pageData?.items || [];
          allEndpoints.push(...items);
          const pagesCount = pageData?.pagesCount || 1;
          if (page >= pagesCount || items.length === 0) break;
          page++;
        }

        // 2. Sync each endpoint with detailed protection status
        //    (lastSuccessfulScan comes from getManagedEndpointDetails — no need for scan task loop)
        //    Auto-create Asset for endpoints with no matching hostname
        const allClients = await base44.asServiceRole.entities.Client.list("-created_date", 500);
        const clientByName = {};
        allClients.forEach(c => {
          if (c.name) clientByName[c.name.toLowerCase()] = c;
          if (c.company) clientByName[c.company.toLowerCase()] = c;
        });

        let updated = 0;
        let created = 0;
        for (const ep of allEndpoints) {
          if (!ep.name) continue;

          const assets = await base44.asServiceRole.entities.Asset.filter({ hostname: ep.name });
          let asset = assets[0];

          // Auto-create Asset if this Bitdefender endpoint has no matching Sentix asset
          if (!asset) {
            const companyName = ep.company?.name || "";
            const matchedClient = clientByName[companyName.toLowerCase()] || allClients[0];
            if (!matchedClient) {
              // No clients at all — skip
              continue;
            }
            asset = await base44.asServiceRole.entities.Asset.create({
              hostname: ep.name,
              client_id: matchedClient.id,
              status: "offline",
              operating_system: ep.operatingSystemVersion || "",
              ip_local: ep.ip || "",
              registered_by_agent: false,
              av_endpoint_id: ep.id,
              notes: "Criado automaticamente pela sincronização do Bitdefender."
            });
            created++;
          }

          // Fetch detailed endpoint info for real risk indicators (includeScanLogs for lastSuccessfulScan)
          let details: any = null;
          try {
            details = await rpcCall("network", "getManagedEndpointDetails", {
              endpointId: ep.id,
              options: { includeScanLogs: true }
            });
          } catch (e) { /* fall back to basic info */ }

          const isManaged = ep.managedWithBest === true;
          let protectionStatus = "unprotected";
          let threatsCount = 0;
          let licenseStatus = isManaged ? "active" : "inactive";
          let endpointLastScan: string | null = null;

          if (details) {
            const infected = details.malwareStatus?.infected === true;
            const malwareState = details.malwareStatus?.status || ""; // "clean", "infected", "suspicious"
            const detectionOn = details.malwareStatus?.detection === true;
            const sigOutdated = details.agent?.signatureOutdated === true;
            const prodOutdated = details.agent?.productOutdated === true;
            const riskScore = details.riskScore || 0;

            if (infected || malwareState === "infected") threatsCount = 1;

            if (!isManaged) {
              protectionStatus = "unprotected";
            } else if (infected || malwareState === "infected" || riskScore >= 50) {
              protectionStatus = "at_risk";
            } else if (sigOutdated || prodOutdated || !detectionOn || malwareState === "suspicious" || riskScore > 0) {
              protectionStatus = "at_risk";
            } else {
              protectionStatus = "protected";
            }

            if (details.agent?.licensed !== undefined) {
              licenseStatus = details.agent.licensed === 1 ? "active" : "inactive";
            }

            const epScanDate = details.lastSuccessfulScan?.date;
            if (epScanDate) {
              endpointLastScan = epScanDate;
            }
          } else {
            if (isManaged) {
              protectionStatus = "at_risk";
            }
          }

          // Clear scan-in-progress flag if:
          // 1. A new scan result arrived after the scan started, OR
          // 2. The scan started more than 1 hour ago (stuck state — scans don't take that long)
          const scanStartedAt = asset.av_scan_started_at ? new Date(asset.av_scan_started_at) : null;
          const lastScanDate = endpointLastScan ? new Date(endpointLastScan) : null;
          const scanCompleted = scanStartedAt && lastScanDate && lastScanDate > scanStartedAt;
          const scanStale = scanStartedAt && (Date.now() - scanStartedAt.getTime()) > 60 * 60 * 1000;
          const shouldClearScan = scanCompleted || scanStale;

          await base44.asServiceRole.entities.Asset.update(asset.id, {
            av_endpoint_id: ep.id,
            av_protection_status: protectionStatus,
            av_threats_count: threatsCount,
            av_license_status: licenseStatus,
            av_last_scan: endpointLastScan,
            av_last_sync: new Date().toISOString(),
            av_is_isolated: details?.isIsolated === true,
            ...(shouldClearScan ? { av_scan_in_progress: false, av_scan_started_at: null } : {})
          });
          updated++;
        }

        result = { total: allEndpoints.length, updated, created, message: `Sincronizados ${updated} de ${allEndpoints.length} endpoints${created > 0 ? ` (${created} novos criados)` : ""}` };
        break;
      }

      case "listScanTasks": {
        // Network API: getScanTasksList — params: name, status (1=Pending,2=In progress,3=Finished), page, perPage
        const scanParams: any = {
          perPage: params?.perPage || 100,
          page: params?.page || 1
        };
        if (params?.status !== undefined) scanParams.status = params.status;
        if (params?.name) scanParams.name = params.name;
        result = await rpcCall("network", "getScanTasksList", scanParams);
        break;
      }

      case "getTaskStatus": {
        // Network API: getTaskStatus — get status/details of a specific task
        if (!params?.taskId) throw new Error("taskId required");
        result = await rpcCall("network", "getTaskStatus", {
          taskId: params.taskId
        });
        break;
      }

      case "getEndpointModules": {
        // Network API: getManagedEndpointDetails with includeScanLogs — returns modules + policy + lastSuccessfulScan
        if (!params?.endpointId) throw new Error("endpointId required");
        const epDetails = await rpcCall("network", "getManagedEndpointDetails", {
          endpointId: params.endpointId,
          options: { includeScanLogs: true }
        });
        // Return only the relevant fields
        result = {
          modules: epDetails.modules || {},
          policy: epDetails.policy || {},
          lastSuccessfulScan: epDetails.lastSuccessfulScan || null,
          riskScore: epDetails.riskScore || null,
          managedWithBest: epDetails.managedWithBest,
          malwareStatus: epDetails.malwareStatus || {}
        };
        break;
      }

      case "setModuleState": {
        // Policies API: setPolicyModulesState — enable/disable a module on a policy
        if (!params?.policyId) throw new Error("policyId required");
        if (!params?.moduleKey) throw new Error("moduleKey required");
        if (params?.enabled === undefined) throw new Error("enabled (boolean) required");

        const settingsPath = MODULE_SETTINGS_PATHS[params.moduleKey];
        if (!settingsPath) {
          throw new Error(`Module "${params.moduleKey}" is not supported for toggling via API`);
        }

        const settings: any = {};
        settings[settingsPath] = params.enabled ? "enabled" : "disabled";

        result = await rpcCall("policies", "setPolicyModulesState", {
          policyId: params.policyId,
          settings
        });
        break;
      }

      case "getPoliciesList": {
        // Policies API: getPoliciesList — list available security policies
        const policiesParams: any = { perPage: params?.perPage || 100 };
        if (params?.page) policiesParams.page = params.page;
        result = await rpcCall("policies", "getPoliciesList", policiesParams);
        break;
      }

      case "assignPolicy": {
        // Network API: assignPolicy — assign a policy to one or more endpoints
        if (!params?.targetIds || !Array.isArray(params.targetIds)) {
          throw new Error("targetIds array required");
        }
        if (!params?.policyId) throw new Error("policyId required");
        result = await rpcCall("network", "assignPolicy", {
          targetIds: params.targetIds,
          policyId: params.policyId,
          inheritFromAbove: false
        });
        break;
      }

      case "getCompanies": {
        // Network API v1.0: getCompaniesList — list managed companies (parentId + filters, no pagination)
        const companiesParams = { filters: params?.filters || {} };
        if (params?.parentId) companiesParams.parentId = params.parentId;
        result = await rpcCall("network", "getCompaniesList", companiesParams);
        break;
      }

      case "getInstallationLinks": {
        // Packages API v1.0: getInstallationLinks — returns install links + full kits
        const linksParams = {};
        if (params?.companyId) linksParams.companyId = params.companyId;
        if (params?.packageName) linksParams.packageName = params.packageName;
        if (params?.ringId !== undefined) linksParams.ringId = params.ringId;
        result = await rpcCall("packages", "getInstallationLinks", linksParams);
        break;
      }

      case "getLicenseInfo": {
        // Licensing API: getLicenseInfo — usedSlots may not reflect actual managed endpoints
        const licenseInfo = await rpcCall("licensing", "getLicenseInfo", {});
        // Count actual managed endpoints to get real used licenses
        let managedCount = 0;
        try {
          const epList = await rpcCall("network", "getEndpointsList", { perPage: 100, page: 1 });
          managedCount = (epList?.items || []).filter((ep: any) => ep.managedWithBest === true).length;
        } catch { /* fall back to licensing API count */ }
        result = {
          ...licenseInfo,
          usedSlots: managedCount || licenseInfo.usedSlots || 0
        };
        break;
      }

      case "isolateEndpoint": {
        // Incidents API v1.1: createIsolateEndpointTask — isolate a compromised endpoint from the network
        if (!params?.endpointId) throw new Error("endpointId required");
        result = await rpcCall("incidents", "createIsolateEndpointTask", {
          endpointId: params.endpointId
        }, "v1.1");
        break;
      }

      case "restoreEndpoint": {
        // Incidents API v1.1: createRestoreEndpointFromIsolationTask — restore an isolated endpoint
        if (!params?.endpointId) throw new Error("endpointId required");
        result = await rpcCall("incidents", "createRestoreEndpointFromIsolationTask", {
          endpointId: params.endpointId
        }, "v1.1");
        break;
      }

      case "getActiveTasks": {
        // Network API: getScanTasksList — fetch tasks in progress (status=2) and pending (status=1)
        // status: 1=Pending, 2=In progress, 3=Finished, 4=Failed/Canceled
        // NOTE: getScanTasksList does NOT return targetIds; scan status per endpoint is tracked
        //       via the av_scan_in_progress field on the Asset entity (set in triggerScan, cleared in syncEndpoints)
        const [inProgress, pending] = await Promise.all([
          rpcCall("network", "getScanTasksList", { perPage: 100, page: 1, status: 2 }),
          rpcCall("network", "getScanTasksList", { perPage: 100, page: 1, status: 1 })
        ]);
        const allTasks = [...(inProgress?.items || []), ...(pending?.items || [])];
        // If no active tasks remain, clear all scanning flags on assets
        if (allTasks.length === 0) {
          await base44.asServiceRole.entities.Asset.updateMany(
            { av_scan_in_progress: true },
            { $set: { av_scan_in_progress: false, av_scan_started_at: null } }
          );
        }
        result = { totalActive: allTasks.length };
        break;
      }

      case "emptyQuarantine": {
        // Quarantine API: createEmptyQuarantineTask — permanently remove ALL quarantined items for an endpoint
        if (!params?.endpointId) throw new Error("endpointId required");
        result = await rpcCall("quarantine", "createEmptyQuarantineTask", {
          endpointId: params.endpointId
        }, "v1.0", "/computers");
        break;
      }

      case "listBlocklist": {
        // Incidents API: getBlocklistItems — list all blocked hashes/files
        // perPage upper limit is 100; exceeding it returns "Invalid params"
        const blocklistParams: any = {
          perPage: Math.min(params?.perPage || 100, 100),
          page: params?.page || 1
        };
        result = await rpcCall("incidents", "getBlocklistItems", blocklistParams, "v1.0");
        break;
      }

      case "addToBlocklist": {
        // Incidents API: addToBlocklist — block specific file hashes
        if (!params?.hashes || !Array.isArray(params.hashes) || params.hashes.length === 0) {
          throw new Error("hashes array required (SHA-256)");
        }
        result = await rpcCall("incidents", "addToBlocklist", {
          hashes: params.hashes
        }, "v1.0");
        break;
      }

      case "removeFromBlocklist": {
        // Incidents API: removeFromBlocklist — remove items from blocklist by hash
        if (!params?.hashes || !Array.isArray(params.hashes) || params.hashes.length === 0) {
          throw new Error("hashes array required (SHA-256)");
        }
        result = await rpcCall("incidents", "removeFromBlocklist", {
          hashes: params.hashes
        }, "v1.0");
        break;
      }

      case "getEndpointIsolationStatus": {
        // Network API: getManagedEndpointDetails — check isolation status
        if (!params?.endpointId) throw new Error("endpointId required");
        const details = await rpcCall("network", "getManagedEndpointDetails", {
          endpointId: params.endpointId
        });
        result = {
          isIsolated: details.isIsolated === true,
          isolationType: details.isolationType || null,
          managedWithBest: details.managedWithBest
        };
        break;
      }

      case "changeIncidentStatus": {
        // Incidents API: changeIncidentStatus — 1=Open, 2=Investigating, 3=Closed (confirmed), 4=Closed (false positive)
        if (!params?.incidentId) throw new Error("incidentId required");
        const newStatus = Number(params?.status);
        if (![1, 2, 3, 4].includes(newStatus)) throw new Error("status must be 1-4");
        result = await rpcCall("incidents", "changeIncidentStatus", {
          type: "incidents",
          incidentId: params.incidentId,
          status: newStatus
        }, "v1.0");
        break;
      }

      case "removeEndpoint": {
        // Network API: deleteEndpoint — remove the endpoint from GravityZone and unlink it from the Security panel
        if (!params?.endpointId) throw new Error("endpointId required");
        let removedFromGravityZone = true;
        let warning: string | null = null;
        try {
          await rpcCall("network", "deleteEndpoint", { endpointId: params.endpointId });
        } catch (e) {
          // Endpoint may no longer exist in GravityZone — still unlink it from the panel
          removedFromGravityZone = false;
          warning = e.message;
        }
        await base44.asServiceRole.entities.Asset.updateMany(
          { av_endpoint_id: params.endpointId },
          { $set: { av_endpoint_id: null, av_protection_status: null, av_license_status: null, av_last_scan: null, av_last_sync: null, av_is_isolated: false, av_scan_in_progress: false, av_scan_started_at: null, av_threats_count: 0 } }
        );
        result = { removedFromGravityZone, warning };
        break;
      }

      default:
        return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }

    return Response.json({ success: true, data: result });
  } catch (error) {
    // Consistent HTTP 200 success/fail payload — frontend reads error from body
    return Response.json({ success: false, error: error.message });
  }
});