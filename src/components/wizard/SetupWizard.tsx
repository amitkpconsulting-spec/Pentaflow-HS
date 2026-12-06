import React, { useState, useMemo } from 'react';
import {
  AssessmentInputPayload,
  IngestionChannelData,
  LlmConfig,
  ThirdPartyProcessorEntry,
  TrustedAppDataSource,
} from '../../types/dfd';
import { AssessmentPreset } from '../../data/sampleAssessments';
import {
  deriveIngestionChannelFromPayload,
  syncIngestionChannelToPayload,
  evaluateStatutoryAuditRules,
  transformContextWithAiEngine,
  ingestContextWithAiOrDeterministic,
  INGESTION_CONTEXT_SCENARIOS,
  AiContextTransformMode,
} from '../../utils/ingestionChannelEngine';
import { saveWizardDraftToIndexedDb } from '../../utils/storage/indexedDbStore';
import {
  Shield,
  Sparkles,
  Database,
  Server,
  Lock,
  Globe,
  Cpu,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Save,
  Play,
  Layers,
  FileSpreadsheet,
  Wand2,
  Building2,
  Network,
  KeyRound,
  RefreshCw,
  GitBranch,
} from 'lucide-react';

export type WizardStepNumber = 1 | 2 | 3 | 4 | 5;

export const WIZARD_STEPS: {
  step: WizardStepNumber;
  shortLabel: string;
  title: string;
  subtitle: string;
}[] = [
  {
    step: 1,
    shortLabel: '1. System Scope',
    title: 'Step 1: System Scope & Flow Archetype',
    subtitle:
      'Establish architectural boundaries, target cloud/on-prem region, ingress perimeter (L5), and business criticality.',
  },
  {
    step: 2,
    shortLabel: '2. Data & AI Pipelines',
    title: 'Step 2: Data Sources, Pipeline & AI Logic',
    subtitle:
      'Define where data originates (L1 Sources) and how it is validated, masked, transformed, or inferenced (L2 Operations).',
  },
  {
    step: 3,
    shortLabel: '3. Trust & Security',
    title: 'Step 3: Storage, Sinks & Trust Zones',
    subtitle:
      'Configure data persistence repositories (L3 Sinks), encryption at rest, infrastructure substrate (L4), and network boundaries.',
  },
  {
    step: 4,
    shortLabel: '4. Governance & RoPA',
    title: 'Step 4: Governance, Statutory Mandates & Cross-Border',
    subtitle:
      'Bind DPDPA 2023 lawful basis, Section 9/16 gates, Third-Party Processor (TPRM) DPAs, and NIST SP 800-53 controls.',
  },
  {
    step: 5,
    shortLabel: '5. Interactive Flows',
    title: 'Step 5: Generated Interactive Flows & Multi-Lens Studio',
    subtitle:
      'Explore Logical Data Flow, IT Architecture, and Regulatory Impact lenses with real-time self-healing.',
  },
];

interface SetupWizardProps {
  currentStep: 1 | 2 | 3 | 4;
  onStepChange: (step: WizardStepNumber) => void;
  payload: AssessmentInputPayload;
  onUpdatePayload: (nextPayload: AssessmentInputPayload, triggerCompile?: boolean) => void;
  allFlows: AssessmentPreset[];
  onSelectPreset: (preset: AssessmentPreset) => void;
  onCompileAndLaunchCanvas: (finalPayload: AssessmentInputPayload) => void;
  llmConfig: LlmConfig;
  onOpenAtlasHub?: () => void;
  onOpenCollibraHub?: () => void;
}

const REGION_OPTIONS = [
  'India (ap-south-1 Mumbai)',
  'India (ap-south-2 Hyderabad DR)',
  'EU (eu-central-1 Frankfurt)',
  'US-East (us-east-1 N. Virginia)',
  'Singapore (ap-southeast-1)',
  'Sovereign Air-Gapped On-Premises Enclave',
];

const PROTOCOL_OPTIONS = [
  'mTLS 1.3 / REST',
  'gRPC / mTLS 1.3',
  'Kafka TLS / Avro',
  'CDC Debezium / TLS 1.3',
  'HL7v2 / FHIR R4 TLS',
  'DICOM TLS Stream',
  'HTTPS / OIDC Webhook',
  'Unencrypted HTTP (Legacy Violation)',
];

const NIST_BASELINE_CONTROLS = [
  { id: 'SC-7', label: 'SC-7 Boundary Protection (DMZ / Enclave Segmentation)' },
  { id: 'SC-8', label: 'SC-8 Transmission Confidentiality & Integrity (mTLS 1.3)' },
  { id: 'SC-28', label: 'SC-28 Protection of Information at Rest (AES-256-GCM / HSM)' },
  { id: 'SI-10', label: 'SI-10 Information Input Validation (Schema Gate)' },
  { id: 'PT-2', label: 'PT-2 Authority to Process PII (Sec 6 Consent / Sec 7)' },
  { id: 'CA-3', label: 'CA-3 System Interconnections (Cross-Border / Egress)' },
  { id: 'SA-9', label: 'SA-9 External System Services (Sec 8(2) TPRM DPA)' },
  { id: 'AU-9', label: 'AU-9 Protection of Audit Information (Immutable RoPA)' },
];

export const SetupWizard: React.FC<SetupWizardProps> = ({
  currentStep,
  onStepChange,
  payload,
  onUpdatePayload,
  allFlows,
  onSelectPreset,
  onCompileAndLaunchCanvas,
  llmConfig,
  onOpenAtlasHub,
  onOpenCollibraHub,
}) => {
  // Derive live 10-Dimension IngestionChannelData from payload
  const channel: IngestionChannelData = useMemo(
    () => deriveIngestionChannelFromPayload(payload),
    [payload]
  );

  // Local input states for adding items in Steps 1–4
  const [newPerimeterItem, setNewPerimeterItem] = useState('');
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceProtocol, setNewSourceProtocol] = useState('mTLS 1.3 / REST');
  const [newSourceCategory, setNewSourceCategory] =
    useState<TrustedAppDataSource['category']>('Web/Mobile App');
  const [newSourceTrusted, setNewSourceTrusted] = useState(true);

  const [newOperationName, setNewOperationName] = useState('');
  const [newSinkName, setNewSinkName] = useState('');
  const [newClusterName, setNewClusterName] = useState('');

  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorCountry, setNewVendorCountry] = useState('IN');
  const [newVendorPurpose, setNewVendorPurpose] = useState('Cloud Analytics & Telemetry');
  const [newVendorDpa, setNewVendorDpa] =
    useState<ThirdPartyProcessorEntry['contractStatus']>('Signed Sec 8(2) DPA');

  // AI Narrative Assistant state
  const [aiNarrative, setAiNarrative] = useState<string>(
    () =>
      channel.contextOfProcessing.businessPurpose ||
      payload.metadata?.notes ||
      INGESTION_CONTEXT_SCENARIOS[0].narrative
  );
  const [isAiBusy, setIsAiBusy] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    title: string;
    highlights: string[];
  } | null>(null);

  // Draft save status
  const [draftSavedBadge, setDraftSavedBadge] = useState<string | null>(null);

  // Selected NIST baseline controls state
  const [selectedNistControls, setSelectedNistControls] = useState<string[]>([
    'SC-7',
    'SC-8',
    'SC-28',
    'SI-10',
    'PT-2',
    'SA-9',
  ]);

  // Helper to commit an updated IngestionChannelData back into AssessmentInputPayload
  const commitChannelUpdate = (
    nextChannel: IngestionChannelData,
    metadataOverrides?: Partial<NonNullable<AssessmentInputPayload['metadata']>>
  ) => {
    const synced = syncIngestionChannelToPayload(nextChannel, payload);
    if (metadataOverrides && synced.metadata) {
      synced.metadata = {
        ...synced.metadata,
        ...metadataOverrides,
      };
    }
    onUpdatePayload(synced, false);
  };

  // Evaluate 4 statutory audit rules in real time
  const statutoryFindings = useMemo(
    () => evaluateStatutoryAuditRules(channel),
    [channel]
  );
  const passingRulesCount = statutoryFindings.filter((f) => f.status === 'COMPLIANT').length;

  // Canonical AST node/edge counts
  const astSummary = useMemo(() => {
    const synced = syncIngestionChannelToPayload(channel, payload);
    const nodes = synced.canonicalAst?.nodes || [];
    const edges = synced.canonicalAst?.edges || [];
    return {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      sources: nodes.filter((n) => n.layer === 'source').length,
      operations: nodes.filter((n) => n.layer === 'operation').length,
      sinks: nodes.filter((n) => n.layer === 'sink').length,
      enclaves: nodes.filter((n) => n.layer === 'perimeter' || n.layer === 'infra').length,
    };
  }, [channel, payload]);

  // Handle AI Rephrase / Polish / Expand
  const handleAiTransform = async (mode: AiContextTransformMode) => {
    setIsAiBusy(true);
    setAiFeedback(null);
    try {
      const result = await transformContextWithAiEngine(aiNarrative, mode, channel, {
        systemName: payload.metadata?.systemName,
        localEndpointUrl: llmConfig.endpointUrl,
        localModelName: llmConfig.modelName,
        localProvider: llmConfig.provider,
        autoSyncDimensions: true,
      });
      setAiNarrative(result.transformedNarrative);
      if (result.updatedChannel) {
        commitChannelUpdate(result.updatedChannel);
      }
      setAiFeedback({
        title: `AI ${mode.toUpperCase()} Complete (${result.engineUsed})`,
        highlights: result.highlights,
      });
    } finally {
      setIsAiBusy(false);
    }
  };

  // Handle AI Auto-Extract into Steps 1–4
  const handleAiExtractToWizard = async () => {
    setIsAiBusy(true);
    setAiFeedback(null);
    try {
      const res = await ingestContextWithAiOrDeterministic(
        aiNarrative,
        channel,
        payload.metadata?.systemName
      );
      commitChannelUpdate(res.channel);
      setAiFeedback({
        title: `Extracted & Synced to Steps 1–4 (${res.source})`,
        highlights: [res.summary],
      });
    } finally {
      setIsAiBusy(false);
    }
  };

  // Handle Save Draft to IndexedDB
  const handleSaveDraft = async () => {
    const synced = syncIngestionChannelToPayload(channel, payload);
    const ok = await saveWizardDraftToIndexedDb(currentStep, synced);
    const timeStr = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setDraftSavedBadge(ok ? `Saved to IndexedDB (${timeStr})` : `Saved locally (${timeStr})`);
    setTimeout(() => setDraftSavedBadge(null), 4000);
  };

  // Handle final compile & launch Step 5
  const handleLaunchStep5 = () => {
    const synced = syncIngestionChannelToPayload(channel, payload);
    onCompileAndLaunchCanvas(synced);
  };

  const activeStepMeta = WIZARD_STEPS.find((s) => s.step === currentStep) || WIZARD_STEPS[0];
  const nextStepMeta = WIZARD_STEPS.find((s) => s.step === ((currentStep + 1) as WizardStepNumber));

  return (
    <div className="flex flex-col flex-1 h-full blueprint-obsidian-grid bg-[#0D1117] text-[#F1F5F9] overflow-hidden">
      {/* Scrollable Main Wizard Area — Expands gracefully up to max-w-[1920px] on Ultrawide/Monitor */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 pb-32">
        <div className="max-w-[1920px] mx-auto py-6 sm:py-8 space-y-6">
          {/* Wizard Step Header Card + Live Canonical AST Telemetry */}
          <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 shadow-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1.5 text-[11px] font-mono text-[#94A3B8]">
                  <span className="text-[#FB923C] font-semibold">
                    Step {currentStep} of 5
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#86EFAC]">
                    Linear Input ➔ Non-Linear Exploration
                  </span>
                </div>
                <h2 className="text-lg font-bold tracking-tight text-[#F1F5F9]">
                  {activeStepMeta.title}
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5 max-w-2xl leading-relaxed">
                  {activeStepMeta.subtitle}
                </p>
              </div>

              {/* Right Quick Skip & Live AST Summary */}
              <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenAtlasHub && (
                    <button
                      type="button"
                      onClick={onOpenAtlasHub}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/50 text-xs font-bold text-teal-300 hover:text-white transition cursor-pointer shadow-xs"
                      title="Ingest Apache Atlas (github.com/apache/atlas) v2 Lineage, Classifications & Entities"
                    >
                      <GitBranch className="w-3.5 h-3.5 text-teal-400" />
                      <span>Apache Atlas Ingest</span>
                    </button>
                  )}
                  {onOpenCollibraHub && (
                    <button
                      type="button"
                      onClick={onOpenCollibraHub}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-bold text-emerald-300 hover:text-white transition cursor-pointer shadow-xs"
                      title="Ingest Collibra (github.com/collibra) Data Intelligence Operating Model, Protect Rules & Technical Lineage"
                    >
                      <Layers className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Collibra Ingest</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLaunchStep5}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FB923C] hover:bg-[#fdba74] text-xs font-bold text-[#0D1117] transition cursor-pointer shadow-xs"
                    title="Compile current configuration and jump directly to Step 5 Interactive Flow Canvas"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Skip to Flow (Compile Default)</span>
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#94A3B8]">
                  <span className="text-[#93C5FD] font-semibold">
                    {astSummary.totalNodes} AST Nodes
                  </span>
                  <span>·</span>
                  <span className="text-[#7DD3FC] font-semibold">
                    {astSummary.totalEdges} AST Edges
                  </span>
                  <span>·</span>
                  <span
                    className={
                      passingRulesCount === 4 ? 'text-[#86EFAC] font-semibold' : 'text-[#FDE047] font-semibold'
                    }
                  >
                    {passingRulesCount}/4 DPDPA Gates
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Responsive Architecture Telemetry Grid (2-Col on Tablet, 4-Col on Monitor/Ultrawide) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-3.5">
              <div className="text-xs text-[#94A3B8]">L1 Data Sources &amp; Ingress</div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-bold text-[#93C5FD]">
                  {channel.dataMovement.ingressChannels.length}
                </span>
                <span className="text-[11px] text-[#94A3B8] truncate max-w-[130px]">
                  {channel.dataMovement.transportProtocol}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-3.5">
              <div className="text-xs text-[#94A3B8]">L2 Operations &amp; AI Steps</div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-bold text-[#FDE047]">
                  {channel.dataUsage.processingActivities.length}
                </span>
                <span className="text-[11px] text-[#94A3B8]">
                  {channel.dataUsage.aiModelGovernance ? 'AI Governed' : 'Deterministic'}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-3.5">
              <div className="text-xs text-[#94A3B8]">L3 Sinks &amp; L4 Substrate</div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-bold text-[#86EFAC]">
                  {channel.dataStorage.repositories.length + channel.infrastructureComponent.hostingClusters.length}
                </span>
                <span className="text-[11px] text-[#94A3B8] truncate max-w-[130px]">
                  {channel.dataStorage.encryptionAtRest}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-3.5">
              <div className="text-xs text-[#94A3B8]">DPDPA 2023 Statutory Gates</div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-bold text-[#FB923C]">
                  {passingRulesCount}/4
                </span>
                <span className="text-[11px] text-[#86EFAC]">
                  Sec 6 · 8 · 9 · 16
                </span>
              </div>
            </div>
          </div>

          {/* =====================================================================
              STEP 1: SYSTEM SCOPE & FLOW ARCHETYPE
             ===================================================================== */}
          {currentStep === 1 && (
            <div className="space-y-6">
              {/* Starting Point: 1-Click Pre-built Archetypes */}
              <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Starting Point: Pre-Built Enterprise Archetypes
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    {allFlows.length} Templates Available
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Select a reference architecture to pre-populate all 4 wizard steps, or customize the fields below from scratch.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {allFlows.slice(0, 6).map((preset) => {
                    const isSelected =
                      payload.metadata?.assessmentId === preset.payload.metadata?.assessmentId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onSelectPreset(preset);
                          const nextCh = deriveIngestionChannelFromPayload(preset.payload);
                          setAiNarrative(
                            nextCh.contextOfProcessing.businessPurpose ||
                              preset.payload.metadata?.notes ||
                              preset.description
                          );
                        }}
                        className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                          isSelected
                            ? 'bg-[#21262D] border-[#FB923C] ring-1 ring-[#FB923C]/40'
                            : 'bg-[#0D1117]/80 border-[#30363D] hover:border-[#94A3B8]/50 hover:bg-[#21262D]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              {preset.badge}
                            </span>
                            {isSelected && (
                              <span className="text-[10px] font-mono font-bold text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Active
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-white line-clamp-1 mt-1">
                            {preset.name}
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                            {preset.description}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
                          <span>{preset.payload.source.length} Sources</span>
                          <span>·</span>
                          <span>{preset.payload.operations.length} Ops</span>
                          <span>·</span>
                          <span>{preset.payload.child.length} Sinks</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2-Column Grid: System Identity & Context + Business Criticality */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Card A: System Identity & Target Environment */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      System Identity &amp; Deployment Context
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        System / Pipeline Name
                      </label>
                      <input
                        type="text"
                        value={payload.metadata?.systemName || ''}
                        onChange={(e) =>
                          commitChannelUpdate(channel, { systemName: e.target.value })
                        }
                        placeholder="e.g., Core Digital Lending & KYC Pipeline"
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Environment
                        </label>
                        <select
                          value={payload.metadata?.environment || 'production'}
                          onChange={(e) =>
                            commitChannelUpdate(channel, {
                              environment: e.target.value as
                                | 'production'
                                | 'staging'
                                | 'air-gapped-enclave'
                                | 'hybrid-vpc',
                            })
                          }
                          className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                        >
                          <option value="production">Production</option>
                          <option value="staging">Staging / Pre-Prod</option>
                          <option value="hybrid-vpc">Hybrid Cloud VPC</option>
                          <option value="air-gapped-enclave">Air-Gapped Sandbox</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Industry Sector
                        </label>
                        <select
                          value={channel.contextOfProcessing.sector}
                          onChange={(e) =>
                            commitChannelUpdate({
                              ...channel,
                              contextOfProcessing: {
                                ...channel.contextOfProcessing,
                                sector: e.target.value as IngestionChannelData['contextOfProcessing']['sector'],
                              },
                            })
                          }
                          className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none font-mono"
                        >
                          <option value="SEC_FINTECH">SEC_FINTECH (BFSI)</option>
                          <option value="SEC_HEALTH">SEC_HEALTH (Clinical/EHR)</option>
                          <option value="SEC_RETAIL">SEC_RETAIL (E-Commerce)</option>
                          <option value="SEC_GOV">SEC_GOV (Public Sector)</option>
                          <option value="SEC_TECH">SEC_TECH (SaaS / AI)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Target Primary Cloud / Sovereign Region
                      </label>
                      <select
                        value={channel.dataStorage.primaryRegion}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataStorage: {
                              ...channel.dataStorage,
                              primaryRegion: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none font-mono"
                      >
                        {REGION_OPTIONS.map((reg) => (
                          <option key={reg} value={reg}>
                            {reg}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Card B: Business Process Classification & Criticality */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Classification &amp; Operational Criticality
                    </h3>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Data Classification
                        </label>
                        <select
                          value={payload.metadata?.classificationLevel || 'RESTRICTED_PII'}
                          onChange={(e) =>
                            commitChannelUpdate(channel, {
                              classificationLevel: e.target.value as
                                | 'PUBLIC'
                                | 'INTERNAL'
                                | 'CONFIDENTIAL'
                                | 'RESTRICTED_PII',
                            })
                          }
                          className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none font-mono"
                        >
                          <option value="RESTRICTED_PII">RESTRICTED_PII</option>
                          <option value="CONFIDENTIAL">CONFIDENTIAL</option>
                          <option value="INTERNAL">INTERNAL</option>
                          <option value="PUBLIC">PUBLIC</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Assessed Fiduciary Role
                        </label>
                        <select
                          value={channel.ropaMapping.assessedRole}
                          onChange={(e) =>
                            commitChannelUpdate({
                              ...channel,
                              ropaMapping: {
                                ...channel.ropaMapping,
                                assessedRole: e.target.value as IngestionChannelData['ropaMapping']['assessedRole'],
                              },
                            })
                          }
                          className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                        >
                          <option value="Significant Data Fiduciary">
                            Significant Data Fiduciary (SDF)
                          </option>
                          <option value="Data Fiduciary">Standard Data Fiduciary</option>
                          <option value="Data Processor">Data Processor</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Estimated Daily Volume
                        </label>
                        <input
                          type="text"
                          value={channel.ropaMapping.estimatedVolume}
                          onChange={(e) =>
                            commitChannelUpdate({
                              ...channel,
                              ropaMapping: {
                                ...channel.ropaMapping,
                                estimatedVolume: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Movement SLA Cadence
                        </label>
                        <select
                          value={channel.dataMovement.movementCadence}
                          onChange={(e) =>
                            commitChannelUpdate({
                              ...channel,
                              dataMovement: {
                                ...channel.dataMovement,
                                movementCadence: e.target.value as IngestionChannelData['dataMovement']['movementCadence'],
                              },
                            })
                          }
                          className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                        >
                          <option value="Real-time (<150ms)">Real-time (&lt;150ms)</option>
                          <option value="Streaming (<1s)">Streaming (&lt;1s)</option>
                          <option value="Micro-Batch (15m)">Micro-Batch (15m)</option>
                          <option value="Daily Batch (24h)">Daily Batch (24h)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Business Process Purpose Summary
                      </label>
                      <textarea
                        rows={2}
                        value={channel.contextOfProcessing.businessPurpose}
                        onChange={(e) => {
                          setAiNarrative(e.target.value);
                          commitChannelUpdate({
                            ...channel,
                            contextOfProcessing: {
                              ...channel.contextOfProcessing,
                              businessPurpose: e.target.value,
                            },
                          });
                        }}
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-slate-200 focus:border-[#FB923C] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Card C: Ingress Perimeter (Layer 5) */}
              <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Network className="w-4 h-4 text-purple-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Ingress Perimeter &amp; Security Enclaves (Layer 5)
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-purple-300">
                    {channel.infrastructureComponent.securityZones.length} Active Perimeter Zones
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    'DMZ Ingress & Cloud WAF Zone',
                    'API Gateway & OIDC mTLS 1.3 Termination',
                    'Edge CDN & DDoS Scrubbing Perimeter',
                    'Zero-Trust Service Mesh Subnet',
                    'PCI-DSS / HSM Restricted Vault Enclave',
                  ].map((presetZone) => {
                    const active =
                      channel.infrastructureComponent.securityZones.includes(presetZone);
                    return (
                      <button
                        key={presetZone}
                        type="button"
                        onClick={() => {
                          const zones = active
                            ? channel.infrastructureComponent.securityZones.filter(
                                (z) => z !== presetZone
                              )
                            : [...channel.infrastructureComponent.securityZones, presetZone];
                          commitChannelUpdate({
                            ...channel,
                            infrastructureComponent: {
                              ...channel.infrastructureComponent,
                              securityZones: zones,
                            },
                          });
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer flex items-center gap-1.5 ${
                          active
                            ? 'bg-purple-950/60 border-purple-500/60 text-purple-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            active ? 'bg-purple-400' : 'bg-slate-700'
                          }`}
                        />
                        <span>{presetZone}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Perimeter Zone Input */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPerimeterItem}
                    onChange={(e) => setNewPerimeterItem(e.target.value)}
                    placeholder="Add custom perimeter boundary (e.g., Cloudflare Zero-Trust Edge / Envoy mTLS Gateway)..."
                    className="flex-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPerimeterItem.trim()) return;
                      commitChannelUpdate({
                        ...channel,
                        infrastructureComponent: {
                          ...channel.infrastructureComponent,
                          securityZones: [
                            ...channel.infrastructureComponent.securityZones,
                            newPerimeterItem.trim(),
                          ],
                        },
                      });
                      setNewPerimeterItem('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Zone
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              STEP 2: DATA SOURCES, PIPELINE & AI LOGIC
             ===================================================================== */}
          {currentStep === 2 && (
            <div className="space-y-6">
              {/* AI Assistant Card: Free-text Narrative to Rephrase / Polish / Expand & Auto-Extract */}
              <div className="rounded-xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40 border border-indigo-500/40 p-5 space-y-3 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                      AI Context Assistant (Rephrase · Polish · Expand · Auto-Extract)
                    </h3>
                  </div>

                  {/* Quick Scenario Pills */}
                  <div className="flex items-center gap-1.5">
                    {INGESTION_CONTEXT_SCENARIOS.map((scen) => (
                      <button
                        key={scen.id}
                        type="button"
                        onClick={() => setAiNarrative(scen.narrative)}
                        className="px-2 py-0.5 rounded bg-slate-800/90 hover:bg-indigo-900/60 border border-slate-700 text-[10px] font-mono text-slate-300 hover:text-white transition cursor-pointer"
                      >
                        {scen.badge.split('·')[0].trim()}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={aiNarrative}
                  onChange={(e) => setAiNarrative(e.target.value)}
                  placeholder="Paste unstructured engineering notes or pipeline architecture description here..."
                  className="w-full rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:border-[#FB923C] focus:outline-none leading-relaxed"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isAiBusy}
                      onClick={() => handleAiTransform('rephrase')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 transition cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isAiBusy ? 'animate-spin' : ''}`} />
                      <span>Rephrase</span>
                    </button>
                    <button
                      type="button"
                      disabled={isAiBusy}
                      onClick={() => handleAiTransform('polish')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-purple-300 transition cursor-pointer disabled:opacity-50"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Polish (DPDPA + NIST)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isAiBusy}
                      onClick={() => handleAiTransform('expand')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-amber-300 transition cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Expand 10-Dim Spec</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isAiBusy}
                    onClick={handleAiExtractToWizard}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white shadow-sm transition cursor-pointer disabled:opacity-50"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>Auto-Extract Sources &amp; Pipeline</span>
                  </button>
                </div>

                {aiFeedback && (
                  <div className="rounded-lg bg-indigo-950/60 border border-indigo-500/40 px-3 py-2 text-[11px] text-indigo-200 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-white">{aiFeedback.title}</div>
                      <ul className="list-disc list-inside text-slate-300 mt-0.5 space-y-0.5">
                        {aiFeedback.highlights.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* 2-Column Grid: Sources Register (L1) + Processing & AI Logic (L2) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Sources Register (Layer 1) */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-indigo-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Sources Register (Layer 1 Ingress)
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-indigo-300">
                      {channel.dataMovement.ingressChannels.length} Ingress Channels
                    </span>
                  </div>

                  {/* Primary Ingress Protocol Selector */}
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Primary Ingress Protocol &amp; Transport Security
                    </label>
                    <select
                      value={channel.dataMovement.transitProtocols[0] || 'mTLS 1.3 / REST'}
                      onChange={(e) => {
                        const val = e.target.value;
                        const isEncrypted = !/unencrypted|http\b/i.test(val);
                        commitChannelUpdate({
                          ...channel,
                          dataMovement: {
                            ...channel.dataMovement,
                            transitProtocols: [val, ...channel.dataMovement.transitProtocols.slice(1)],
                            isEncryptedInTransit: isEncrypted,
                          },
                        });
                      }}
                      className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                    >
                      {PROTOCOL_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Active Sources List */}
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {channel.dataMovement.ingressChannels.map((src, idx) => (
                      <div
                        key={`${src}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{src}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {channel.dataMovement.transitProtocols[0] || 'mTLS 1.3 / REST'} ·{' '}
                            {channel.dataPrivacy.piiCategories.slice(0, 2).join(', ') || 'PII / Telemetry'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextSources = channel.dataMovement.ingressChannels.filter(
                              (_, i) => i !== idx
                            );
                            commitChannelUpdate({
                              ...channel,
                              dataMovement: {
                                ...channel.dataMovement,
                                ingressChannels: nextSources,
                              },
                            });
                          }}
                          className="p-1 rounded hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                          title="Remove Data Source"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add New Source Input */}
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newSourceName}
                        onChange={(e) => setNewSourceName(e.target.value)}
                        placeholder="New source (e.g., Mobile App Onboarding / Kafka Stream)..."
                        className="flex-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newSourceName.trim()) return;
                          const label = newSourceName.trim();
                          const nextApps: TrustedAppDataSource[] = [
                            ...channel.trustedAppsAndSources,
                            {
                              id: `APP-${channel.trustedAppsAndSources.length + 1}`,
                              name: label,
                              category: newSourceCategory,
                              location: 'India (ap-south-1)',
                              trusted: newSourceTrusted,
                              risk: newSourceTrusted ? 'LOW' : 'HIGH',
                            },
                          ];
                          commitChannelUpdate({
                            ...channel,
                            dataMovement: {
                              ...channel.dataMovement,
                              ingressChannels: [...channel.dataMovement.ingressChannels, label],
                              transitProtocols: [
                                newSourceProtocol,
                                ...channel.dataMovement.transitProtocols.filter(
                                  (p) => p !== newSourceProtocol
                                ),
                              ],
                            },
                            trustedAppsAndSources: nextApps,
                          });
                          setNewSourceName('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <select
                        value={newSourceProtocol}
                        onChange={(e) => setNewSourceProtocol(e.target.value)}
                        className="rounded bg-[#0D1117] border border-[#30363D] px-2 py-1 text-[11px] font-mono text-slate-300"
                      >
                        {PROTOCOL_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newSourceCategory}
                        onChange={(e) =>
                          setNewSourceCategory(
                            e.target.value as TrustedAppDataSource['category']
                          )
                        }
                        className="rounded bg-[#0D1117] border border-[#30363D] px-2 py-1 text-[11px] text-slate-300"
                      >
                        <option value="Web/Mobile App">Web/Mobile App</option>
                        <option value="API Gateway">API Gateway</option>
                        <option value="IoT/Edge">IoT / Edge</option>
                        <option value="Partner Feed">External Partner</option>
                      </select>
                      <label className="flex items-center gap-1 text-slate-400 cursor-pointer ml-auto">
                        <input
                          type="checkbox"
                          checked={newSourceTrusted}
                          onChange={(e) => setNewSourceTrusted(e.target.checked)}
                          className="rounded border-slate-700"
                        />
                        <span>Trusted</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Processing & AI Logic (Layer 2) */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-cyan-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Processing &amp; AI Logic (Layer 2 Operations)
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-cyan-300">
                      {channel.dataUsage.processingActivities.length} Active Gates
                    </span>
                  </div>

                  {/* Quick Toggle Gates: Schema Validation, PII Masking, AI Inference */}
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      {
                        label: 'Schema Validation Gate (JSON Schema / Avro / Protobuf · NIST SI-10)',
                        activity: 'Schema Validation & Contract Gate (JSON Schema / Avro)',
                      },
                      {
                        label: 'PII Masking & Format-Preserving Tokenization (DPDPA Sec 8(5))',
                        activity: 'PII Tokenization & Field-Level Masking Gate',
                      },
                      {
                        label: 'ELT dbt Pipeline & Data Quality Reconciliation (DAMA-DMBOK2)',
                        activity: 'ELT dbt Transformation & DQ Reconciliation',
                      },
                    ].map((gate) => {
                      const isEnabled = channel.dataUsage.processingActivities.some((a) =>
                        a.toLowerCase().includes(gate.activity.slice(0, 14).toLowerCase())
                      );
                      return (
                        <button
                          key={gate.activity}
                          type="button"
                          onClick={() => {
                            const nextOps = isEnabled
                              ? channel.dataUsage.processingActivities.filter(
                                  (a) =>
                                    !a
                                      .toLowerCase()
                                      .includes(gate.activity.slice(0, 14).toLowerCase())
                                )
                              : [...channel.dataUsage.processingActivities, gate.activity];
                            commitChannelUpdate({
                              ...channel,
                              dataUsage: {
                                ...channel.dataUsage,
                                processingActivities: nextOps,
                              },
                            });
                          }}
                          className={`text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between transition cursor-pointer ${
                            isEnabled
                              ? 'bg-cyan-950/40 border-cyan-500/50 text-cyan-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          <span className="font-medium">{gate.label}</span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                              isEnabled
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-500'
                            }`}
                          >
                            {isEnabled ? 'ACTIVE' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* AI / ML Model Governance Toggle */}
                  <div className="rounded-lg bg-[#0D1117] border border-[#30363D] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                        AI / ML Inference or LLM Scoring Step (ISO/IEC 42001)
                      </span>
                      <input
                        type="checkbox"
                        checked={channel.dataUsage.usesAiMlModels}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataUsage: {
                              ...channel.dataUsage,
                              usesAiMlModels: e.target.checked,
                            },
                          })
                        }
                        className="rounded border-slate-700"
                      />
                    </div>
                    {channel.dataUsage.usesAiMlModels && (
                      <input
                        type="text"
                        value={channel.dataUsage.aiModelDetails}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataUsage: {
                              ...channel.dataUsage,
                              aiModelDetails: e.target.value,
                            },
                          })
                        }
                        placeholder="e.g., Fraud & Credit Risk Scoring LLM (ISO 42001 Governed)"
                        className="w-full rounded bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-purple-200 font-mono focus:border-purple-500 focus:outline-none"
                      />
                    )}
                  </div>

                  {/* Active Operations List & Add Operation */}
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {channel.dataUsage.processingActivities.map((op, idx) => (
                      <div
                        key={`${op}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs"
                      >
                        <span className="text-slate-200 truncate">{op}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextOps = channel.dataUsage.processingActivities.filter(
                              (_, i) => i !== idx
                            );
                            commitChannelUpdate({
                              ...channel,
                              dataUsage: {
                                ...channel.dataUsage,
                                processingActivities: nextOps,
                              },
                            });
                          }}
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newOperationName}
                      onChange={(e) => setNewOperationName(e.target.value)}
                      placeholder="Add custom processing / ELT step..."
                      className="flex-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newOperationName.trim()) return;
                        commitChannelUpdate({
                          ...channel,
                          dataUsage: {
                            ...channel.dataUsage,
                            processingActivities: [
                              ...channel.dataUsage.processingActivities,
                              newOperationName.trim(),
                            ],
                          },
                        });
                        setNewOperationName('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              STEP 3: STORAGE, SINKS & TRUST ZONES
             ===================================================================== */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Data Sinks (Layer 3) */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Data Sinks &amp; Cryptographic At-Rest Posture (Layer 3)
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-300">
                      {channel.dataStorage.repositories.length} Repositories
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Encryption at Rest (SC-28)
                      </label>
                      <select
                        value={channel.dataStorage.encryptionAtRest}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataStorage: {
                              ...channel.dataStorage,
                              encryptionAtRest: e.target.value as IngestionChannelData['dataStorage']['encryptionAtRest'],
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                      >
                        <option value="AES-256-GCM + HSM">AES-256-GCM + HSM (FIPS-140-3)</option>
                        <option value="AES-256-GCM">AES-256-GCM</option>
                        <option value="KMS Managed">KMS Managed</option>
                        <option value="Unencrypted">Unencrypted (Sec 8(5) Violation)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Retention Policy (Sec 8(7))
                      </label>
                      <input
                        type="text"
                        value={channel.dataStorage.retentionSchedule}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataStorage: {
                              ...channel.dataStorage,
                              retentionSchedule: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Repositories List */}
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {channel.dataStorage.repositories.map((repo, idx) => (
                      <div
                        key={`${repo}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{repo}</div>
                          <div className="text-[10px] font-mono text-emerald-400">
                            {channel.dataStorage.encryptionAtRest} · {channel.dataStorage.retentionSchedule}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextRepos = channel.dataStorage.repositories.filter(
                              (_, i) => i !== idx
                            );
                            commitChannelUpdate({
                              ...channel,
                              dataStorage: {
                                ...channel.dataStorage,
                                repositories: nextRepos,
                              },
                            });
                          }}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Repository */}
                  <div className="flex gap-2 pt-2 border-t border-slate-800">
                    <input
                      type="text"
                      value={newSinkName}
                      onChange={(e) => setNewSinkName(e.target.value)}
                      placeholder="Add sink (e.g., Apache Iceberg Lakehouse / Immutable RoPA Ledger)..."
                      className="flex-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSinkName.trim()) return;
                        commitChannelUpdate({
                          ...channel,
                          dataStorage: {
                            ...channel.dataStorage,
                            repositories: [
                              ...channel.dataStorage.repositories,
                              newSinkName.trim(),
                            ],
                          },
                        });
                        setNewSinkName('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Sink
                    </button>
                  </div>
                </div>

                {/* Infrastructure Substrate (Layer 4) & Network Boundaries */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-amber-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Infrastructure Substrate (Layer 4) &amp; Trust Zones
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-amber-300">
                      {channel.infrastructureComponent.deploymentTopology}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Deployment Topology
                      </label>
                      <select
                        value={channel.infrastructureComponent.deploymentTopology}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            infrastructureComponent: {
                              ...channel.infrastructureComponent,
                              deploymentTopology: e.target.value as IngestionChannelData['infrastructureComponent']['deploymentTopology'],
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                      >
                        <option value="Cloud-Native">Cloud-Native (VPC + K8s)</option>
                        <option value="Hybrid Cloud">Hybrid Cloud</option>
                        <option value="On-Premises">On-Premises Data Center</option>
                        <option value="Air-Gapped Enclave">Air-Gapped Sovereign Enclave</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Backup &amp; DR Posture
                      </label>
                      <input
                        type="text"
                        value={channel.dataStorage.backupPosture}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataStorage: {
                              ...channel.dataStorage,
                              backupPosture: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Hosting Clusters List */}
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {channel.infrastructureComponent.hostingClusters.map((cl, idx) => (
                      <div
                        key={`${cl}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{cl}</div>
                          <div className="text-[10px] font-mono text-amber-300">
                            Trust Zone: {idx === 0 ? 'App Mesh Subnet' : 'Restricted HSM Vault'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextClusters =
                              channel.infrastructureComponent.hostingClusters.filter(
                                (_, i) => i !== idx
                              );
                            commitChannelUpdate({
                              ...channel,
                              infrastructureComponent: {
                                ...channel.infrastructureComponent,
                                hostingClusters: nextClusters,
                              },
                            });
                          }}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Substrate Cluster */}
                  <div className="flex gap-2 pt-2 border-t border-slate-800">
                    <input
                      type="text"
                      value={newClusterName}
                      onChange={(e) => setNewClusterName(e.target.value)}
                      placeholder="Add substrate (e.g., EKS Zero-Trust Service Mesh / KMS HSM Root)..."
                      className="flex-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newClusterName.trim()) return;
                        commitChannelUpdate({
                          ...channel,
                          infrastructureComponent: {
                            ...channel.infrastructureComponent,
                            hostingClusters: [
                              ...channel.infrastructureComponent.hostingClusters,
                              newClusterName.trim(),
                            ],
                          },
                        });
                        setNewClusterName('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              STEP 4: GOVERNANCE, STATUTORY MANDATES & CROSS-BORDER
             ===================================================================== */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* DPDPA 2023 Privacy Posture & Cross-Border Sovereignty */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      DPDPA 2023 Lawful Basis &amp; Cross-Border Posture
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Lawful Basis (Sec 4 / 6 / 7)
                      </label>
                      <select
                        value={channel.contextOfProcessing.lawfulBasis}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            contextOfProcessing: {
                              ...channel.contextOfProcessing,
                              lawfulBasis: e.target.value as IngestionChannelData['contextOfProcessing']['lawfulBasis'],
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                      >
                        <option value="Consent (Sec 6)">Consent Artifact (Sec 6)</option>
                        <option value="Legitimate Use (Sec 7)">Legitimate Use (Sec 7)</option>
                        <option value="Contractual Necessity">Contractual Necessity</option>
                        <option value="Legal Obligation">Legal Obligation</option>
                        <option value="None - Non-Compliant">None - Non-Compliant</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Consent Manager (Sec 6(7))
                      </label>
                      <input
                        type="text"
                        value={channel.dataPrivacy.consentManager}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            dataPrivacy: {
                              ...channel.dataPrivacy,
                              consentManager: e.target.value,
                            },
                          })
                        }
                        className="w-full rounded-lg bg-[#0D1117] border border-[#30363D] px-2.5 py-2 text-xs text-white font-mono focus:border-[#FB923C] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Section 9 Child / Minor (<18) Gate */}
                  <div className="rounded-lg bg-[#0D1117] border border-[#30363D] p-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Processes Children / Minor (&lt;18) Personal Data (DPDPA Sec 9)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Mandates Verifiable Parental Consent &amp; prohibits behavioral tracking (Sec 9(2)).
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={channel.contextOfProcessing.processesChildData}
                      onChange={(e) =>
                        commitChannelUpdate({
                          ...channel,
                          contextOfProcessing: {
                            ...channel.contextOfProcessing,
                            processesChildData: e.target.checked,
                          },
                          dataPrivacy: {
                            ...channel.dataPrivacy,
                            readinessGates: {
                              ...channel.dataPrivacy.readinessGates,
                              verifiableParentalConsent: e.target.checked ? 'Pass' : 'N/A',
                              childTrackingProhibition: 'Pass',
                            },
                          },
                        })
                      }
                      className="rounded border-slate-700"
                    />
                  </div>

                  {/* Section 16 Cross-Border Egress Gate */}
                  <div className="rounded-lg bg-[#0D1117] border border-[#30363D] p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-amber-400" />
                          Cross-Border Data Egress (DPDPA Sec 16)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Evaluate destination jurisdictions against sovereign negative-list rules.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={channel.crossBorderComponent.hasCrossBorderTransfer}
                        onChange={(e) =>
                          commitChannelUpdate({
                            ...channel,
                            crossBorderComponent: {
                              ...channel.crossBorderComponent,
                              hasCrossBorderTransfer: e.target.checked,
                            },
                          })
                        }
                        className="rounded border-slate-700"
                      />
                    </div>

                    {channel.crossBorderComponent.hasCrossBorderTransfer && (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                            Transfer Safeguard
                          </label>
                          <select
                            value={channel.crossBorderComponent.transferSafeguard}
                            onChange={(e) =>
                              commitChannelUpdate({
                                ...channel,
                                crossBorderComponent: {
                                  ...channel.crossBorderComponent,
                                  transferSafeguard: e.target.value as IngestionChannelData['crossBorderComponent']['transferSafeguard'],
                                },
                              })
                            }
                            className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1.5 text-xs text-white font-mono"
                          >
                            <option value="Sovereign Whitelist (Sec 16)">
                              Sovereign Whitelist (Sec 16)
                            </option>
                            <option value="Standard Contractual Clauses (SCC)">
                              Standard Contractual Clauses (SCC)
                            </option>
                            <option value="Adequacy Decision">Adequacy Decision</option>
                            <option value="Unverified Transfer">
                              Unverified Transfer (Violation)
                            </option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
                            Target Jurisdictions
                          </label>
                          <input
                            type="text"
                            value={channel.crossBorderComponent.destinationJurisdictions.join(', ')}
                            onChange={(e) =>
                              commitChannelUpdate({
                                ...channel,
                                crossBorderComponent: {
                                  ...channel.crossBorderComponent,
                                  destinationJurisdictions: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                },
                              })
                            }
                            placeholder="IN, EU, US, SG"
                            className="w-full rounded bg-slate-900 border border-slate-800 px-2 py-1.5 text-xs text-white font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Third-Party Processors (TPRM Register - Sec 8(2)) */}
                <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-indigo-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                        Third-Party Processors (TPRM · DPDPA Sec 8(2))
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-indigo-300">
                      {channel.thirdPartyInvolvement.processors.length} Vendors
                    </span>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {channel.thirdPartyInvolvement.processors.map((proc, idx) => (
                      <div
                        key={proc.id || idx}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-white truncate">
                              {proc.name}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                              {proc.destinationCountry}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {proc.purpose} ·{' '}
                            <span
                              className={
                                proc.contractStatus === 'Signed Sec 8(2) DPA'
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }
                            >
                              {proc.contractStatus}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextProcs = channel.thirdPartyInvolvement.processors.filter(
                              (_, i) => i !== idx
                            );
                            commitChannelUpdate({
                              ...channel,
                              thirdPartyInvolvement: {
                                hasThirdPartyProcessors: nextProcs.length > 0,
                                processors: nextProcs,
                              },
                            });
                          }}
                          className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add TPRM Processor */}
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newVendorName}
                        onChange={(e) => setNewVendorName(e.target.value)}
                        placeholder="Vendor name (e.g., Snowflake Cloud / Credit Bureau Processor)..."
                        className="flex-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-3 py-1.5 text-xs text-white focus:border-[#FB923C] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newVendorName.trim()) return;
                          const nextProcs: ThirdPartyProcessorEntry[] = [
                            ...channel.thirdPartyInvolvement.processors,
                            {
                              id: `TPRM-${channel.thirdPartyInvolvement.processors.length + 1}`,
                              name: newVendorName.trim(),
                              category: 'Analytics/AI',
                              purpose: newVendorPurpose,
                              destinationCountry: newVendorCountry,
                              contractStatus: newVendorDpa,
                            },
                          ];
                          commitChannelUpdate({
                            ...channel,
                            thirdPartyInvolvement: {
                              hasThirdPartyProcessors: true,
                              processors: nextProcs,
                            },
                          });
                          setNewVendorName('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Vendor
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={newVendorCountry}
                        onChange={(e) => setNewVendorCountry(e.target.value)}
                        placeholder="Country (IN/US/EU)"
                        className="rounded bg-[#0D1117] border border-[#30363D] px-2 py-1 text-[11px] font-mono text-slate-300"
                      />
                      <input
                        type="text"
                        value={newVendorPurpose}
                        onChange={(e) => setNewVendorPurpose(e.target.value)}
                        placeholder="Purpose"
                        className="rounded bg-[#0D1117] border border-[#30363D] px-2 py-1 text-[11px] text-slate-300"
                      />
                      <select
                        value={newVendorDpa}
                        onChange={(e) =>
                          setNewVendorDpa(
                            e.target.value as ThirdPartyProcessorEntry['contractStatus']
                          )
                        }
                        className="rounded bg-[#0D1117] border border-[#30363D] px-2 py-1 text-[11px] font-mono text-slate-300"
                      >
                        <option value="Signed Sec 8(2) DPA">Signed Sec 8(2) DPA</option>
                        <option value="Pending Review">Pending Review</option>
                        <option value="Missing DPA">Missing DPA</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Security Baseline (NIST SP 800-53 Rev 5) & Statutory Pre-Check */}
              <div className="rounded-xl bg-[#161B22] border border-[#30363D] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-cyan-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Target NIST SP 800-53 Rev 5 Baseline &amp; Automated Statutory Readiness Check
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-300">
                    {passingRulesCount}/4 Statutory Rules Passing
                  </span>
                </div>

                {/* NIST Control Checkboxes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                  {NIST_BASELINE_CONTROLS.map((ctrl) => {
                    const active = selectedNistControls.includes(ctrl.id);
                    return (
                      <button
                        key={ctrl.id}
                        type="button"
                        onClick={() =>
                          setSelectedNistControls((prev) =>
                            prev.includes(ctrl.id)
                              ? prev.filter((c) => c !== ctrl.id)
                              : [...prev, ctrl.id]
                          )
                        }
                        className={`text-left p-2.5 rounded-lg border text-[11px] transition cursor-pointer ${
                          active
                            ? 'bg-indigo-950/50 border-indigo-500/60 text-indigo-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-mono font-bold text-white">{ctrl.id}</div>
                        <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                          {ctrl.label.replace(`${ctrl.id} `, '')}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 4-Rule DPDPA Audit Readiness Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  {statutoryFindings.map((rule) => {
                    const isPass = rule.status === 'COMPLIANT';
                    return (
                      <div
                        key={rule.ruleId}
                        className={`rounded-lg border p-3 flex items-start gap-2.5 ${
                          isPass
                            ? 'bg-emerald-950/20 border-emerald-500/30'
                            : 'bg-rose-950/30 border-rose-500/40'
                        }`}
                      >
                        {isPass ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono font-bold text-slate-300">
                              {rule.ruleId}
                            </span>
                            <span className="text-xs font-bold text-white truncate">
                              {rule.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                            {rule.finding}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =====================================================================
          STICKY BOTTOM ACTION BAR (Steps 1–4)
         ===================================================================== */}
      <div className="h-16 shrink-0 border-t border-[#30363D] bg-[#161B22]/95 px-6 flex items-center justify-between z-20">
        {/* Left: Back Button */}
        <div className="flex items-center gap-3">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => onStepChange((currentStep - 1) as WizardStepNumber)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] text-xs font-semibold text-[#F1F5F9] transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <div className="text-xs text-[#94A3B8] font-mono">
              Step 1: Architectural Scope
            </div>
          )}

          {/* Save Draft to IndexedDB */}
          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] text-xs font-medium text-[#F1F5F9] transition cursor-pointer"
            title="Persist current Setup Wizard progress to browser IndexedDB"
          >
            <Save className="w-3.5 h-3.5 text-[#FB923C]" />
            <span>Save Draft to IndexedDB</span>
          </button>

          {draftSavedBadge && (
            <span className="text-[11px] font-mono text-[#86EFAC] flex items-center gap-1 animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {draftSavedBadge}
            </span>
          )}
        </div>

        {/* Center: Step Indicator */}
        <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-[#94A3B8]">
          <span className="text-[#F1F5F9] font-semibold">Step {currentStep} of 5</span>
          <span>·</span>
          <span>{activeStepMeta.shortLabel.replace(/^\d+\.\s*/, '')}</span>
        </div>

        {/* Right: Next Step or Compile & Launch Flow Canvas */}
        <div>
          {currentStep < 4 && nextStepMeta ? (
            <button
              type="button"
              onClick={() => onStepChange((currentStep + 1) as WizardStepNumber)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FB923C] hover:bg-[#FB923C]/90 text-xs font-bold text-[#0D1117] shadow-sm transition cursor-pointer"
            >
              <span>Next: {nextStepMeta.shortLabel.replace(/^\d+\.\s*/, '')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLaunchStep5}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FB923C] hover:bg-[#FB923C]/90 text-xs font-bold text-[#0D1117] shadow-md transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Compile &amp; Launch Flow Canvas</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
