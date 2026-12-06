import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;

/**
 * APIsecurity.md — Mandatory BYOK (Bring Your Own Key) Validation Gate
 * Ensures no developer key is ever hardcoded and rejects empty/placeholder strings.
 */
const PLACEHOLDER_KEYS = new Set([
  '',
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY_HERE',
  'REPLACE_WITH_YOUR_GEMINI_API_KEY',
  'PLACEHOLDER',
  'changeme',
]);

export function getByokGeminiConfig(): {
  apiKey: string | null;
  model: string;
  configured: boolean;
} {
  const rawKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const apiKey = !rawKey || PLACEHOLDER_KEYS.has(rawKey) || rawKey.length < 20 ? null : rawKey;
  const model = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim().replace(/^["']|["']$/g, '');
  return {
    apiKey,
    model: model || 'gemini-3.8-flash',
    configured: Boolean(apiKey),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Safe Server-Side BYOK Readiness Endpoint (never exposes the key to the client)
  app.get('/api/ai/security-status', (_req, res) => {
    const config = getByokGeminiConfig();
    res.json({
      securitySkill: 'APIsecurity.md',
      byokConfigured: config.configured,
      model: config.model,
      keyHardcoded: false,
      requirementNote: config.configured
        ? 'Custom BYOK GEMINI_API_KEY is active on server.'
        : 'GEMINI_API_KEY is required in .env or Platform Secrets to enable cloud AI; using Air-Gapped Deterministic Engine.',
    });
  });

  // AI Context Ingestion Endpoint for the 10-Dimension Ingestion Channel
  app.post('/api/ai/ingest-architecture', async (req, res) => {
    const { narrative, currentChannel, systemName } = req.body || {};

    if (!narrative || typeof narrative !== 'string') {
      res.status(400).json({ error: 'Missing context narrative.' });
      return;
    }

    const { apiKey, model, configured } = getByokGeminiConfig();
    if (!configured || !apiKey) {
      // Let client use its built-in deterministic semantic engine when no BYOK API key is configured
      res.status(503).json({
        byokRequired: true,
        securitySkill: 'APIsecurity.md',
        error:
          'BYOK GEMINI_API_KEY not configured in .env or Secrets; falling back to local deterministic semantic engine.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `You are the PentaFlow & DPDP-TRACE Regulatory Data Flow & Topology Architect.
Ingest the following Context of Processing narrative for system "${systemName || 'Enterprise Architecture'}" and return ONLY a valid JSON object matching the 10-Dimension IngestionChannelData schema.

CONTEXT NARRATIVE:
"""
${narrative}
"""

CURRENT BASE DATA:
${JSON.stringify(currentChannel || {}, null, 2)}

Return ONLY valid JSON with this structure:
{
  "summary": "1-sentence summary of ingested assets, privacy controls, cross-border zones, and RoPA scope",
  "channel": {
    "rawContextNarrative": "string",
    "contextOfProcessing": {
      "businessPurpose": "string",
      "sector": "SEC_FINTECH | SEC_HEALTH | SEC_RETAIL | SEC_TECH | SEC_GOV",
      "entityScope": "Application | AI_Launch | Project | Enterprise_Process",
      "lawfulBasis": "Consent (Sec 6) | Legitimate Use (Sec 7) | Contractual Delivery | Statutory Obligation | None - Non-Compliant",
      "dataPrincipalCohort": ["string"],
      "processesChildData": false
    },
    "dataUsage": {
      "processingActivities": ["string"],
      "usesAiMlModels": false,
      "aiModelDetails": "string",
      "automatedDecisioning": false
    },
    "dataMovement": {
      "ingressChannels": ["string"],
      "transitProtocols": ["string"],
      "isEncryptedInTransit": true,
      "movementCadence": "Real-time (<150ms) | Streaming (<1s) | Micro-batch (15m) | Daily Batch 00:00"
    },
    "dataStorage": {
      "repositories": ["string"],
      "encryptionAtRest": "AES-256-GCM + HSM | AES-256-GCM | TDE Standard | Unencrypted",
      "primaryRegion": "string",
      "retentionSchedule": "string"
    },
    "dataPrivacy": {
      "piiCategories": ["string"],
      "consentManager": "string",
      "privacyControls": ["string"],
      "readinessGates": {
        "noticeItemisation": "Pass | Partial | Fail",
        "consentWithdrawalParity": "Pass | Partial | Fail",
        "childTrackingProhibition": "Pass | Partial | Fail",
        "erasureOnPurposeExhaustion": "Pass | Partial | Fail",
        "dpbi72HrBreachReadiness": "Pass | Partial | Fail",
        "nominationFacility": "Pass | Partial | Fail"
      }
    },
    "infrastructureComponent": {
      "hostingClusters": ["string"],
      "securityZones": ["string"]
    },
    "crossBorderComponent": {
      "hasCrossBorderTransfer": false,
      "destinationJurisdictions": ["IN"],
      "foreignCloudRegions": ["string"],
      "transferSafeguard": "Sovereign Whitelist (Sec 16) | Standard Contractual Clauses | Unverified Transfer"
    },
    "trustedAppsAndSources": [
      {
        "id": "APP-01",
        "name": "string",
        "category": "Web/Mobile App | Core DB | Cloud Lake | AI Model | TPRM Processor",
        "risk": "HIGH | MEDIUM | LOW",
        "piiTypes": "string",
        "trusted": true,
        "protocol": "string",
        "location": "string"
      }
    ],
    "thirdPartyInvolvement": {
      "hasThirdPartyProcessors": true,
      "processors": [
        {
          "id": "TPRM-01",
          "name": "string",
          "role": "Data Processor | Sub-Processor | Third-Party SDK | External Partner API",
          "purpose": "string",
          "contractStatus": "Signed Sec 8(2) DPA | Pending Review | No Formal Contract",
          "destinationCountry": "IN"
        }
      ]
    },
    "ropaMapping": {
      "isHighVolumeProcessing": true,
      "ropaRecordId": "ROPA-2026-01",
      "estimatedVolume": "string",
      "assessedRole": "Data Fiduciary | Significant Data Fiduciary",
      "dpiaMandatory": true,
      "dpoSignOffStatus": "Ready for Sign-Off | Conditional Approval | Remediation Required"
    }
  }
}`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });

      const rawText = response.text || '';
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('AI Ingestion error:', err);
      res.status(500).json({
        error: (err as Error).message || 'AI ingestion failed.',
      });
    }
  });

  // AI Context Rephrase, Polish & Expand Endpoint
  app.post('/api/ai/transform-context', async (req, res) => {
    const { narrative, mode, currentChannel, systemName } = req.body || {};

    if (!narrative || typeof narrative !== 'string') {
      res.status(400).json({ error: 'Missing context narrative to transform.' });
      return;
    }

    const validMode =
      mode === 'rephrase' || mode === 'polish' || mode === 'expand' ? mode : 'polish';

    const { apiKey, model, configured } = getByokGeminiConfig();
    if (!configured || !apiKey) {
      res.status(503).json({
        byokRequired: true,
        securitySkill: 'APIsecurity.md',
        error:
          'BYOK GEMINI_API_KEY not configured in .env or Secrets; falling back to local AI / deterministic engine.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const modeInstructions: Record<'rephrase' | 'polish' | 'expand', string> = {
        rephrase:
          'REPHRASE the narrative into a clear, well-structured, concise Enterprise Data Flow & Architecture specification. Preserve all entities while organizing the flow clearly from Ingress Sources -> Processing & Governance Operations -> Storage Sinks & External Processors.',
        polish:
          'POLISH and elevate the narrative using executive-ready Enterprise Architecture, DAMA-DMBOK2 Data Quality, DPDPA 2023 statutory citations (Sec 5, Sec 6, Sec 8(2), Sec 8(5), Sec 9, Sec 16), and NIST SP 800-53 Rev 5 security control identifiers (SC-7, SC-8, SC-28, PT-2, SI-10, AU-2).',
        expand:
          'EXPAND the narrative into a comprehensive, production-grade 5-Layer Architecture & 10-Dimension RoPA specification. Explicitly detail Data Sources (mTLS/OIDC ingress), Operations (Schema Validation, PII Tokenization, AI/ML inference under ISO 42001), Storage Repositories (AES-256-GCM + HSM, retention schedules), Infrastructure Enclaves (K8s, DMZ, Vault), Cross-Border Sovereignty, and Third-Party Processors.',
      };

      const prompt = `You are an Enterprise Data Architect and Regulatory Compliance Engineer for PentaFlow Studio.
Task: ${modeInstructions[validMode]}

System Name: "${systemName || 'Enterprise Data Flow Architecture'}"
Current Narrative:
"""
${narrative}
"""

Current 10-Dimension Context Snapshot:
${JSON.stringify(
  {
    sector: currentChannel?.contextOfProcessing?.sector,
    lawfulBasis: currentChannel?.contextOfProcessing?.lawfulBasis,
    ingressChannels: currentChannel?.dataMovement?.ingressChannels,
    processingActivities: currentChannel?.dataUsage?.processingActivities,
    repositories: currentChannel?.dataStorage?.repositories,
    primaryRegion: currentChannel?.dataStorage?.primaryRegion,
  },
  null,
  2
)}

Return ONLY valid JSON with the following structure:
{
  "transformedNarrative": "string (the updated narrative text)",
  "highlights": ["string (2 to 3 short bullet points of what was improved or added)"]
}`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: validMode === 'expand' ? 0.35 : 0.2,
        },
      });

      const rawText = response.text || '';
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('AI Context Transform error:', err);
      res.status(500).json({
        error: (err as Error).message || 'AI context transformation failed.',
      });
    }
  });

  // ==========================================================================
  // APACHE ATLAS (https://github.com/apache/atlas) REST API v2 PROXY & STATUS
  // ==========================================================================
  app.get('/api/atlas/status', (_req, res) => {
    const baseUrl = (process.env.ATLAS_BASE_URL || '').trim();
    const clusterName = (process.env.ATLAS_CLUSTER_NAME || 'pentaflow_sovereign_cluster').trim();
    const hasAuth = Boolean(
      (process.env.ATLAS_USERNAME && process.env.ATLAS_PASSWORD) || process.env.ATLAS_AUTH_TOKEN
    );

    res.json({
      integration: 'Apache Atlas v2 REST & Hook Engine',
      repository: 'https://github.com/apache/atlas',
      configuredInEnv: Boolean(baseUrl),
      defaultBaseUrl: baseUrl || 'http://localhost:21000',
      clusterName,
      hasEnvCredentials: hasAuth,
      supportedEndpoints: [
        'GET /api/atlas/v2/search/basic',
        'GET /api/atlas/v2/entity/bulk',
        'POST /api/atlas/v2/entity/bulk',
        'GET /api/atlas/v2/lineage/:guid',
        'GET /api/atlas/v2/types/typedefs',
        'POST /api/atlas/v2/types/typedefs',
        'GET /api/atlas/v2/glossary',
      ],
    });
  });

  app.post('/api/atlas/proxy', async (req, res) => {
    const {
      baseUrl,
      endpoint = '/api/atlas/v2/types/typedefs/headers',
      method = 'GET',
      authType = 'basic',
      username,
      password,
      bearerToken,
      payload,
    } = req.body || {};

    const effectiveBaseUrl = (baseUrl || process.env.ATLAS_BASE_URL || '').trim().replace(/\/+$/, '');
    if (!effectiveBaseUrl || !/^https?:\/\//i.test(effectiveBaseUrl)) {
      res.status(400).json({
        error:
          'Valid Apache Atlas Base URL (e.g. http://localhost:21000) is required to proxy REST v2 requests.',
      });
      return;
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const targetUrl = `${effectiveBaseUrl}${cleanEndpoint}`;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Requested-By': 'PentaFlow-Atlas-Connector',
    };

    const effUser = username || process.env.ATLAS_USERNAME || '';
    const effPass = password || process.env.ATLAS_PASSWORD || '';
    const effToken = bearerToken || process.env.ATLAS_AUTH_TOKEN || '';

    if (authType === 'bearer' && effToken) {
      headers.Authorization = `Bearer ${effToken}`;
    } else if (authType === 'basic' && effUser) {
      const encoded = Buffer.from(`${effUser}:${effPass}`).toString('base64');
      headers.Authorization = `Basic ${encoded}`;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(targetUrl, {
        method: method.toUpperCase(),
        headers,
        body:
          method.toUpperCase() !== 'GET' && method.toUpperCase() !== 'HEAD' && payload
            ? JSON.stringify(payload)
            : undefined,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const text = await response.text();
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        // leave as raw text if non-JSON
      }

      if (!response.ok) {
        res.status(response.status).json({
          error: `Apache Atlas returned HTTP ${response.status}`,
          targetUrl,
          details: data,
        });
        return;
      }

      res.json({
        ok: true,
        status: response.status,
        targetUrl,
        data,
      });
    } catch (err) {
      res.status(502).json({
        error: `Failed to reach Apache Atlas server at ${targetUrl}: ${(err as Error).message}`,
        targetUrl,
      });
    }
  });

  // ==========================================================================
  // COLLIBRA (https://github.com/collibra) REST CORE API v2 & IMPORT v2 PROXY
  // ==========================================================================
  app.get('/api/collibra/status', (_req, res) => {
    const baseUrl = (process.env.COLLIBRA_BASE_URL || '').trim();
    const communityName = (
      process.env.COLLIBRA_COMMUNITY_NAME || 'PentaFlow Sovereign Data Intelligence Community'
    ).trim();
    const hasAuth = Boolean(
      (process.env.COLLIBRA_USERNAME && process.env.COLLIBRA_PASSWORD) ||
        process.env.COLLIBRA_BEARER_TOKEN
    );

    res.json({
      integration: 'Collibra Data Intelligence Cloud REST Core API v2 & Import API v2',
      repository: 'https://github.com/collibra',
      configuredInEnv: Boolean(baseUrl),
      defaultBaseUrl: baseUrl || 'https://enterprise.collibra.com',
      communityName,
      hasEnvCredentials: hasAuth,
      supportedEndpoints: [
        'GET /rest/2.0/communities',
        'GET /rest/2.0/domains',
        'GET /rest/2.0/assets',
        'GET /rest/2.0/relations',
        'POST /rest/2.0/import/json-job',
        'POST /rest/2.0/assets/bulk',
        'GET /rest/2.0/dataQualityRules',
      ],
    });
  });

  app.post('/api/collibra/proxy', async (req, res) => {
    const {
      baseUrl,
      endpoint = '/rest/2.0/assets?limit=25',
      method = 'GET',
      authType = 'basic',
      username,
      password,
      bearerToken,
      payload,
    } = req.body || {};

    const effectiveBaseUrl = (baseUrl || process.env.COLLIBRA_BASE_URL || '')
      .trim()
      .replace(/\/+$/, '');
    if (!effectiveBaseUrl || !/^https?:\/\//i.test(effectiveBaseUrl)) {
      res.status(400).json({
        error:
          'Valid Collibra Base URL (e.g. https://your-instance.collibra.com) is required to proxy REST v2 requests.',
      });
      return;
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const targetUrl = `${effectiveBaseUrl}${cleanEndpoint}`;

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Requested-By': 'PentaFlow-Collibra-Connector',
    };

    const effUser = username || process.env.COLLIBRA_USERNAME || '';
    const effPass = password || process.env.COLLIBRA_PASSWORD || '';
    const effToken = bearerToken || process.env.COLLIBRA_BEARER_TOKEN || '';

    if (authType === 'bearer' && effToken) {
      headers.Authorization = `Bearer ${effToken}`;
    } else if (authType === 'basic' && effUser) {
      const encoded = Buffer.from(`${effUser}:${effPass}`).toString('base64');
      headers.Authorization = `Basic ${encoded}`;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(targetUrl, {
        method: method.toUpperCase(),
        headers,
        body:
          method.toUpperCase() !== 'GET' && method.toUpperCase() !== 'HEAD' && payload
            ? JSON.stringify(payload)
            : undefined,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const text = await response.text();
      let data: unknown = text;
      try {
        data = JSON.parse(text);
      } catch {
        // leave as raw text if non-JSON
      }

      if (!response.ok) {
        res.status(response.status).json({
          error: `Collibra instance returned HTTP ${response.status}`,
          targetUrl,
          details: data,
        });
        return;
      }

      res.json({
        ok: true,
        status: response.status,
        targetUrl,
        data,
      });
    } catch (err) {
      res.status(502).json({
        error: `Failed to reach Collibra instance at ${targetUrl}: ${(err as Error).message}`,
        targetUrl,
      });
    }
  });

  // Mount Vite middleware in development
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PentaFlow Server listening on http://localhost:${PORT}`);
  });
}

startServer();
