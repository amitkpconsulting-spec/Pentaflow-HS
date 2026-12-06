/**
 * Enterprise Structured Descriptive Data Flow Diagram (DFD) Generator
 * Air-gapped React Flow v12+ Engine with Local LLM Integration
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  AssessmentInputPayload,
  CustomDfdNode,
  CustomDfdEdge,
  LlmConfig,
  StakeholderPersona,
} from './types/dfd';
import {
  callLocalLlmForDfd,
  DEFAULT_LLM_CONFIGS,
} from './services/localLlmService';
import { getLayoutedElements } from './utils/dagreLayout';
import {
  runDeterministicDqLinter,
  SourceDirectActionType,
} from './utils/dqGraphLinter';
import { ENTERPRISE_ASSESSMENT_PRESETS } from './data/sampleAssessments';
import {
  StructuredAssessmentForm,
  SourceLiveTelemetry,
} from './components/form/StructuredAssessmentForm';
import { StructuredDfdCanvas } from './components/canvas/StructuredDfdCanvas';
import {
  LayeringViewSwitcher,
  LayeringViewMode,
  TaxonomyLayerId,
  resolveNodeTaxonomyLayer,
} from './components/canvas/LayeringViewSwitcher';
import { LlmConfigModal } from './components/settings/LlmConfigModal';
import { FlowDirectoryModal } from './components/flows/FlowDirectoryModal';
import { CreateFlowModal } from './components/flows/CreateFlowModal';
import { DataGovernanceDashboard } from './components/governance/DataGovernanceDashboard';
import { ApacheAtlasModal } from './components/atlas/ApacheAtlasModal';
import { CollibraModal } from './components/collibra/CollibraModal';
import { AssessmentPreset } from './data/sampleAssessments';
import {
  getAllFlowTemplates,
  deleteCustomFlow,
  createNewFlowTemplate,
  initFlowStorageFromIndexedDb,
} from './utils/flowStorage';
import {
  SetupWizard,
  WIZARD_STEPS,
  WizardStepNumber,
} from './components/wizard/SetupWizard';
import { STAKEHOLDER_PERSONA_CONFIGS } from './components/canvas/FlowDisplayDropdown';
import { loadWizardDraftFromIndexedDb } from './utils/storage/indexedDbStore';
import {
  EcosystemThemeId,
  ECOSYSTEM_THEMES,
  useScreenAdaptation,
  EcosystemThemeSwitcher,
  LiveDeviceDetectionBeacon,
  MobileStickyThemeGlassBar,
  MobileAdaptationDrawer,
} from './components/theme/ThemeAndAdaptationEngine';

import {
  Shield,
  Layers,
  Sparkles,
  Sliders,
  Maximize2,
  Columns2,
  FileCode,
  HardDrive,
  Info,
  ExternalLink,
  Workflow,
  Plus,
  FolderOpen,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Settings2,
  Play,
  GitBranch,
} from 'lucide-react';

export default function App() {
  // Flow Directory state (combines built-in archetypes and local custom flows)
  const [allFlows, setAllFlows] = useState<AssessmentPreset[]>(() => getAllFlowTemplates());
  const [isFlowDirectoryOpen, setIsFlowDirectoryOpen] = useState(false);
  const [isCreateFlowOpen, setIsCreateFlowOpen] = useState(false);
  const [isAtlasHubOpen, setIsAtlasHubOpen] = useState(false);
  const [isCollibraHubOpen, setIsCollibraHubOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Initial enterprise assessment payload
  const [assessmentPayload, setAssessmentPayload] = useState<AssessmentInputPayload>(
    ENTERPRISE_ASSESSMENT_PRESETS[0].payload
  );

  // Local LLM Configuration state
  const [llmConfig, setLlmConfig] = useState<LlmConfig>(
    DEFAULT_LLM_CONFIGS.airgappedDeterministic
  );

  const [isLlmConfigOpen, setIsLlmConfigOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [wizardStep, setWizardStep] = useState<WizardStepNumber>(1);
  const [viewMode, setViewMode] = useState<'split' | 'canvas-only' | 'form-only' | 'governance'>(
    'canvas-only'
  );
  const [layeringViewMode, setLayeringViewMode] = useState<LayeringViewMode>('standard');
  const [activeTaxonomyLayer, setActiveTaxonomyLayer] = useState<TaxonomyLayerId>('all');
  const [stakeholderPersona, setStakeholderPersona] =
    useState<StakeholderPersona>('architect');

  // Ecosystem Theme State (Technoscope | Bharat | Hybrid) + Live Screen Adaptation
  const [ecosystemTheme, setEcosystemTheme] = useState<EcosystemThemeId>(() => {
    try {
      const saved = localStorage.getItem('pentaflow_ecosystem_theme') as EcosystemThemeId | null;
      if (saved && (saved === 'technoscope' || saved === 'bharat' || saved === 'hybrid')) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'technoscope';
  });
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const screenTelemetry = useScreenAdaptation();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', ecosystemTheme);
    document.body.setAttribute('data-theme', ecosystemTheme);
    try {
      localStorage.setItem('pentaflow_ecosystem_theme', ecosystemTheme);
    } catch {
      // ignore storage errors
    }
  }, [ecosystemTheme]);

  // React Flow graph state
  const [nodes, setNodes] = useState<CustomDfdNode[]>([]);
  const [edges, setEdges] = useState<CustomDfdEdge[]>([]);
  const [liveNodes, setLiveNodes] = useState<CustomDfdNode[]>([]);
  const [liveEdges, setLiveEdges] = useState<CustomDfdEdge[]>([]);
  const [lastGenerationSource, setLastGenerationSource] = useState<string>('Pre-loaded');
  const [focusedSourceLabel, setFocusedSourceLabel] = useState<string | null>(null);
  const [tracedSourceLabel, setTracedSourceLabel] = useState<string | null>(null);
  const [pendingSourceAction, setPendingSourceAction] = useState<{
    sourceLabel?: string;
    action: SourceDirectActionType | 'remediate-all';
  } | null>(null);

  const handleGraphStateChange = useCallback(
    (updatedNodes: CustomDfdNode[], updatedEdges: CustomDfdEdge[]) => {
      setLiveNodes(updatedNodes);
      setLiveEdges(updatedEdges);
    },
    []
  );

  // Compute node counts by taxonomy layer for the header Layering View switcher
  const nodeCountsByLayer = useMemo(() => {
    const activeNodes = liveNodes.length > 0 ? liveNodes : nodes;
    const counts: Record<TaxonomyLayerId, number> = {
      all: 0,
      perimeter: 0,
      source: 0,
      operation: 0,
      sink: 0,
      infra: 0,
    };
    activeNodes.forEach((n) => {
      if (n.type === 'group') return;
      counts.all += 1;
      const layer = resolveNodeTaxonomyLayer(n);
      counts[layer] = (counts[layer] || 0) + 1;
    });
    return counts;
  }, [liveNodes, nodes]);

  // Compute live Source telemetry map for StructuredAssessmentForm
  const sourceStatusMap = useMemo(() => {
    const activeNodes = liveNodes.length > 0 ? liveNodes : nodes;
    const activeEdges = liveEdges.length > 0 ? liveEdges : edges;
    const linted = runDeterministicDqLinter(activeNodes, activeEdges);
    const map: Record<string, SourceLiveTelemetry> = {};

    linted.nodes.forEach((n) => {
      if (n.type === 'sourceNode' || n.data.category === 'Source') {
        const dq = n.data.dataQuality;
        const hasCrit = dq?.rules?.some((r) => r.status === 'CRITICAL');
        const hasWarn = dq?.rules?.some((r) => r.status === 'WARN');
        const severity: 'CRITICAL' | 'WARNING' | 'COMPLIANT' = hasCrit
          ? 'CRITICAL'
          : hasWarn
          ? 'WARNING'
          : 'COMPLIANT';
        const hex =
          severity === 'CRITICAL'
            ? '#EF4444'
            : severity === 'WARNING'
            ? '#F59E0B'
            : '#10B981';
        const downstreamCount = linted.edges.filter((e) => e.source === n.id).length;

        map[n.data.label.toLowerCase()] = {
          nodeId: n.id,
          label: n.data.label,
          severity,
          hex,
          dqScore: dq?.score ?? 100,
          protocol: n.data.metadata?.protocol || 'HTTPS / REST',
          technology: n.data.metadata?.technology,
          classification: n.data.metadata?.dataClassification || 'INTERNAL',
          sla: n.data.metadata?.sla || dq?.slaLatency || 'Real-time (<500ms)',
          downstreamCount,
        };
      }
    });

    return map;
  }, [liveNodes, liveEdges, nodes, edges]);

  // Compile graph from any specific payload
  const compilePayloadToDfd = useCallback(
    async (targetPayload: AssessmentInputPayload, customBanner?: string) => {
      setIsGenerating(true);
      setStatusMessage(customBanner || 'Preparing 5-dimension enterprise flow payload...');

      try {
        const result = await callLocalLlmForDfd(
          targetPayload,
          llmConfig,
          (status) => setStatusMessage(status)
        );

        setStatusMessage('Applying Dagre hierarchical auto-layout...');

        const rawNodes = result.graph.nodes as CustomDfdNode[];
        const rawEdges = result.graph.edges as CustomDfdEdge[];
        const layouted = getLayoutedElements(rawNodes, rawEdges, { direction: 'LR' });

        setNodes(layouted.nodes);
        setEdges(layouted.edges);
        setLiveNodes(layouted.nodes);
        setLiveEdges(layouted.edges);
        setLastGenerationSource(
          result.source === 'llm'
            ? `Local LLM (${result.latencyMs}ms)`
            : `Air-Gapped Rule Engine (${result.latencyMs}ms)`
        );

        setStatusMessage('');
      } catch (err) {
        console.error('DFD generation error:', err);
        setStatusMessage(`Error: ${(err as Error).message}`);
      } finally {
        setIsGenerating(false);
      }
    },
    [llmConfig]
  );

  // Compile graph from current state payload
  const handleGenerateDfd = useCallback(async () => {
    await compilePayloadToDfd(assessmentPayload);
  }, [assessmentPayload, compilePayloadToDfd]);

  // Update payload from Ingestion Channel and optionally re-compile immediately
  const handleUpdatePayloadAndCompile = useCallback(
    (nextPayload: AssessmentInputPayload, triggerCompile?: boolean) => {
      setAssessmentPayload(nextPayload);
      if (triggerCompile) {
        compilePayloadToDfd(
          nextPayload,
          'Syncing Ingestion Channel base data to Data Flow Diagram...'
        );
      }
    },
    [compilePayloadToDfd]
  );

  const handleSelectPreset = useCallback(
    async (preset: (typeof ENTERPRISE_ASSESSMENT_PRESETS)[0]) => {
      setAssessmentPayload(preset.payload);
      await compilePayloadToDfd(preset.payload, `Compiling ${preset.name}...`);
    },
    [compilePayloadToDfd]
  );

  const handleFlowCreated = useCallback(
    (newFlow: AssessmentPreset) => {
      const updated = getAllFlowTemplates();
      setAllFlows(updated);
      handleSelectPreset(newFlow);
      setToastMessage(`✓ Added "${newFlow.name}" to Directory of Structured Descriptive Data Flows`);
      setTimeout(() => setToastMessage(null), 4000);
    },
    [handleSelectPreset]
  );

  const handleDeleteCustomFlow = useCallback((flowId: string) => {
    deleteCustomFlow(flowId);
    setAllFlows(getAllFlowTemplates());
    setToastMessage('Structured flow removed from Directory');
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const handleSaveCurrentAsTemplate = useCallback(() => {
    const name = assessmentPayload.metadata?.systemName || 'Custom Enterprise Flow';
    const newFlow = createNewFlowTemplate({
      name,
      badge: name.slice(0, 12),
      category: 'Custom Enterprise Flows',
      description: assessmentPayload.metadata?.notes || 'Custom structured descriptive data flow architecture.',
      initialPayload: assessmentPayload,
      cloneCurrent: true,
    });
    setAllFlows(getAllFlowTemplates());
    handleSelectPreset(newFlow);
    setToastMessage(`✓ Saved "${name}" into Directory of Structured Descriptive Data Flows`);
    setTimeout(() => setToastMessage(null), 4000);
  }, [assessmentPayload, handleSelectPreset]);

  // Initial compile and IndexedDB hydration on mount
  useEffect(() => {
    void initFlowStorageFromIndexedDb().then((hydratedFlows) => {
      setAllFlows(hydratedFlows);
    });
    void loadWizardDraftFromIndexedDb().then((draft) => {
      if (draft && draft.payload) {
        setAssessmentPayload(draft.payload);
      }
    });
    handleGenerateDfd();
  }, []);

  // Handle two-way sync from Canvas back to Form
  const handleSyncToForm = useCallback((extracted: Partial<AssessmentInputPayload>) => {
    setAssessmentPayload((prev) => ({
      ...prev,
      source: extracted.source?.length ? extracted.source : prev.source,
      child: extracted.child?.length ? extracted.child : prev.child,
      operations: extracted.operations?.length ? extracted.operations : prev.operations,
      infra: extracted.infra?.length ? extracted.infra : prev.infra,
      architecture: extracted.architecture?.length ? extracted.architecture : prev.architecture,
    }));
  }, []);

  // Redirect to Home (Default Workspace Page) when clicking Brand & Title in Header
  const handleNavigateHome = useCallback(() => {
    setWizardStep(1);
    setViewMode('canvas-only');
    setLayeringViewMode('standard');
    setActiveTaxonomyLayer('all');
    setIsFlowDirectoryOpen(false);
    setIsCreateFlowOpen(false);
    setIsLlmConfigOpen(false);
    setFocusedSourceLabel(null);
    setTracedSourceLabel(null);
    handleSelectPreset(ENTERPRISE_ASSESSMENT_PRESETS[0]);
  }, [handleSelectPreset]);

  // Compile wizard inputs and launch Step 5 Full-Screen Interactive Flow Canvas
  const handleCompileAndLaunchCanvas = useCallback(
    async (finalPayload: AssessmentInputPayload) => {
      setAssessmentPayload(finalPayload);
      setWizardStep(5);
      if (viewMode === 'governance') {
        setViewMode('canvas-only');
      }
      await compilePayloadToDfd(
        finalPayload,
        'Compiling Setup Wizard AST into Interactive Multi-Lens Flow Canvas...'
      );
    },
    [compilePayloadToDfd, viewMode]
  );

  return (
    <div
      className={`flex h-screen flex-col bg-[#0D1117] font-sans text-[#F1F5F9] overflow-hidden relative transition-all duration-200 ${
        screenTelemetry.isForced && screenTelemetry.forcedMode === 'Mobile'
          ? 'w-full max-w-[430px] mx-auto border-x border-[var(--sys-border-subtle)] shadow-2xl'
          : screenTelemetry.isForced && screenTelemetry.forcedMode === 'Tablet'
          ? 'w-full max-w-[860px] mx-auto border-x border-[var(--sys-border-subtle)] shadow-2xl'
          : 'w-screen'
      }`}
    >
      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-[#21262D] border border-[#FB923C]/60 px-4 py-2 text-xs font-semibold text-[#F1F5F9] shadow-xl shadow-black/60 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#86EFAC]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Enterprise App Header — Ecosystem Theme & Screen Adaptation */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] px-3 sm:px-4">
        {/* Brand & Title (Click redirects to Home / Default Workspace) */}
        <div
          role="button"
          tabIndex={0}
          onClick={handleNavigateHome}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleNavigateHome();
            }
          }}
          title="Return to Home (Default Workspace View)"
          className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group rounded-xl px-1.5 py-1 -ml-1.5 hover:bg-[var(--sys-bg-surface)] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sys-action-primary)] select-none min-w-0"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sys-bg-surface)] border border-[var(--sys-border-subtle)] shadow-sm group-hover:border-[var(--sys-action-primary)] transition">
            <Workflow className="w-5 h-5 text-[var(--sys-action-primary)]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="text-sm font-bold tracking-tight text-[var(--sys-text-primary)] flex items-center gap-1.5 truncate">
                <span className="text-[var(--sys-text-primary)] font-extrabold text-base tracking-tight group-hover:text-[var(--sys-action-primary)] transition">
                  PentaFlow
                </span>
                <span className="text-[var(--sys-border-subtle)] font-normal hidden md:inline">·</span>
                <span className="text-[var(--sys-text-secondary)] group-hover:text-[var(--sys-text-primary)] transition font-medium hidden md:inline truncate">
                  {ECOSYSTEM_THEMES[ecosystemTheme].label} Studio
                </span>
                <span className="text-[var(--sys-border-subtle)] hidden sm:inline">·</span>
                <span className="text-[10px] font-mono text-[var(--sys-action-primary)] hidden sm:inline">
                  DFD v2.1
                </span>
              </h1>
            </div>
            <p className="text-[11px] font-mono text-[var(--sys-text-secondary)] truncate hidden sm:block">
              L0 Perimeter · L1 Sources · L2 Operations · L3 Sinks · L4 Substrate
            </p>
          </div>
        </div>

        {/* Center Quick Flows Bar, Live Device Beacon & Directory Entry */}
        <div className="hidden md:flex items-center gap-1.5 lg:gap-2 bg-[var(--sys-bg-surface)] border border-[var(--sys-border-subtle)] rounded-xl px-2 lg:px-3 py-1 shadow-md">
          {/* "+ New Flow" Action Button */}
          <button
            type="button"
            onClick={() => setIsCreateFlowOpen(true)}
            className="flex items-center gap-1.5 px-2.5 lg:px-3 py-1 rounded-lg text-xs font-bold bg-[var(--sys-action-primary)] hover:bg-[var(--sys-action-primary-hover)] text-[#06101e] shadow-xs transition-all active:scale-95 cursor-pointer"
            title="Create a new Structured Descriptive Data Flow to add to Directory"
          >
            <Plus className="w-3.5 h-3.5 text-[#06101e] stroke-[2.5]" />
            <span className="tracking-tight whitespace-nowrap hidden lg:inline">Create New Flow</span>
            <span className="tracking-tight whitespace-nowrap lg:hidden">New</span>
          </button>

          {/* "Directory / Templates" Catalog Button */}
          <button
            type="button"
            onClick={() => setIsFlowDirectoryOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--sys-bg-elevated)] hover:opacity-90 text-[var(--sys-text-primary)] border border-[var(--sys-border-subtle)] transition cursor-pointer group"
            title="Browse Directory of Structured Descriptive Data Flows / Templates"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[var(--sys-action-primary)] transition-colors" />
            <span className="hidden xl:inline font-medium">Flow Directory</span>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-[var(--sys-bg-canvas)] text-[var(--sys-action-primary)] border border-[var(--sys-border-subtle)]">
              {allFlows.length}
            </span>
          </button>

          {/* Apache Atlas (github.com/apache/atlas) Integration & Ingestion Hub Button */}
          <button
            type="button"
            onClick={() => setIsAtlasHubOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-teal-950/80 hover:bg-teal-900 text-teal-300 border border-teal-500/40 transition cursor-pointer"
            title="Open Apache Atlas (https://github.com/apache/atlas) v2 Lineage, REST API & Hook Ingestion Hub"
          >
            <GitBranch className="w-3.5 h-3.5 text-teal-400" />
            <span className="hidden xl:inline">Apache Atlas</span>
            <span className="xl:hidden">Atlas</span>
          </button>

          {/* Collibra (github.com/collibra) Data Intelligence Cloud Integration & Ingestion Hub Button */}
          <button
            type="button"
            onClick={() => setIsCollibraHubOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/40 transition cursor-pointer"
            title="Open Collibra (https://github.com/collibra) Data Intelligence Cloud Operating Model, Protect & Lineage Ingestion Hub"
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>Collibra</span>
          </button>

          {/* Save Workspace Quick Action */}
          <button
            type="button"
            onClick={handleSaveCurrentAsTemplate}
            className="p-1 rounded-lg text-[var(--sys-text-secondary)] hover:text-[var(--sys-action-primary)] hover:bg-[var(--sys-bg-elevated)] transition cursor-pointer"
            title="Save current workspace as a template in Directory"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Action Bar: Ecosystem Theme Switcher (`TS` · `BH` · `HY` + Screen Adaptiveness) + Layering + Governance */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Ecosystem Theme Preset Switcher + Nested Screen Adaptiveness (Auto & Force Override) */}
          <div className="hidden sm:block">
            <EcosystemThemeSwitcher
              activeTheme={ecosystemTheme}
              onSelectTheme={setEcosystemTheme}
              telemetry={screenTelemetry}
              compact={screenTelemetry.isTablet}
            />
          </div>

          {/* Taxonomy Layering View Switcher (Desktop) */}
          <div className="hidden lg:block">
            <LayeringViewSwitcher
              mode={layeringViewMode}
              viewMode={layeringViewMode}
              onChangeMode={(nextMode) => {
                setLayeringViewMode(nextMode);
                setWizardStep(5);
                if (viewMode === 'governance') setViewMode('canvas-only');
              }}
              onChangeViewMode={(nextMode) => {
                setLayeringViewMode(nextMode);
                setWizardStep(5);
                if (viewMode === 'governance') setViewMode('canvas-only');
              }}
              activeLayerFilter={activeTaxonomyLayer}
              onChangeLayerFilter={(layer) => {
                setActiveTaxonomyLayer(layer);
                setWizardStep(5);
                if (viewMode === 'governance') setViewMode('canvas-only');
              }}
              nodeCountsByLayer={nodeCountsByLayer}
              compact
            />
          </div>

          {/* Active Model / Engine Badge */}
          <button
            type="button"
            onClick={() => setIsLlmConfigOpen(true)}
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--sys-bg-surface)] hover:bg-[var(--sys-bg-elevated)] border border-[var(--sys-border-subtle)] text-xs text-[var(--sys-text-primary)] transition cursor-pointer"
            title="Configure Local LLM inference endpoint"
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--sys-action-primary)]" />
            <span className="font-mono text-[11px] font-medium text-[var(--sys-text-secondary)]">
              {llmConfig.provider === 'airgapped-deterministic'
                ? 'Air-Gapped'
                : llmConfig.provider}
            </span>
          </button>

          {/* View Mode & Data Governance Dashboard Switcher */}
          <div className="flex items-center rounded-lg bg-[var(--sys-bg-surface)] border border-[var(--sys-border-subtle)] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => {
                setWizardStep(5);
                setViewMode('split');
              }}
              className={`hidden sm:inline-flex p-1.5 rounded-md transition cursor-pointer ${
                wizardStep === 5 && viewMode === 'split'
                  ? 'bg-[var(--sys-action-primary)] text-[#06101e]'
                  : 'text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)]'
              }`}
              title="Split View (Form + Canvas)"
            >
              <Columns2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setWizardStep(5);
                setViewMode('canvas-only');
              }}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                wizardStep === 5 && viewMode === 'canvas-only'
                  ? 'bg-[var(--sys-action-primary)] text-[#06101e]'
                  : 'text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)]'
              }`}
              title="Full Canvas View (Step 5)"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setViewMode((prev) => (prev === 'governance' ? 'canvas-only' : 'governance'))
              }
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                viewMode === 'governance'
                  ? 'bg-[var(--sys-action-primary)] text-[#06101e] font-bold shadow-xs'
                  : 'text-[var(--sys-action-primary)] hover:bg-[var(--sys-bg-elevated)] hover:text-[var(--sys-text-primary)]'
              }`}
              title="Data Governance Dashboard: Aggregated DAMA-DMBOK2 Radar Chart across all active flows"
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap hidden md:inline">Data Governance</span>
            </button>
          </div>

          {/* Tablet / Mobile Drawer Trigger (Also visible when Forced Mobile or Forced Tablet is active) */}
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            className={`${
              screenTelemetry.isMobile || screenTelemetry.isTablet
                ? 'inline-flex'
                : 'lg:hidden inline-flex'
            } items-center justify-center p-2 rounded-lg border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-surface)] text-[var(--sys-text-primary)] hover:bg-[var(--sys-bg-elevated)] cursor-pointer`}
            title="Open Adaptive Workspace Controls"
          >
            <Sliders className="w-4 h-4 text-[var(--sys-action-primary)]" />
          </button>
        </div>
      </header>

      {/* =====================================================================
          5-STEP SETUP WIZARD NAVIGATION BAR ("Linear Input, Non-Linear Exploration")
         ===================================================================== */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-[#30363D] bg-[#161B22] px-4 select-none">
        {/* Stepper Breadcrumbs: Steps 1 to 5 */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
          {WIZARD_STEPS.map((item, idx) => {
            const isCurrent = viewMode !== 'governance' && wizardStep === item.step;
            const isCompleted = wizardStep > item.step;
            return (
              <React.Fragment key={item.step}>
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode === 'governance') {
                      setViewMode('canvas-only');
                    }
                    if (item.step === 5) {
                      handleCompileAndLaunchCanvas(assessmentPayload);
                    } else {
                      setWizardStep(item.step);
                    }
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    isCurrent
                      ? 'bg-[#FB923C] text-[#0D1117] font-bold shadow-xs'
                      : isCompleted
                      ? 'bg-[#21262D] text-[#86EFAC] hover:text-[#F1F5F9] border border-[#86EFAC]/30'
                      : 'text-[#94A3B8] hover:bg-[#21262D] hover:text-[#F1F5F9]'
                  }`}
                  title={item.title}
                >
                  {isCompleted && !isCurrent ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#86EFAC] shrink-0" />
                  ) : (
                    <span
                      className={`w-4 h-4 rounded-full text-[10px] font-mono flex items-center justify-center ${
                        isCurrent
                          ? 'bg-[#0D1117]/20 text-[#0D1117] font-bold'
                          : 'bg-[#0D1117] text-[#94A3B8]'
                      }`}
                    >
                      {item.step}
                    </span>
                  )}
                  <span>{item.shortLabel.replace(/^\d+\.\s*/, '')}</span>
                </button>
                {idx < WIZARD_STEPS.length - 1 && (
                  <ChevronRight className="w-3.5 h-3.5 text-[#30363D] shrink-0" />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Right Contextual Wizard / Canvas Controls & Stakeholder View Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Stakeholder View Persona Selector */}
          <div className="hidden lg:flex items-center gap-1 rounded-lg bg-[#0D1117] border border-[#30363D] px-2 py-0.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
              Stakeholder View:
            </span>
            <select
              value={stakeholderPersona}
              onChange={(e) =>
                setStakeholderPersona(e.target.value as StakeholderPersona)
              }
              className="bg-transparent text-xs font-semibold text-[#FDE047] focus:outline-none cursor-pointer py-0.5"
              title="Adjust node information density based on stakeholder persona"
            >
              {(Object.keys(STAKEHOLDER_PERSONA_CONFIGS) as StakeholderPersona[]).map(
                (key) => (
                  <option key={key} value={key} className="bg-[#161B22] text-[#F1F5F9]">
                    {STAKEHOLDER_PERSONA_CONFIGS[key].label}
                  </option>
                )
              )}
            </select>
          </div>

          {wizardStep === 5 ? (
            <>
              <button
                type="button"
                onClick={() => setWizardStep(1)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#21262D] hover:bg-[#30363D] border border-[#30363D] text-xs font-semibold text-[#FB923C] hover:text-[#F1F5F9] transition cursor-pointer"
                title="Step back into the Setup Wizard (Steps 1–4) without losing pinned node coordinates"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>⚙ Modify Inputs (Wizard)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === 'split' ? 'canvas-only' : 'split'))
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0D1117] hover:bg-[#21262D] border border-[#30363D] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer"
                title="Toggle Side-by-Side Specification Inspector on Step 5"
              >
                <Columns2 className="w-3.5 h-3.5 text-[#7DD3FC]" />
                <span className="hidden md:inline">
                  {viewMode === 'split' ? 'Hide Side Form' : 'Split Inspector'}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleCompileAndLaunchCanvas(assessmentPayload)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#FB923C] hover:bg-[#fdba74] text-[#0D1117] text-xs font-bold transition cursor-pointer"
              title="Compile current configuration and jump straight to Step 5 Interactive Flow Canvas"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Skip to Flow (Step 5)</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Body */}
      <div className="flex flex-1 overflow-hidden">
        {viewMode === 'governance' ? (
          <DataGovernanceDashboard
            allFlows={allFlows}
            activePayload={assessmentPayload}
            liveNodes={liveNodes.length > 0 ? liveNodes : nodes}
            liveEdges={liveEdges.length > 0 ? liveEdges : edges}
            onSelectFlowAndOpenCanvas={(preset) => {
              handleSelectPreset(preset);
              setWizardStep(5);
              setViewMode('canvas-only');
            }}
            onRemediateActiveFlowOnCanvas={() => {
              if (liveNodes.length > 0) setNodes(liveNodes);
              if (liveEdges.length > 0) setEdges(liveEdges);
              setWizardStep(5);
              setViewMode('canvas-only');
              setTimeout(() => {
                setPendingSourceAction({ action: 'remediate-all' });
              }, 120);
            }}
            onReturnToCanvas={() => {
              if (liveNodes.length > 0) setNodes(liveNodes);
              if (liveEdges.length > 0) setEdges(liveEdges);
              setWizardStep(5);
              setViewMode('canvas-only');
            }}
            onUpdateActiveNodes={(updatedNodes, toastBanner) => {
              setNodes(updatedNodes);
              setLiveNodes(updatedNodes);
              if (toastBanner) {
                setToastMessage(toastBanner);
                setTimeout(() => setToastMessage(null), 4000);
              }
            }}
            onInspectNodeOnCanvas={(nodeLabel) => {
              if (liveNodes.length > 0) setNodes(liveNodes);
              if (liveEdges.length > 0) setEdges(liveEdges);
              setWizardStep(5);
              setViewMode('canvas-only');
              setTimeout(() => {
                setFocusedSourceLabel(nodeLabel);
              }, 150);
            }}
          />
        ) : wizardStep < 5 ? (
          <SetupWizard
            currentStep={wizardStep as 1 | 2 | 3 | 4}
            onStepChange={setWizardStep}
            payload={assessmentPayload}
            onUpdatePayload={handleUpdatePayloadAndCompile}
            allFlows={allFlows}
            onSelectPreset={handleSelectPreset}
            onCompileAndLaunchCanvas={handleCompileAndLaunchCanvas}
            llmConfig={llmConfig}
            onOpenAtlasHub={() => setIsAtlasHubOpen(true)}
            onOpenCollibraHub={() => setIsCollibraHubOpen(true)}
          />
        ) : (
          <>
            {/* Left: Structured Assessment Form Section (when Split View is toggled on Step 5) */}
            {viewMode !== 'canvas-only' && (
              <div
                className={`h-full ${
                  viewMode === 'form-only'
                    ? 'w-full'
                    : 'w-[420px] lg:w-[460px] xl:w-[490px] shrink-0'
                }`}
              >
                <StructuredAssessmentForm
                  payload={assessmentPayload}
                  onChange={setAssessmentPayload}
                  onGenerate={handleGenerateDfd}
                  onUpdatePayloadAndCompile={handleUpdatePayloadAndCompile}
                  onSelectPreset={handleSelectPreset}
                  isGenerating={isGenerating}
                  statusMessage={statusMessage}
                  llmConfig={llmConfig}
                  onOpenLlmConfig={() => setIsLlmConfigOpen(true)}
                  onOpenAtlasHub={() => setIsAtlasHubOpen(true)}
                  onOpenCollibraHub={() => setIsCollibraHubOpen(true)}
                  onFocusSource={(sourceLabel) => setFocusedSourceLabel(sourceLabel)}
                  onTraceSource={(sourceLabel) =>
                    setTracedSourceLabel((prev) =>
                      prev && prev.toLowerCase() === sourceLabel.toLowerCase() ? null : sourceLabel
                    )
                  }
                  activeTracedSourceLabel={tracedSourceLabel}
                  onExecuteSourceActionByLabel={(sourceLabel, action) =>
                    setPendingSourceAction({ sourceLabel, action })
                  }
                  onRemediateAllSources={() =>
                    setPendingSourceAction({ action: 'remediate-all' })
                  }
                  sourceStatusMap={sourceStatusMap}
                />
              </div>
            )}

            {/* Right: @xyflow/react Interactive DFD Canvas */}
            {viewMode !== 'form-only' && (
              <div className="flex-1 h-full relative">
                <StructuredDfdCanvas
                  initialNodes={nodes}
                  initialEdges={edges}
                  onSyncToForm={handleSyncToForm}
                  systemName={assessmentPayload.metadata?.systemName}
                  focusedSourceLabel={focusedSourceLabel}
                  onClearFocusedSource={() => setFocusedSourceLabel(null)}
                  tracedSourceLabel={tracedSourceLabel}
                  onChangeTracedSource={(label) => setTracedSourceLabel(label)}
                  pendingSourceAction={pendingSourceAction}
                  onClearPendingSourceAction={() => setPendingSourceAction(null)}
                  onGraphStateChange={handleGraphStateChange}
                  assessmentPayload={assessmentPayload}
                  layeringViewMode={layeringViewMode}
                  onChangeLayeringViewMode={setLayeringViewMode}
                  activeTaxonomyLayer={activeTaxonomyLayer}
                  onChangeActiveTaxonomyLayer={setActiveTaxonomyLayer}
                  stakeholderPersona={stakeholderPersona}
                  onChangeStakeholderPersona={setStakeholderPersona}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Application Footer Note */}
      <footer className="h-7 shrink-0 px-4 border-t border-[#30363D] bg-[#0D1117] flex items-center justify-between text-[11px] font-mono text-[#94A3B8] select-none z-10">
        <div className="flex items-center gap-2">
          <span className="font-bold text-[#F1F5F9]">PentaFlow</span>
          <span className="text-[#30363D]">·</span>
          <span className="text-[#94A3B8] hidden sm:inline">Blueprint Obsidian 5-Layer Architecture &amp; DQ DAMA Studio</span>
          <span className="text-[#30363D] hidden sm:inline">·</span>
          <a
            href="https://github.com/amitkpconsulting-spec/pentaflow"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#94A3B8] hover:text-[#F1F5F9] inline-flex items-center gap-1 hover:underline transition"
          >
            <span>github.com/amitkpconsulting-spec/pentaflow</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-70" />
          </a>
        </div>

        <div className="flex items-center gap-1.5 text-[#94A3B8]">
          <span>Advisory &amp; Developer Contact:</span>
          <a
            href="https://www.technoscope.co.in"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#FB923C] hover:text-[#FDE68A] font-semibold inline-flex items-center gap-1 hover:underline transition"
          >
            <span>www.technoscope.co.in</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </footer>

      {/* Local LLM Settings Modal */}
      <LlmConfigModal
        isOpen={isLlmConfigOpen}
        onClose={() => setIsLlmConfigOpen(false)}
        config={llmConfig}
        onSave={(newConfig) => setLlmConfig(newConfig)}
      />

      {/* Create New Flow Modal */}
      <CreateFlowModal
        isOpen={isCreateFlowOpen}
        onClose={() => setIsCreateFlowOpen(false)}
        onFlowCreated={handleFlowCreated}
        currentPayload={assessmentPayload}
      />

      {/* Directory of Data Flows / Templates Modal */}
      <FlowDirectoryModal
        isOpen={isFlowDirectoryOpen}
        onClose={() => setIsFlowDirectoryOpen(false)}
        allFlows={allFlows}
        activeFlowId={assessmentPayload.metadata?.assessmentId}
        onSelectFlow={handleSelectPreset}
        onOpenCreateModal={() => setIsCreateFlowOpen(true)}
        onSaveCurrentAsTemplate={handleSaveCurrentAsTemplate}
        onDeleteCustomFlow={handleDeleteCustomFlow}
      />

      {/* Apache Atlas (https://github.com/apache/atlas) Integration & Ingestion Hub Modal */}
      <ApacheAtlasModal
        isOpen={isAtlasHubOpen}
        onClose={() => setIsAtlasHubOpen(false)}
        payload={assessmentPayload}
        liveNodes={liveNodes.length > 0 ? liveNodes : nodes}
        liveEdges={liveEdges.length > 0 ? liveEdges : edges}
        onIngestAtlasPayload={(nextPayload, report) => {
          setAssessmentPayload(nextPayload);
          setWizardStep(5);
          if (viewMode === 'governance') {
            setViewMode('canvas-only');
          }
          void compilePayloadToDfd(
            nextPayload,
            `Compiling Apache Atlas v2 Lineage (${report.totalEntities} entities, ${report.lineageRelationsCount} edges)...`
          );
          setToastMessage(`✓ ${report.summary}`);
          setTimeout(() => setToastMessage(null), 5000);
        }}
      />

      {/* Collibra (https://github.com/collibra) Data Intelligence Cloud Integration & Ingestion Hub Modal */}
      <CollibraModal
        isOpen={isCollibraHubOpen}
        onClose={() => setIsCollibraHubOpen(false)}
        payload={assessmentPayload}
        liveNodes={liveNodes.length > 0 ? liveNodes : nodes}
        liveEdges={liveEdges.length > 0 ? liveEdges : edges}
        onIngestCollibraPayload={(nextPayload, report) => {
          setAssessmentPayload(nextPayload);
          setWizardStep(5);
          if (viewMode === 'governance') {
            setViewMode('canvas-only');
          }
          void compilePayloadToDfd(
            nextPayload,
            `Compiling Collibra Data Intelligence Lineage (${report.totalAssets} assets, ${report.lineageRelationsCount} relations)...`
          );
          setToastMessage(`✓ ${report.summary}`);
          setTimeout(() => setToastMessage(null), 5000);
        }}
      />

      {/* Mobile Sticky Bottom Glass Bar (<640px or Forced Mobile) for Technoscope / Bharat / Hybrid switching */}
      <MobileStickyThemeGlassBar
        activeTheme={ecosystemTheme}
        onSelectTheme={setEcosystemTheme}
        onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
        forceVisible={screenTelemetry.isForced && screenTelemetry.isMobile}
      />

      {/* Mobile & Tablet Slide-Over Adaptation Drawer */}
      <MobileAdaptationDrawer
        isOpen={isMobileDrawerOpen}
        onClose={() => setIsMobileDrawerOpen(false)}
        activeTheme={ecosystemTheme}
        onSelectTheme={setEcosystemTheme}
        stakeholderPersona={stakeholderPersona}
        onChangeStakeholderPersona={setStakeholderPersona}
        layeringViewMode={layeringViewMode}
        onChangeLayeringViewMode={(m) => {
          setLayeringViewMode(m);
          setWizardStep(5);
          if (viewMode === 'governance') setViewMode('canvas-only');
        }}
        activeTaxonomyLayer={activeTaxonomyLayer}
        onChangeTaxonomyLayer={(l) => {
          setActiveTaxonomyLayer(l);
          setWizardStep(5);
          if (viewMode === 'governance') setViewMode('canvas-only');
        }}
        onOpenCreateFlow={() => setIsCreateFlowOpen(true)}
        onOpenFlowDirectory={() => setIsFlowDirectoryOpen(true)}
        onOpenLlmConfig={() => setIsLlmConfigOpen(true)}
        onToggleGovernance={() =>
          setViewMode((prev) => (prev === 'governance' ? 'canvas-only' : 'governance'))
        }
        isGovernanceActive={viewMode === 'governance'}
        flowCount={allFlows.length}
        telemetry={screenTelemetry}
      />
    </div>
  );
}
