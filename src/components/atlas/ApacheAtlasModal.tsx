import React, { useState, useMemo, useEffect } from 'react';
import {
  AssessmentInputPayload,
  CustomDfdEdge,
  CustomDfdNode,
} from '../../types/dfd';
import {
  APACHE_ATLAS_API_VERSION,
  APACHE_ATLAS_GITHUB_URL,
  APACHE_ATLAS_PRESET_CATALOGS,
  ApacheAtlasCatalogPreset,
  ApacheAtlasIngestionReport,
  exportPentaFlowToApacheAtlas,
  ingestApacheAtlasPayloadToPentaFlow,
} from '../../utils/apacheAtlasEngine';
import { downloadFile } from '../../utils/dfdExport';
import {
  X,
  Database,
  Cpu,
  Layers,
  Server,
  GitBranch,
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
} from 'lucide-react';

interface ApacheAtlasModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: AssessmentInputPayload;
  liveNodes: CustomDfdNode[];
  liveEdges: CustomDfdEdge[];
  onIngestAtlasPayload: (
    nextPayload: AssessmentInputPayload,
    report: ApacheAtlasIngestionReport
  ) => void;
}

export const ApacheAtlasModal: React.FC<ApacheAtlasModalProps> = ({
  isOpen,
  onClose,
  payload,
  liveNodes,
  liveEdges,
  onIngestAtlasPayload,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'live-rest' | 'json-hook' | 'export'>(
    'catalog'
  );

  // Tab 1: Selected Catalog Preset & Live Inspection
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    APACHE_ATLAS_PRESET_CATALOGS[0].id
  );
  const [lastReport, setLastReport] = useState<ApacheAtlasIngestionReport | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Tab 2: Live Apache Atlas REST API v2 Connector state
  const [atlasBaseUrl, setAtlasBaseUrl] = useState<string>('http://localhost:21000');
  const [atlasEndpoint, setAtlasEndpoint] = useState<string>(
    '/api/atlas/v2/search/basic?typeName=DataSet&excludeDeletedEntities=true&limit=25'
  );
  const [authType, setAuthType] = useState<'basic' | 'bearer'>('basic');
  const [username, setUsername] = useState<string>('admin');
  const [password, setPassword] = useState<string>('admin');
  const [bearerToken, setBearerToken] = useState<string>('');
  const [isQueryingAtlas, setIsQueryingAtlas] = useState<boolean>(false);
  const [liveAtlasResponse, setLiveAtlasResponse] = useState<string>('');
  const [serverEnvConfigured, setServerEnvConfigured] = useState<boolean>(false);

  // Tab 3: Custom JSON / Kafka ATLAS_HOOK Paste or Upload
  const [rawJsonInput, setRawJsonInput] = useState<string>(() =>
    JSON.stringify(APACHE_ATLAS_PRESET_CATALOGS[0].payload, null, 2)
  );

  // Tab 4: Export PentaFlow -> Apache Atlas
  const [clusterName, setClusterName] = useState<string>('pentaflow_sovereign_cluster');
  const [exportSubTab, setExportSubTab] = useState<
    'entity-bulk' | 'typedefs' | 'kafka-hook' | 'lineage'
  >('entity-bulk');
  const [copiedExport, setCopiedExport] = useState<boolean>(false);
  const [isPushingToAtlas, setIsPushingToAtlas] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/atlas/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setServerEnvConfigured(Boolean(data.configuredInEnv));
          if (data.defaultBaseUrl) setAtlasBaseUrl(data.defaultBaseUrl);
          if (data.clusterName) setClusterName(data.clusterName);
        }
      })
      .catch(() => {
        // ignore offline
      });
  }, [isOpen]);

  const activePreset: ApacheAtlasCatalogPreset = useMemo(
    () =>
      APACHE_ATLAS_PRESET_CATALOGS.find((p) => p.id === selectedPresetId) ||
      APACHE_ATLAS_PRESET_CATALOGS[0],
    [selectedPresetId]
  );

  // Preview ingestion report for currently selected catalog preset
  const presetPreviewReport = useMemo(() => {
    try {
      const res = ingestApacheAtlasPayloadToPentaFlow(
        activePreset.payload,
        payload,
        activePreset.name
      );
      return res.report;
    } catch {
      return null;
    }
  }, [activePreset, payload]);

  // Compile current PentaFlow graph into Apache Atlas v2 export bundles
  const exportedAtlasBundle = useMemo(
    () => exportPentaFlowToApacheAtlas(payload, liveNodes, liveEdges, clusterName),
    [payload, liveNodes, liveEdges, clusterName]
  );

  const activeExportJsonText = useMemo(() => {
    if (exportSubTab === 'typedefs') {
      return JSON.stringify(exportedAtlasBundle.typesDef, null, 2);
    }
    if (exportSubTab === 'kafka-hook') {
      return JSON.stringify(exportedAtlasBundle.hookNotification, null, 2);
    }
    if (exportSubTab === 'lineage') {
      return JSON.stringify(exportedAtlasBundle.lineageInfo, null, 2);
    }
    return JSON.stringify(exportedAtlasBundle.entitiesWithExtInfo, null, 2);
  }, [exportSubTab, exportedAtlasBundle]);

  if (!isOpen) return null;

  const handleIngestCatalogPreset = (preset: ApacheAtlasCatalogPreset) => {
    try {
      const result = ingestApacheAtlasPayloadToPentaFlow(
        preset.payload,
        payload,
        preset.name
      );
      setLastReport(result.report);
      setBannerNotice({
        type: 'success',
        message: `✓ ${result.report.summary}`,
      });
      onIngestAtlasPayload(result.payload, result.report);
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Ingestion error: ${(err as Error).message}`,
      });
    }
  };

  const handleIngestRawJson = (jsonText: string, customName?: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      const result = ingestApacheAtlasPayloadToPentaFlow(
        parsed,
        payload,
        customName || payload.metadata?.systemName || 'Apache Atlas Ingested Flow'
      );
      setLastReport(result.report);
      setBannerNotice({
        type: 'success',
        message: `✓ ${result.report.summary}`,
      });
      onIngestAtlasPayload(result.payload, result.report);
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Invalid Apache Atlas JSON: ${(err as Error).message}`,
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

  const handleFetchFromLiveAtlas = async () => {
    setIsQueryingAtlas(true);
    setBannerNotice(null);
    try {
      const res = await fetch('/api/atlas/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: atlasBaseUrl,
          endpoint: atlasEndpoint,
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
            `Could not reach Apache Atlas at ${atlasBaseUrl}. Ensure Apache Atlas is running or use the Air-Gapped Catalog / JSON Hook tabs.`,
        });
        setLiveAtlasResponse(JSON.stringify(json, null, 2));
        return;
      }

      const formatted = JSON.stringify(json.data, null, 2);
      setLiveAtlasResponse(formatted);
      setRawJsonInput(formatted);
      setBannerNotice({
        type: 'success',
        message: `✓ Fetched live response from ${json.targetUrl} (HTTP ${json.status}). Click "Ingest Live Response into PentaFlow" to compile DFD.`,
      });
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Proxy request error: ${(err as Error).message}`,
      });
    } finally {
      setIsQueryingAtlas(false);
    }
  };

  const handlePushToLiveAtlas = async () => {
    setIsPushingToAtlas(true);
    setBannerNotice(null);
    try {
      const targetEndpoint =
        exportSubTab === 'typedefs'
          ? '/api/atlas/v2/types/typedefs'
          : '/api/atlas/v2/entity/bulk';
      const targetPayload =
        exportSubTab === 'typedefs'
          ? exportedAtlasBundle.typesDef
          : exportedAtlasBundle.entitiesWithExtInfo;

      const res = await fetch('/api/atlas/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: atlasBaseUrl,
          endpoint: targetEndpoint,
          method: 'POST',
          authType,
          username,
          password,
          bearerToken,
          payload: targetPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerNotice({
          type: 'error',
          message:
            json.error ||
            `Failed to push payload to ${atlasBaseUrl}${targetEndpoint}. You can download the JSON bundle directly for offline import.`,
        });
        return;
      }

      setBannerNotice({
        type: 'success',
        message: `✓ Pushed ${exportedAtlasBundle.entitiesWithExtInfo.entities.length} PentaFlow entities to Apache Atlas (${json.targetUrl})!`,
      });
    } catch (err) {
      setBannerNotice({
        type: 'error',
        message: `Push failed: ${(err as Error).message}`,
      });
    } finally {
      setIsPushingToAtlas(false);
    }
  };

  const handleCopyExportJson = () => {
    navigator.clipboard.writeText(activeExportJsonText);
    setCopiedExport(true);
    setTimeout(() => setCopiedExport(false), 2500);
  };

  const handleDownloadExportJson = () => {
    const slug = (payload.metadata?.systemName || 'pentaflow-atlas')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const filename = `apache-atlas-${exportSubTab}-${slug}.json`;
    downloadFile(activeExportJsonText, filename, 'application/json');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6">
      <div className="flex flex-col w-full max-w-6xl max-h-[92vh] rounded-2xl border border-slate-700/90 bg-slate-950 text-slate-100 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500/30 to-indigo-600/30 border border-teal-400/40 text-teal-300 shadow-inner">
              <GitBranch className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Apache Atlas Integration &amp; Open Metadata Ingestion Hub
                </h2>
                <span className="rounded-md bg-teal-500/20 border border-teal-400/40 px-2 py-0.5 text-[10px] font-mono font-semibold text-teal-300">
                  {APACHE_ATLAS_API_VERSION}
                </span>
                <a
                  href={APACHE_ATLAS_GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-0.5 text-[10px] font-mono text-slate-300 hover:text-white transition"
                >
                  <span>github.com/apache/atlas</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                Bi-directional DataSet · Process · Infrastructure Lineage, Propagated Classifications, REST API v2 Proxy &amp; Kafka ATLAS_HOOK Ingestion
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Close Apache Atlas Hub"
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
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>1. Atlas Catalog &amp; Lineage Ingest</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('live-rest')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'live-rest'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>2. Live Atlas REST v2 Connector</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('json-hook')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'json-hook'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <FileJson className="w-3.5 h-3.5" />
              <span>3. Paste / Upload Atlas JSON &amp; Hook</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                activeTab === 'export'
                  ? 'bg-teal-500 text-slate-950 font-bold shadow-sm'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>4. Export &amp; Push to Apache Atlas</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>DataSet → L1/L3</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>Process → L2</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              <span>Infrastructure → L4/L0</span>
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
              TAB 1: CURATED APACHE ATLAS CATALOGS & LINEAGE INGESTION
             ================================================================= */}
          {activeTab === 'catalog' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Column: Preset Catalog Selector */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Apache Atlas v2 Reference Catalogs
                  </h3>
                  <span className="text-[10px] font-mono text-teal-400">
                    1-Click Lineage Ingest
                  </span>
                </div>

                <div className="space-y-2.5">
                  {APACHE_ATLAS_PRESET_CATALOGS.map((preset) => {
                    const isSelected = preset.id === selectedPresetId;
                    return (
                      <div
                        key={preset.id}
                        onClick={() => setSelectedPresetId(preset.id)}
                        className={`rounded-xl border p-3.5 transition cursor-pointer ${
                          isSelected
                            ? 'border-teal-400 bg-teal-950/25 shadow-lg shadow-teal-950/20'
                            : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">
                              {preset.name}
                            </div>
                            <div className="mt-1 inline-flex items-center gap-1 rounded bg-slate-950 border border-slate-800 px-2 py-0.5 text-[10px] font-mono text-teal-300">
                              <span>{preset.badge}</span>
                            </div>
                          </div>
                          <span className="rounded-md bg-slate-950 px-2 py-0.5 text-[10px] font-mono text-slate-400 border border-slate-800 shrink-0">
                            {preset.payload.entities.length} Entities
                          </span>
                        </div>

                        <p className="mt-2 text-[11px] text-slate-400 leading-relaxed">
                          {preset.description}
                        </p>

                        <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <span className="text-[10px] font-mono text-slate-400 truncate">
                            Cluster: {preset.clusterName}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPresetId(preset.id);
                              handleIngestCatalogPreset(preset);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 px-3 py-1 text-[11px] font-bold text-slate-950 transition cursor-pointer shrink-0"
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

              {/* Right Column: Entity & Lineage Mapping Inspector */}
              <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-2">
                      <span>Apache Atlas Entity &amp; Lineage Inspector:</span>
                      <span className="text-teal-300 font-mono">{activePreset.clusterName}</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Automatic mapping from Apache Atlas Super-Types (`DataSet`, `Process`, `Infrastructure`) to PentaFlow 5-Layer AST
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleIngestCatalogPreset(activePreset)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-indigo-500 hover:from-teal-400 hover:to-indigo-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-md transition cursor-pointer"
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
                        {presetPreviewReport.sourceDatasets}
                      </div>
                      <div className="text-[10px] text-slate-400">L1 DataSet Inputs</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-amber-300">
                        {presetPreviewReport.processEntities}
                      </div>
                      <div className="text-[10px] text-slate-400">L2 Process Nodes</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-emerald-300">
                        {presetPreviewReport.sinkDatasets}
                      </div>
                      <div className="text-[10px] text-slate-400">L3 DataSet Outputs</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-teal-300">
                        {presetPreviewReport.lineageRelationsCount}
                      </div>
                      <div className="text-[10px] text-slate-400">Lineage Edges</div>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-center">
                      <div className="text-sm font-bold font-mono text-purple-300">
                        {presetPreviewReport.classificationsExtracted.length}
                      </div>
                      <div className="text-[10px] text-slate-400">Classifications</div>
                    </div>
                  </div>
                )}

                {/* Entity Table */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {presetPreviewReport?.resolvedEntities.map((ent) => (
                    <div
                      key={ent.guid}
                      className="rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-mono font-bold uppercase ${
                              ent.superType === 'Process'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : ent.superType === 'Infrastructure'
                                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                                : ent.pentaLayer === 'source'
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            }`}
                          >
                            {ent.superType} · {ent.typeName}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {ent.name}
                          </span>
                        </div>

                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          → PentaFlow <strong className="text-teal-300 uppercase">{ent.pentaLayer}</strong>
                        </span>
                      </div>

                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        qualifiedName: <span className="text-slate-300">{ent.qualifiedName}</span> · GUID:{' '}
                        <span className="text-slate-500">{ent.guid}</span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                        <div className="flex flex-wrap items-center gap-1">
                          {ent.classifications.map((cls) => (
                            <span
                              key={cls}
                              className="inline-flex items-center gap-1 rounded bg-purple-950/70 border border-purple-500/40 px-1.5 py-0.5 text-[9.5px] font-mono text-purple-200"
                            >
                              <Tag className="w-2.5 h-2.5 text-purple-400" />
                              <span>{cls}</span>
                            </span>
                          ))}
                        </div>

                        {ent.superType === 'Process' && (
                          <span className="text-[10px] font-mono text-amber-300">
                            Lineage: {ent.inputsCount} inputs → {ent.outputsCount} outputs
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: LIVE APACHE ATLAS REST API v2 CONNECTOR
             ================================================================= */}
          {activeTab === 'live-rest' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-teal-400" />
                    <span>Apache Atlas REST API v2 Endpoint</span>
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">
                    {serverEnvConfigured ? 'Env Configured' : 'Server Proxy Ready'}
                  </span>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Apache Atlas Server Base URL
                  </label>
                  <input
                    type="text"
                    value={atlasBaseUrl}
                    onChange={(e) => setAtlasBaseUrl(e.target.value)}
                    placeholder="http://localhost:21000"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-slate-100"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    REST API v2 Query Endpoint
                  </label>
                  <input
                    type="text"
                    value={atlasEndpoint}
                    onChange={(e) => setAtlasEndpoint(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-teal-300"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {[
                      {
                        label: 'Basic Search (DataSets)',
                        ep: '/api/atlas/v2/search/basic?typeName=DataSet&excludeDeletedEntities=true&limit=25',
                      },
                      {
                        label: 'Search Processes',
                        ep: '/api/atlas/v2/search/basic?typeName=Process&excludeDeletedEntities=true&limit=25',
                      },
                      {
                        label: 'Search PII Classification',
                        ep: '/api/atlas/v2/search/basic?classification=PII&excludeDeletedEntities=true&limit=25',
                      },
                      {
                        label: 'TypeDefs Headers',
                        ep: '/api/atlas/v2/types/typedefs/headers',
                      },
                      {
                        label: 'Glossary List',
                        ep: '/api/atlas/v2/glossary',
                      },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => setAtlasEndpoint(q.ep)}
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
                      <span>Authentication</span>
                    </span>
                    <div className="flex rounded bg-slate-950 p-0.5 border border-slate-800 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setAuthType('basic')}
                        className={`px-2 py-0.5 rounded cursor-pointer ${
                          authType === 'basic'
                            ? 'bg-teal-500 text-slate-950 font-bold'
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
                            ? 'bg-teal-500 text-slate-950 font-bold'
                            : 'text-slate-400'
                        }`}
                      >
                        Bearer / Knox Token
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
                        Bearer / Kerberos-SPNEGO JWT Token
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
                  disabled={isQueryingAtlas}
                  onClick={handleFetchFromLiveAtlas}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-400 py-2.5 px-4 text-xs font-bold text-slate-950 transition cursor-pointer disabled:opacity-50"
                >
                  {isQueryingAtlas ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isQueryingAtlas
                      ? 'Querying Apache Atlas REST v2...'
                      : 'Fetch Live Metadata via Server Proxy'}
                  </span>
                </button>
              </div>

              <div className="lg:col-span-7 flex flex-col rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Live Apache Atlas v2 JSON Response
                  </span>
                  {liveAtlasResponse && (
                    <button
                      type="button"
                      onClick={() =>
                        handleIngestRawJson(liveAtlasResponse, 'Live Apache Atlas Cluster Flow')
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1 text-xs font-bold text-white transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ingest Live Response into PentaFlow</span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={16}
                  value={
                    liveAtlasResponse ||
                    '// Click "Fetch Live Metadata via Server Proxy" to query your Apache Atlas instance.\n// Or switch to Tab 1 (Reference Catalogs) or Tab 3 (Paste / Upload JSON) for air-gapped ingestion.'
                  }
                  onChange={(e) => setLiveAtlasResponse(e.target.value)}
                  className="w-full flex-1 rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-teal-300 focus:outline-none focus:border-teal-500"
                  spellCheck={false}
                />
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 3: PASTE / UPLOAD APACHE ATLAS JSON OR KAFKA ATLAS_HOOK
             ================================================================= */}
          {activeTab === 'json-hook' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white">
                    Ingest Raw `AtlasEntitiesWithExtInfo`, `AtlasLineageInfo`, or Kafka `ATLAS_HOOK` Notification
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Supports bulk entity exports (`/api/atlas/v2/entity/bulk`), lineage graphs (`/api/atlas/v2/lineage/{'{guid}'}`), and `ENTITY_CREATE_V2` hook messages.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5 text-teal-400" />
                    <span>Upload Atlas .JSON</span>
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 transition cursor-pointer"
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
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3.5 font-mono text-xs text-emerald-300 focus:outline-none focus:border-teal-500"
                spellCheck={false}
              />
            </div>
          )}

          {/* =================================================================
              TAB 4: EXPORT & PUSH PENTAFLOW TO APACHE ATLAS
             ================================================================= */}
          {activeTab === 'export' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExportSubTab('entity-bulk')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'entity-bulk'
                        ? 'bg-teal-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    AtlasEntitiesWithExtInfo (`/entity/bulk`)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSubTab('typedefs')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'typedefs'
                        ? 'bg-teal-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    AtlasTypesDef (`/types/typedefs`)
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSubTab('kafka-hook')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'kafka-hook'
                        ? 'bg-teal-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    Kafka `ATLAS_HOOK` Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSubTab('lineage')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      exportSubTab === 'lineage'
                        ? 'bg-teal-500 text-slate-950 font-bold'
                        : 'bg-slate-950 text-slate-300 border border-slate-800'
                    }`}
                  >
                    Lineage Graph (`/lineage`)
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-slate-400">Cluster:</span>
                    <input
                      type="text"
                      value={clusterName}
                      onChange={(e) => setClusterName(e.target.value)}
                      className="rounded bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-teal-300 w-44"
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
                    <Download className="w-3.5 h-3.5 text-teal-400" />
                    <span>Download .JSON</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPushingToAtlas}
                    onClick={handlePushToLiveAtlas}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 px-3 py-1.5 text-xs font-bold text-slate-950 cursor-pointer disabled:opacity-50"
                    title={`POST directly to ${atlasBaseUrl}`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isPushingToAtlas ? 'Pushing...' : 'Push to Live Atlas'}</span>
                  </button>
                </div>
              </div>

              <textarea
                readOnly
                rows={18}
                value={activeExportJsonText}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 p-3.5 font-mono text-xs text-teal-300 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-5 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span>Apache Atlas Open Metadata &amp; Lineage Standard</span>
            <span>·</span>
            <span className="text-teal-400">
              {exportedAtlasBundle.entitiesWithExtInfo.entities.length} Active Workspace Entities Ready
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
