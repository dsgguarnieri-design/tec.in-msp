import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const ACCESS_URL = Deno.env.get("BITDEFENDER_ACCESS_URL") || "https://cloud.gravityzone.bitdefender.com/api";
const API_KEY = Deno.env.get("BITDEFENDER_API_KEY");

function makeAuthHeader() {
  // Bitdefender uses HTTP Basic Auth: API key as username, empty password
  const credentials = btoa(API_KEY + ":");
  return { "Authorization": `Basic ${credentials}` };
}

async function rpcCall(apiName: string, method: string, params: object = {}, version = "v1.0", urlSuffix = "") {
  const url = `${ACCESS_URL}/${version}/jsonrpc/${apiName}${urlSuffix}`;
  const body = JSON.stringify({
    id: crypto.randomUUID(),
    jsonrpc: "2.0",
    method,
    params
  });

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...makeAuthHeader()
    },
    body
  });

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

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Admin only" }, { status: 403 });

    if (!API_KEY) return Response.json({ error: "BITDEFENDER_API_KEY not configured" }, { status: 500 });

    const body = await req.json();
    const { action, params } = body;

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
        if (!params?.endpointId) throw new Error("endpointId required");
        result = await rpcCall("network", "getManagedEndpointDetails", {
          endpointId: params.endpointId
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
          name: params?.name || "Sentix IA Scan"
        });
        break;
      }

      case "syncEndpoints": {
        // Sync Bitdefender endpoints with Sentix assets
        // getEndpointsList max perPage is 100 — paginate through all pages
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

        let updated = 0;

        for (const ep of allEndpoints) {
          if (!ep.name) continue;

          // Find matching asset by hostname
          const assets = await base44.asServiceRole.entities.Asset.filter({
            hostname: ep.name
          });

          if (assets.length === 0) continue;

          const asset = assets[0];
          // getEndpointsList returns limited data — use managedWithBest as license indicator
          const isManaged = ep.managedWithBest === true;
          let protectionStatus = "unprotected";
          if (isManaged) protectionStatus = "protected";

          await base44.asServiceRole.entities.Asset.update(asset.id, {
            av_endpoint_id: ep.id,
            av_protection_status: protectionStatus,
            av_license_status: isManaged ? "active" : "inactive",
            av_last_sync: new Date().toISOString()
          });
          updated++;
        }

        result = { total: allEndpoints.length, updated, message: `Synced ${updated} of ${allEndpoints.length} endpoints` };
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
        // Licensing API: getLicenseInfo
        result = await rpcCall("licensing", "getLicenseInfo", {});
        break;
      }

      default:
        return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }

    return Response.json({ success: true, data: result });
  } catch (error) {
    return Response.json({ success: false, error: error.message }, { status: 500 });
  }
});