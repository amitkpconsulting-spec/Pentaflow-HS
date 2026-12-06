import React, { useState, useMemo, useEffect } from 'react';
import {
  AssessmentInputPayload,
  CustomDfdEdge,
  CustomDfdNode,
} from '../../types/dfd';
import {
  COLLIBRA_API_VERSION,
  COLLIBRA_GITHUB_URL,
  COLLIBRA_PRESET_CATALOGS,
  CollibraCatalogPreset,
  CollibraIngestionReport,
  exportPentaFlowToCollibra,
  ingestCollibraPayloadToPentaFlow,
} from '../../utils/collibraEngine';
import { downloadFile } from '../../utils/dfdExport';
import {
  X,
  Database,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Upload,
  Download,
  Copy,
  Check,
  RefreshCw,
  Play,
  Globe,
  Tag,
  FileJson,
  Radio,
  Sparkles,
  ArrowRight,
  KeyRound,
  Send,
  Layers,
  ShieldCheck,
} from 'lucide-react';

interface CollibraModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: AssessmentInputPayload;
  liveNodes: CustomDfdNode[];
  liveEdges: CustomDfdEdge[];
  onIngestCollibraPayload: (
    nextPayload: AssessmentInputPayload,
    report: CollibraIngestionReport
  ) => void;
}

export const CollibraModal: React.FC<CollibraModalProps> = ({
  isOpen,
  onClose,
  payload,
  liveNodes,
  liveEdges,
  onIngestCollibraPayload,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'live-rest' | 'json-import' | 'export'>(
    'catalog'
  );

  // Tab 1: Selected Collibra Operating Model Preset
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    COLLIBRA_PRESET_CATALOGS[0].id
  );
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Tab 2: Live Collibra REST Core API v2 Connector state
  const [collibraBaseUrl, setCollibraBaseUrl] = useState<string>(
    'https://enterprise.collibra.com'
  );
  const [collibraEndpoint, setCollibraEndpoint] = useState<string>(
    '/rest/2.0/assets?limit=25&statusId=00000000-0000-0000-0000-000000005009'
  );
  const [authType, setAuthType] = useState<'basic' | 'bearer'>('basic');
  const [username, setUsername] = useState<string>('Admin');
  const [password, setPassword] = useState<string>('');
  const [bearerToken, setBearerToken] = useState<string>('');
  const [isQueryingCollibra, setIsQueryingCollibra] = useState<boolean>(false);
  const [liveCollibraResponse, setLiveCollibraResponse] = useState<string>('');
  const [serverEnvConfigured, setServerEnvConfigured] = useState<boolean>(false);

  // Tab 3: Custom Collibra Import JSON v2 / Technical Lineage Paste or Upload
  const [rawJsonInput, setRawJsonInput] = useState<string>(() =>
    JSON.stringify(COLLIBRA_PRESET_CATALOGS[0].payload, null, 2)
  );

  // Tab 4: Export PentaFlow -> Collibra
  const [communityName, setCommunityName] = useState<string>(
    'PentaFlow Sovereign Data Intelligence Community'
  );
  const [exportSubTab, setExportSubTab] = useState<
    'import-json' | 'technical-lineage' | 'privacy-ai-dossier'
  >('import-json');
  const [copiedExport, setCopiedExport] = useState<boolean>(false);
  const [isPushingToCollibra, setIsPushingToCollibra] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/collibra/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setServerEnvConfigured(Boolean(data.configuredInEnv));
          if (data.defaultBaseUrl) setCollibraBaseUrl(data.defaultBaseUrl);
          if (data.communityName) setCommunityName(data.communityName);
        }
      })
      .catch(() => {
        // ignore offline
      });
  }, [isOpen]);

  const activePreset: CollibraCatalogPreset = useMemo(
    () =>
      COLLIBRA_PRESET_CATALOGS.find((p) => p.id === selectedPresetId) ||
      COLLIBRA_PRESET_CATALOGS[0],
    [selectedPresetId]
  );

  const presetPreviewReport = useMemo(() => {
    try {
      const res = ingestCollibraPayloadToPentaFlow(
        activePreset.payload,
        payload,
        activePreset.name
      );
      return res.report;
    } catch {
      return null;
    }
  }, [activePreset, payload]);

  const exportedCollibraBundle = useMemo(
    () => exportPentaFlowToCollibra(payload, liveNodes, liveEdges, communityName),
    [payload, liveNodes, liveEdges, communityName]
  );

  const activeExportJsonText = useMemo(() => {
    if (exportSubTab === 'technical-lineage') {
      return JSON.stringify(exportedCollibraBundle.technicalLineage, null, 2);
    }
    if (exportSubTab === 'privacy-ai-dossier') {
      return JSON.stringify(exportedCollibraBundle.privacyAndAiGovernanceDossier, null, 2);
    }
    return JSON.stringify(exportedCollibraBundle.importJsonJob, null, 2);
  }, [exportSubTab, exportedCollibraBundle]);

  if (!isOpen) return null;

  const handleIngestCatalogPreset = (preset: CollibraCatalogPreset) => {
    try {
      const result = ingestCollibraPayloadToPentaFlow(
        preset.payload,
        payload,
        preset.name
      );
      setBannerNotice({
        type: 'success',
        message: `✓ ${result.report.summary}`,
      });
      onIngestCollibraPayload(result.payload, result.report);
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Collibra ingestion error: ${(err as Error).message}`,
      });
    }
  };

  const handleIngestRawJson = (jsonText: string, customName?: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      const result = ingestCollibraPayloadToPentaFlow(
        parsed,
        payload,
        customName || payload.metadata?.systemName || 'Collibra Governed Data Flow'
      );
      setBannerNotice({
        type: 'success',
        message: `✓ ${result.report.summary}`,
      });
      onIngestCollibraPayload(result.payload, result.report);
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Invalid Collibra JSON: ${(err as Error).message}`,
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setRawJsonInput(content);
      setBannerNotice({
        type: 'info',
        message: `Loaded "${file.name}" (${(content.length / 1024).toFixed(1)} KB). Click "Validate & Ingest into PentaFlow" below.`,
      });
    };
    reader.readAsText(file);
  };

  const handleFetchFromLiveCollibra = async () => {
    setIsQueryingCollibra(true);
    setBannerNotice(null);
    try {
      const res = await fetch('/api/collibra/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: collibraBaseUrl,
          endpoint: collibraEndpoint,
          method: 'GET',
          authType,
          username,
          password,
          bearerToken,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerNotice({
          type: 'error',
          message:
            json.error ||
            `Could not reach Collibra instance at ${collibraBaseUrl}. Check credentials or use Tab 1 / Tab 3 for air-gapped Operating Model ingestion.`,
        });
        setLiveCollibraResponse(JSON.stringify(json, null, 2));
        return;
      }

      const formatted = JSON.stringify(json.data, null, 2);
      setLiveCollibraResponse(formatted);
      setRawJsonInput(formatted);
      setBannerNotice({
        type: 'success',
        message: `✓ Fetched live Collibra REST v2 response from ${json.targetUrl} (HTTP ${json.status}). Click "Ingest Live Response into PentaFlow" to compile DFD.`,
      });
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Proxy request error: ${(err as Error).message}`,
      });
    } finally {
      setIsQueryingCollibra(false);
    }
  };

  const handlePushToLiveCollibra = async () => {
    setIsPushingToCollibra(true);
    setBannerNotice(null);
    try {
      const res = await fetch('/api/collibra/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: collibraBaseUrl,
          endpoint: '/rest/2.0/import/json-job',
          method: 'POST',
          authType,
          username,
          password,
          bearerToken,
          payload: exportedCollibraBundle.importJsonJob,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerNotice({
          type: 'error',
          message:
            json.error ||
            `Failed to push Import API v2 bundle to ${collibraBaseUrl}/rest/2.0/import/json-job. You can download the JSON bundle directly for offline Collibra import.`,
        });
        return;
      }

      setBannerNotice({
        type: 'success',
        message: `✓ Synchronized ${exportedCollibraBundle.importJsonJob.assets.length} PentaFlow assets & ${exportedCollibraBundle.importJsonJob.relations.length} lineage relations to Collibra (${json.targetUrl})!`,
      });
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Collibra push failed: ${(err as Error).message}`,
      });
    } finally {
      setIsPushingToCollibra(false);
    }
  };

  const handleCopyExportJson = () => {
    navigator.clipboard.writeText(activeExportJsonText);
    setCopiedExport(true);
    setTimeout(() => setCopiedExport(false), 2500);
  };

  const handleDownloadExportJson = () => {
    const slug = (payload.metadata?.systemName || 'pentaflow-collibra')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const filename = `collibra-${exportSubTab}-${slug}.json`;
    downloadFile(activeExportJsonText, filename, 'application/json');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6">
      <div className="flex flex-col w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-700/90 bg-slate-950 text-slate-100 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/30 to-cyan-600/30 border border-emerald-400/40 text-emerald-300 shadow-inner">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Collibra Data Intelligence Cloud Integration &amp; Ingestion Hub
                </h2>
                <span className="rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-mono font-semibold text-emerald-300">
                  {COLLIBRA_API_VERSION}
                </span>
                <a
                  href={COLLIBRA_GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-0.5 text-[10px] font-mono text-slate-300 hover:text-white transition"
                >
                  <span>github.com/collibra</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                Community → Domain → Asset Operating Model, Technical Lineage, Collibra Protect, AI Governance &amp; Import API v2 Sync
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Close Collibra Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/50 px-5 py-2 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'catalog'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>1. Operating Model &amp; Lineage Ingest</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('live-rest')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'live-rest'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>2. Live Collibra REST v2 Connector</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('json-import')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'json-import'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>3. Paste / Upload Collibra Import JSON</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'export'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>4. Export &amp; Push to Collibra</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>Data Dictionary → L1/L3</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>Protect &amp; AI Models → L2</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              <span>Collibra Edge → L4/L0</span>
            </span>
          </div>
        </div>

        {/* Status Banner */}
        {bannerNotice && (
          <div
            className={`mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              bannerNotice.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                : bannerNotice.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                : 'border-indigo-500/40 bg-indigo-950/40 text-indigo-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              )}
              <span>{bannerNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* =================================================================
              TAB 1: CURATED COLLIBRA OPERATING MODEL CATALOGS
             ================================================================= */}
          {activeTab === 'catalog' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Column: Operating Model Selector */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Collibra Data Intelligence Catalogs
                  </h3>
                  <span className="text-[10px] font-mono text-emerald-400">
                    1-Click Operating Model Ingest
                  </span>
                </div>

                <div className="space-y-2.5">
                  {COLLIBRA_PRESET_CATALOGS.map((preset) => {
                    const isSelected = preset.id === selectedPresetId;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => setSelectedPresetId(preset.id)}
                        className={`rounded-xl border p-3.5 transition cursor-pointer ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-950/25 shadow-lg shadow-emerald-950/20'
                            : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">
                              {preset.name}
                            </div>
                            <div className="mt-1 inline-flex items-center gap-1 rounded bg-slate-950 border border-slate-800 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                              <span>{preset.badge}</span>
                            </div>
                          </div>
                          <span className="rounded-md bg-slate-950 px-2 py-0.5 text-[10px] font-mono text-slate-400 border border-slate-800 shrink-0">
                            {preset.payload.assets.length} Assets
                          </span>
                        </div>

                        <p className="mt-2 text-[11px] text-slate-400 leading-relaxed">
                          {preset.description}
                        </p>

                        <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <span className="text-[10px] font-mono text-slate-400 truncate">
                            Community: {preset.communityName}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPresetId(preset.id);
                              handleIngestCatalogPreset(preset);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition cursor-pointer shrink-0"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Ingest &amp; Compile DFD</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Collibra Community -> Domain -> Asset Inspector */}
              <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <span>Collibra Operating Model Inspector:</span>
                      <span className="text-emerald-300 font-mono">
                        {activePreset.communityName}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Maps Collibra Domains, Assets, Protect Policies, AI Models &amp; Technical Lineage to PentaFlow 5-Layer AST
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleIngestCatalogPreset(activePreset)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-md transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Ingest into 10D Channel &amp; Canvas</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Summary Metrics Strip */}
                {presetPreviewReport && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-indigo-300">
                        {presetPreviewReport.sourceAssetsCount}
                      </div>
                      <div className="text-[10px] text-slate-400">L1 Source Assets</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-amber-300">
                        {presetPreviewReport.operationAssetsCount}
                      </div>
                      <div className="text-[10px] text-slate-400">L2 Protect / AI</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-emerald-300">
                        {presetPreviewReport.sinkAssetsCount}
                      </div>
                      <div className="text-[10px] text-slate-400">L3 Golden Sinks</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-cyan-300">
                        {presetPreviewReport.lineageRelationsCount}
                      </div>
                      <div className="text-[10px] text-slate-400">Lineage Relations</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-emerald-400">
                        {presetPreviewReport.averageDqScore}%
                      </div>
                      <div className="text-[10px] text-slate-400">Avg Collibra DQ</div>
                    </div>
                  </div>
                )}

                {/* Asset Table */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {presetPreviewReport?.resolvedAssets.map((ast) => (
                    <div
                      key={ast.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-mono font-bold uppercase ${
                              ast.pentaLayer === 'operation'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : ast.pentaLayer === 'infra' || ast.pentaLayer === 'perimeter'
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                : ast.pentaLayer === 'source'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            }`}
                          >
                            {ast.typeName}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {ast.displayName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-950/80 border border-emerald-500/30 px-1.5 py-0.2 text-[9px] font-mono text-emerald-300">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            <span>{ast.status}</span>
                          </span>
                        </div>

                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          → PentaFlow <strong className="text-emerald-300 uppercase">{ast.pentaLayer}</strong>
                        </span>
                      </div>

                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        Domain: <span className="text-slate-300">{ast.domainName}</span> · Steward:{' '}
                        <span className="text-slate-300">{ast.steward}</span> · DQ:{' '}
                        <span className="text-emerald-400 font-bold">{ast.dqScore}%</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {ast.tags.map((tg) => (
                          <span
                            key={tg}
                            className="inline-flex items-center gap-1 rounded bg-emerald-950/60 border border-emerald-500/30 px-1.5 py-0.5 text-[9.5px] font-mono text-emerald-200"
                          >
                            <Tag className="w-2.5 h-2.5 text-emerald-400" />
                            <span>{tg}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: LIVE COLLIBRA REST CORE API v2 CONNECTOR
             ================================================================= */}
          {activeTab === 'live-rest' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Collibra REST Core API v2</span>
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">
                    {serverEnvConfigured ? 'Env Configured' : 'Server Proxy Ready'}
                  </span>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Collibra Instance Base URL
                  </label>
                  <input
                    type="text"
                    value={collibraBaseUrl}
                    onChange={(e) => setCollibraBaseUrl(e.target.value)}
                    placeholder="https://your-instance.collibra.com"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-slate-100"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    REST API v2 Endpoint
                  </label>
                  <input
                    type="text"
                    value={collibraEndpoint}
                    onChange={(e) => setCollibraEndpoint(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-emerald-300"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[
                      {
                        label: 'List Assets (/rest/2.0/assets)',
                        ep: '/rest/2.0/assets?limit=25',
                      },
                      {
                        label: 'List Domains (/rest/2.0/domains)',
                        ep: '/rest/2.0/domains?limit=25',
                      },
                      {
                        label: 'List Communities',
                        ep: '/rest/2.0/communities?limit=20',
                      },
                      {
                        label: 'List Lineage Relations',
                        ep: '/rest/2.0/relations?limit=50',
                      },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => setCollibraEndpoint(q.ep)}
                        className="rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300 cursor-pointer"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Authentication */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                      <KeyRound className="w-3 h-3 text-amber-400" />
                      <span>Collibra Authentication</span>
                    </span>
                    <div className="flex rounded bg-slate-950 p-0.5 border border-slate-800 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setAuthType('basic')}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          authType === 'basic'
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'text-slate-400'
                        }`}
                      >
                        Basic Auth
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthType('bearer')}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          authType === 'bearer'
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'text-slate-400'
                        }`}
                      >
                        OAuth2 / JWT Bearer
                      </button>
                    </div>
                  </div>

                  {authType === 'basic' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          Username
                        </label>
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          className="w-full rounded bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-mono text-slate-200"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-0.5">
                          Password
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full rounded bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-mono text-slate-200"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">
                        Collibra OAuth2 Bearer Token
                      </label>
                      <input
                        type="password"
                        value={bearerToken}
                        onChange={(e) => setBearerToken(e.target.value)}
                        placeholder="eyJhbGciOiJSUzI1NiIsIn..."
                        className="w-full rounded bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs font-mono text-slate-200"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isQueryingCollibra}
                  onClick={handleFetchFromLiveCollibra}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 px-4 text-xs font-bold text-slate-950 transition cursor-pointer disabled:opacity-50"
                >
                  {isQueryingCollibra ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isQueryingCollibra
                      ? 'Querying Collibra REST v2...'
                      : 'Fetch Live Collibra Catalog via Proxy'}
                  </span>
                </button>
              </div>

              <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Live Collibra REST Core API v2 Response
                  </span>
                  {liveCollibraResponse && (
                    <button
                      type="button"
                      onClick={() =>
                        handleIngestRawJson(
                          liveCollibraResponse,
                          'Live Collibra Data Intelligence Flow'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1 text-xs font-bold text-slate-950 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ingest Live Response into PentaFlow</span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={16}
                  value={
                    liveCollibraResponse ||
                    '// Click "Fetch Live Collibra Catalog via Proxy" to query your Collibra Data Intelligence Cloud.\n// Or use Tab 1 (Operating Model Catalogs) or Tab 3 (Paste / Upload Import JSON) for air-gapped ingestion.'
                  }
                  onChange={(e) => setLiveCollibraResponse(e.target.value)}
                  className="w-full flex-1 rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:border-emerald-500"
                  spellCheck={false}
                />
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 3: PASTE / UPLOAD COLLIBRA IMPORT API v2 JSON
             ================================================================= */}
          {activeTab === 'json-import' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white">
                    Ingest Collibra Import API v2 JSON (`/rest/2.0/import/json-job`), `/rest/2.0/assets` or Technical Lineage
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Automatically resolves Communities, Domains, Assets, Stewards, Privacy Tags &amp; Lineage Relations into PentaFlow.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Upload Collibra .JSON</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => handleIngestRawJson(rawJsonInput)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Validate &amp; Ingest into PentaFlow</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={18}
                value={rawJsonInput}
                onChange={(e) => setRawJsonInput(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3.5 font-mono text-xs text-emerald-300 focus:outline-none focus:border-emerald-500"
                spellCheck={false}
              />
            </div>
          )}

          {/* =================================================================
              TAB 4: EXPORT & PUSH PENTAFLOW TO COLLIBRA
             ================================================================= */}
          {activeTab === 'export' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportSubTab('import-json')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'import-json'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    Collibra Import API v2 (`/rest/2.0/import/json-job`)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSubTab('technical-lineage')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'technical-lineage'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    Collibra Technical Lineage Graph
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSubTab('privacy-ai-dossier')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'privacy-ai-dossier'
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    Collibra Privacy RoPA &amp; AI Governance
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-slate-400">Community:</span>
                    <input
                      type="text"
                      value={communityName}
                      onChange={(e) => setCommunityName(e.target.value)}
                      className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-emerald-300 w-52"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyExportJson}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    {copiedExport ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadExportJson}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Download .JSON</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPushingToCollibra}
                    onClick={handlePushToLiveCollibra}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-50"
                    title={`POST directly to ${collibraBaseUrl}/rest/2.0/import/json-job`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isPushingToCollibra ? 'Pushing...' : 'Push to Collibra'}</span>
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                rows={18}
                value={activeExportJsonText}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3.5 font-mono text-xs text-emerald-300 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-5 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span>Collibra Data Intelligence Operating Model</span>
            <span>·</span>
            <span className="text-emerald-400">
              {exportedCollibraBundle.importJsonJob.assets.length} Assets &amp;{' '}
              {exportedCollibraBundle.importJsonJob.relations.length} Lineage Relations Ready
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-4 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
