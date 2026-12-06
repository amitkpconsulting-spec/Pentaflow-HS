/**
 * Structured Descriptive Data Flow Diagram (DFD) Canvas
 * Powered by @xyflow/react (React Flow v12+) with Dagre Auto-Layout,
 * Custom Nodes, Animated Protocol Edges, Flow Source Lineage Tracing, and Two-Way Form Synchronization.
 */

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  useNodesState,
  useEdgesState,
  Connection,
  MarkerType,
  useReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import {
  CustomDfdNode,
  CustomDfdEdge,
  AssessmentInputPayload,
  SourceChildContractMismatch,
  DfdNodeType,
  StakeholderPersona,
} from '../../types/dfd';
import { SourceNode } from '../nodes/SourceNode';
import { BusinessProcessNode } from '../nodes/BusinessProcessNode';
import { ChildNode } from '../nodes/ChildNode';
import { InfraGroupNode } from '../nodes/InfraGroupNode';
import { DataContractEdge } from '../edges/DataContractEdge';
import {
  getLayoutedElements,
  getIncrementalLayoutedElements,
} from '../../utils/dagreLayout';
import { validateEnterpriseDfd } from '../../utils/dfdValidator';
import {
  runDeterministicDqLinter,
  executeSourceAction,
  actUponSourceMismatch,
  remediateAllSourceMismatches,
  SourceDirectActionType,
} from '../../utils/dqGraphLinter';
import {
  runSinglePassCompositeGovernance,
  applyRemediation,
  GraphTransactionRecord,
} from '../../utils/compositeGovernanceEngine';
import {
  saveGraphSnapshotToIndexedDb,
  saveGovernanceArtifactToIndexedDb,
} from '../../utils/storage/indexedDbStore';
import { NodeDetailsDrawer } from '../inspector/NodeDetailsDrawer';
import { ArchitectureValidationPanel } from '../validation/ArchitectureValidationPanel';
import { RegulatoryImpactPanel } from '../validation/RegulatoryImpactPanel';
import { EnterpriseArchitectureFrameworksModal } from '../validation/EnterpriseArchitectureFrameworksModal';
import {
  evaluateEnterpriseArchitectureFrameworks,
  applyModernArchitectureAttributeToGraph,
  ModernArchitectureAttributeId,
} from '../../utils/enterpriseArchitectureFrameworksEngine';
import { AddNodeModal } from './AddNodeModal';
import { ExportModal } from './ExportModal';
import { Layered3dDfdSimulator } from './Layered3dDfdSimulator';
import {
  buildDfdSpec,
  captureCanvasToPng,
  downloadFile,
} from '../../utils/dfdExport';
import {
  evaluateGraphNistSummary,
  evaluateNodeNistOverlay,
} from '../../utils/nistOscalEngine';
import {
  EnterpriseFlowMode,
  ENTERPRISE_FLOW_MODES,
  buildProjectedFlowGraph,
  evaluateRegulatoryImpactOverDataAndIt,
} from '../../utils/multiFlowPerspectiveEngine';
import {
  LayeringViewSwitcher,
  LayeringViewMode,
  TaxonomyLayerId,
  TAXONOMY_LAYER_DESCRIPTORS,
  projectGraphByTaxonomyLayering,
  resolveNodeTaxonomyLayer,
} from './LayeringViewSwitcher';
import {
  FlowDisplayDropdown,
  STAKEHOLDER_PERSONA_CONFIGS,
} from './FlowDisplayDropdown';

import {
  LayoutGrid,
  Search,
  Download,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Code2,
  FileText,
  Check,
  FolderSync,
  Image as ImageIcon,
  Film,
  FileJson,
  ChevronDown,
  Database,
  GitBranch,
  Crosshair,
  Wrench,
  X,
  Lock,
  Activity,
  Box,
  Server,
  Scale,
  Undo2,
  Redo2,
  Compass,
} from 'lucide-react';

interface StructuredDfdCanvasProps {
  initialNodes: CustomDfdNode[];
  initialEdges: CustomDfdEdge[];
  onSyncToForm?: (extractedPayload: Partial<AssessmentInputPayload>) => void;
  systemName?: string;
  focusedSourceLabel?: string | null;
  onClearFocusedSource?: () => void;
  tracedSourceLabel?: string | null;
  onChangeTracedSource?: (sourceLabel: string | null) => void;
  pendingSourceAction?: {
    sourceLabel?: string;
    action: SourceDirectActionType | 'remediate-all';
  } | null;
  onClearPendingSourceAction?: () => void;
  onGraphStateChange?: (nodes: CustomDfdNode[], edges: CustomDfdEdge[]) => void;
  assessmentPayload?: AssessmentInputPayload;
  layeringViewMode?: LayeringViewMode;
  onChangeLayeringViewMode?: (mode: LayeringViewMode) => void;
  activeTaxonomyLayer?: TaxonomyLayerId;
  onChangeActiveTaxonomyLayer?: (layer: TaxonomyLayerId) => void;
  stakeholderPersona?: StakeholderPersona;
  onChangeStakeholderPersona?: (persona: StakeholderPersona) => void;
}

const nodeTypes = {
  sourceNode: SourceNode,
  operationNode: BusinessProcessNode,
  childNode: ChildNode,
  group: InfraGroupNode,
  infraGroup: InfraGroupNode,
};

const edgeTypes = {
  dataContractEdge: DataContractEdge,
  smoothstep: DataContractEdge,
  default: DataContractEdge,
  custom: DataContractEdge,
};

const CanvasInner: React.FC<StructuredDfdCanvasProps> = ({
  initialNodes,
  initialEdges,
  onSyncToForm,
  systemName,
  focusedSourceLabel,
  onClearFocusedSource,
  tracedSourceLabel,
  onChangeTracedSource,
  pendingSourceAction,
  onClearPendingSourceAction,
  onGraphStateChange,
  assessmentPayload,
  layeringViewMode: propLayeringViewMode,
  onChangeLayeringViewMode,
  activeTaxonomyLayer: propActiveTaxonomyLayer,
  onChangeActiveTaxonomyLayer,
  stakeholderPersona: propStakeholderPersona,
  onChangeStakeholderPersona,
}) => {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const reactFlowInstance = useReactFlow();

  // Internal fallback state for Layering View Mode, Taxonomy Stratum Filter & Stakeholder Persona
  const [internalLayeringMode, setInternalLayeringMode] = useState<LayeringViewMode>('standard');
  const [internalTaxonomyLayer, setInternalTaxonomyLayer] = useState<TaxonomyLayerId>('all');
  const [internalPersona, setInternalPersona] = useState<StakeholderPersona>('architect');
  const [isoTiltAngle, setIsoTiltAngle] = useState<'deck' | 'steep' | 'flat'>('deck');

  const effectiveLayeringMode = propLayeringViewMode ?? internalLayeringMode;
  const effectiveTaxonomyLayer = propActiveTaxonomyLayer ?? internalTaxonomyLayer;
  const effectivePersona = propStakeholderPersona ?? internalPersona;

  const handleSetStakeholderPersona = useCallback(
    (nextPersona: StakeholderPersona) => {
      setInternalPersona(nextPersona);
      onChangeStakeholderPersona?.(nextPersona);
      const cfg = STAKEHOLDER_PERSONA_CONFIGS[nextPersona];
      setCopiedNotification(`Stakeholder View: ${cfg.label}`);
      setTimeout(() => setCopiedNotification(null), 2600);
    },
    [onChangeStakeholderPersona]
  );

  const handleSetLayeringMode = useCallback(
    (nextMode: LayeringViewMode) => {
      setInternalLayeringMode(nextMode);
      onChangeLayeringViewMode?.(nextMode);
      setTimeout(() => {
        reactFlowInstance.fitView({ padding: 0.18, duration: 420 });
      }, 80);
    },
    [onChangeLayeringViewMode, reactFlowInstance]
  );

  const handleSetTaxonomyLayer = useCallback(
    (nextLayer: TaxonomyLayerId) => {
      setInternalTaxonomyLayer(nextLayer);
      onChangeActiveTaxonomyLayer?.(nextLayer);
    },
    [onChangeActiveTaxonomyLayer]
  );

  // Canonical Data Flow nodes/edges baseline & Pinned User Coordinates (Phase 2)
  const canonicalDataNodesRef = useRef<CustomDfdNode[]>(initialNodes);
  const canonicalDataEdgesRef = useRef<CustomDfdEdge[]>(initialEdges);
  const pinnedNodeIdsRef = useRef<Set<string>>(new Set());

  // Phase 4: Atomic Transactional Undo/Redo Stack
  const [undoStack, setUndoStack] = useState<GraphTransactionRecord[]>([]);
  const [redoStack, setRedoStack] = useState<GraphTransactionRecord[]>([]);

  const [activeFlowMode, setActiveFlowMode] = useState<EnterpriseFlowMode>('data_flow');
  const [isRegulatoryPanelOpen, setIsRegulatoryPanelOpen] = useState<boolean>(false);
  const [isEaFrameworksOpen, setIsEaFrameworksOpen] = useState<boolean>(false);

  const [layoutDirection, setLayoutDirection] = useState<'LR' | 'TB'>('LR');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddNodeOpen, setIsAddNodeOpen] = useState(false);
  const [addNodeInitialType, setAddNodeInitialType] = useState<DfdNodeType>('sourceNode');
  const [isValidationOpen, setIsValidationOpen] = useState(false);
  const [showSourcesMenu, setShowSourcesMenu] = useState(false);
  const [tracedSourceId, setTracedSourceId] = useState<string | null>(null);
  const [showNistOverlay, setShowNistOverlay] = useState<boolean>(false);
  const [is3dSimMode, setIs3dSimMode] = useState<boolean>(false);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);

  // Canvas Reference & Export Studio States
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [exportModalTab, setExportModalTab] = useState<'png' | 'gif' | 'json' | 'pdf'>('png');
  const [isQuickExportingPng, setIsQuickExportingPng] = useState<boolean>(false);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);

  // Sync external changes and apply deterministic DQ linter + active Flow Mode projection
  useEffect(() => {
    const linted = runDeterministicDqLinter(initialNodes, initialEdges);
    canonicalDataNodesRef.current = linted.nodes;
    canonicalDataEdgesRef.current = linted.edges;
    pinnedNodeIdsRef.current.clear();

    const projected = buildProjectedFlowGraph(
      activeFlowMode,
      linted.nodes,
      linted.edges,
      assessmentPayload,
      layoutDirection,
      pinnedNodeIdsRef.current
    );
    setNodes(projected.nodes);
    setEdges(projected.edges);
    setTracedSourceId(null);
    onChangeTracedSource?.(null);
    const timer = setTimeout(() => {
      reactFlowInstance.fitView({ padding: 0.2, duration: 400 });
    }, 150);
    return () => clearTimeout(timer);
  }, [initialNodes, initialEdges, reactFlowInstance, setNodes, setEdges]);

  // Keep canonical graph coordinates & edges synchronized across all perspectives, and persist to IndexedDB
  useEffect(() => {
    // Merge current node coordinates back into canonicalDataNodesRef so perspective switches never lose user positions
    const posMap = new Map<string, { x: number; y: number }>();
    nodes.forEach((n) => posMap.set(n.id, n.position));

    if (activeFlowMode === 'data_flow') {
      canonicalDataNodesRef.current = nodes;
      canonicalDataEdgesRef.current = edges;
    } else {
      canonicalDataNodesRef.current = canonicalDataNodesRef.current.map((cn) => {
        const latestPos = posMap.get(cn.id);
        return latestPos ? { ...cn, position: { ...latestPos } } : cn;
      });
    }

    onGraphStateChange?.(nodes, edges);

    // Phase 5: Asynchronously persist lossless graph snapshot into IndexedDB
    const assessmentId = assessmentPayload?.metadata?.assessmentId;
    if (assessmentId && nodes.length > 0) {
      void saveGraphSnapshotToIndexedDb({
        assessmentId,
        systemName: systemName || assessmentPayload?.metadata?.systemName || 'Enterprise DFD',
        updatedAt: new Date().toISOString(),
        nodes,
        edges,
        canonicalAst: assessmentPayload?.canonicalAst,
        pinnedNodeIds: Array.from(pinnedNodeIdsRef.current),
      });
    }
  }, [nodes, edges, activeFlowMode, onGraphStateChange, assessmentPayload, systemName]);

  // Phase 2: Record user-dragged node coordinates into pinnedNodeIdsRef so incremental layout preserves them
  const onNodeDragStop = useCallback(
    (_: React.MouseEvent, draggedNode: CustomDfdNode) => {
      pinnedNodeIdsRef.current.add(draggedNode.id);
      canonicalDataNodesRef.current = canonicalDataNodesRef.current.map((cn) =>
        cn.id === draggedNode.id ? { ...cn, position: { ...draggedNode.position } } : cn
      );
    },
    []
  );

  // Switch between Data Flow, IT Architecture Flow, and Regulatory Impact Flow (Zero-Destroy Reactive Lens)
  const handleSwitchFlowMode = useCallback(
    (nextMode: EnterpriseFlowMode) => {
      setActiveFlowMode(nextMode);
      const projected = buildProjectedFlowGraph(
        nextMode,
        canonicalDataNodesRef.current,
        canonicalDataEdgesRef.current,
        assessmentPayload,
        layoutDirection,
        pinnedNodeIdsRef.current
      );
      setNodes(projected.nodes);
      setEdges(projected.edges);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);

      if (nextMode === 'regulatory_impact') {
        setShowNistOverlay(true);
        setIsRegulatoryPanelOpen(true);
        setCopiedNotification('Viewport Lens: Regulatory Impact over Data & IT (Coordinates Preserved)');
      } else if (nextMode === 'it_architecture') {
        setCopiedNotification('Viewport Lens: IT Architecture Flow (Coordinates Preserved)');
      } else {
        setCopiedNotification('Viewport Lens: Logical Data Flow & Contract Lineage');
      }

      setTimeout(() => setCopiedNotification(null), 3000);
    },
    [assessmentPayload, layoutDirection, setNodes, setEdges]
  );

  // Phase 3: Single-Pass Unified Compliance Scanner (O(V + E))
  const compositeGovernanceReport = useMemo(
    () => runSinglePassCompositeGovernance(nodes, edges, assessmentPayload),
    [nodes, edges, assessmentPayload]
  );

  // Live Regulatory Impact Report across Data & IT Architecture
  const regulatoryImpactReport = useMemo(
    () =>
      evaluateRegulatoryImpactOverDataAndIt(
        canonicalDataNodesRef.current.length > 0 ? canonicalDataNodesRef.current : nodes,
        canonicalDataEdgesRef.current.length > 0 ? canonicalDataEdgesRef.current : edges,
        assessmentPayload
      ),
    [nodes, edges, assessmentPayload]
  );

  // Phase 4: Push an atomic graph transaction and update canvas without full Dagre reset
  const commitGraphTransaction = useCallback(
    (tx: GraphTransactionRecord) => {
      setUndoStack((prev) => [...prev.slice(-19), tx]);
      setRedoStack([]);
      canonicalDataNodesRef.current = tx.afterNodes;
      canonicalDataEdgesRef.current = tx.afterEdges;

      const projected = buildProjectedFlowGraph(
        activeFlowMode,
        tx.afterNodes,
        tx.afterEdges,
        assessmentPayload,
        layoutDirection,
        pinnedNodeIdsRef.current
      );
      setNodes([...projected.nodes]);
      setEdges([...projected.edges]);
      setCopiedNotification(`✓ ${tx.description}`);
      setTimeout(() => setCopiedNotification(null), 3800);
    },
    [activeFlowMode, assessmentPayload, layoutDirection, setNodes, setEdges]
  );

  // Phase 4: Undo Last Atomic Graph Transaction
  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const lastTx = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, lastTx]);

    canonicalDataNodesRef.current = lastTx.beforeNodes;
    canonicalDataEdgesRef.current = lastTx.beforeEdges;
    const projected = buildProjectedFlowGraph(
      activeFlowMode,
      lastTx.beforeNodes,
      lastTx.beforeEdges,
      assessmentPayload,
      layoutDirection,
      pinnedNodeIdsRef.current
    );
    setNodes([...projected.nodes]);
    setEdges([...projected.edges]);
    setCopiedNotification(`↺ Undid: ${lastTx.description}`);
    setTimeout(() => setCopiedNotification(null), 3000);
  }, [undoStack, activeFlowMode, assessmentPayload, layoutDirection, setNodes, setEdges]);

  // Phase 4: Redo Atomic Graph Transaction
  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const nextTx = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, nextTx]);

    canonicalDataNodesRef.current = nextTx.afterNodes;
    canonicalDataEdgesRef.current = nextTx.afterEdges;
    const projected = buildProjectedFlowGraph(
      activeFlowMode,
      nextTx.afterNodes,
      nextTx.afterEdges,
      assessmentPayload,
      layoutDirection,
      pinnedNodeIdsRef.current
    );
    setNodes([...projected.nodes]);
    setEdges([...projected.edges]);
    setCopiedNotification(`↻ Redid: ${nextTx.description}`);
    setTimeout(() => setCopiedNotification(null), 3000);
  }, [redoStack, activeFlowMode, assessmentPayload, layoutDirection, setNodes, setEdges]);

  // Phase 4: 1-Click Atomic Auto-Remediation for Regulatory & IT Gaps
  const handleAutoRemediateRegulatoryGaps = useCallback(() => {
    const tx = applyRemediation(
      canonicalDataNodesRef.current.length > 0 ? canonicalDataNodesRef.current : nodes,
      canonicalDataEdgesRef.current.length > 0 ? canonicalDataEdgesRef.current : edges,
      'HEAL_ALL_COMPOSITE',
      undefined,
      layoutDirection
    );
    commitGraphTransaction(tx);
  }, [nodes, edges, layoutDirection, commitGraphTransaction]);

  // Sync tracedSourceLabel prop from Assessment Form into tracedSourceId
  useEffect(() => {
    if (tracedSourceLabel === undefined) return;
    if (!tracedSourceLabel) {
      setTracedSourceId(null);
      return;
    }
    const match = nodes.find(
      (n) =>
        (n.type === 'sourceNode' || n.data.category === 'Source') &&
        n.data.label.toLowerCase() === tracedSourceLabel.toLowerCase()
    );
    if (match) {
      setTracedSourceId(match.id);
    }
  }, [tracedSourceLabel, nodes]);

  // Handle new edge connection with instant DQ linter evaluation
  const onConnect = useCallback(
    (params: Connection) => {
      const newEdge: CustomDfdEdge = {
        ...params,
        id: `e-${params.source}-${params.target}-${Date.now().toString().slice(-4)}`,
        type: 'dataContractEdge',
        animated: true,
        label: 'HTTPS / REST',
        data: {
          protocol: 'HTTPS / REST',
          encryption: 'TLS 1.3',
          payloadFormat: 'JSON',
          schemaContract: 'JSON Schema Draft-07',
          timelinessSla: 'Real-time (<500ms)',
          encryptionAtRestAndTransit: true,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#10b981',
        },
      };

      const currentEdges = [...edges, newEdge];
      const linted = runDeterministicDqLinter(nodes, currentEdges);
      setNodes(linted.nodes);
      setEdges(linted.edges);
    },
    [edges, nodes, setEdges, setNodes]
  );

  // Auto-layout elements using Dagre engine with DQ linter run
  const handleAutoLayout = useCallback(
    (direction: 'LR' | 'TB') => {
      setLayoutDirection(direction);
      const layouted = getLayoutedElements(nodes, edges, { direction });
      const linted = runDeterministicDqLinter(layouted.nodes, layouted.edges);
      setNodes([...linted.nodes]);
      setEdges([...linted.edges]);
      window.requestAnimationFrame(() => {
        reactFlowInstance.fitView({ padding: 0.2, duration: 500 });
      });
    },
    [nodes, edges, reactFlowInstance, setNodes, setEdges]
  );

  // Find selected node and edge
  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  const groupNodes = useMemo(() => nodes.filter((n) => n.type === 'group'), [nodes]);
  const sourceNodes = useMemo(
    () => nodes.filter((n) => n.type === 'sourceNode' || n.data.category === 'Source'),
    [nodes]
  );

  // Real-time Architecture Validation Summary
  const validationSummary = useMemo(() => {
    return validateEnterpriseDfd(nodes, edges);
  }, [nodes, edges]);

  // Real-time Data Quality & Contract Governance Linter
  const dqLinterResult = useMemo(() => {
    return runDeterministicDqLinter(nodes, edges);
  }, [nodes, edges]);

  // Real-time NIST SP 800-53 Rev 5 (OSCAL v1.4.0) Control Coverage Summary & Node Severity Breakdown
  const nistSummary = useMemo(() => {
    return evaluateGraphNistSummary(nodes, edges);
  }, [nodes, edges]);

  // Real-time Enterprise & Modern Data Architecture Frameworks Assessment (Zachman, TOGAF, DAMA-DMBOK2, Modern 5 Attributes)
  const eaFrameworksReport = useMemo(() => {
    return evaluateEnterpriseArchitectureFrameworks(nodes, edges, assessmentPayload);
  }, [nodes, edges, assessmentPayload]);

  const handleApplyModernAttribute = useCallback(
    (attributeId: ModernArchitectureAttributeId | 'all_modern_stack') => {
      const preTxSnapshot: GraphTransactionRecord = {
        transactionId: `tx-modern-${Date.now()}`,
        timestamp: new Date().toISOString(),
        ruleCode: 'MODERN_DATA_ARCH_BLUEPRINT',
        description: `Applied Modern Data Architecture Blueprint (${attributeId})`,
        previousNodes: JSON.parse(JSON.stringify(nodes)),
        previousEdges: JSON.parse(JSON.stringify(edges)),
      };
      setUndoStack((prev) => [...prev, preTxSnapshot]);
      setRedoStack([]);

      const result = applyModernArchitectureAttributeToGraph(
        attributeId,
        nodes,
        edges,
        assessmentPayload,
        layoutDirection
      );
      const linted = runDeterministicDqLinter(result.nodes, result.edges);
      canonicalDataNodesRef.current = linted.nodes;
      canonicalDataEdgesRef.current = linted.edges;
      setNodes([...linted.nodes]);
      setEdges([...linted.edges]);

      if (result.updatedPayload && onSyncToForm) {
        onSyncToForm(result.updatedPayload);
      }

      setCopiedNotification(`✓ ${result.summary}`);
      setTimeout(() => setCopiedNotification(null), 4000);
      setTimeout(() => {
        reactFlowInstance.fitView({ padding: 0.18, duration: 420 });
      }, 100);
    },
    [nodes, edges, assessmentPayload, layoutDirection, setNodes, setEdges, onSyncToForm, reactFlowInstance]
  );

  const nistNodeCounts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let compliant = 0;
    nodes.forEach((n) => {
      const ev = evaluateNodeNistOverlay(n.data);
      if (ev.severity === 'CRITICAL') critical++;
      else if (ev.severity === 'WARNING') warning++;
      else compliant++;
    });
    return { critical, warning, compliant };
  }, [nodes]);

  // Node selection handlers
  const onNodeClick = useCallback((_: React.MouseEvent, node: CustomDfdNode) => {
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
  }, []);

  const onEdgeClick = useCallback((_: React.MouseEvent, edge: CustomDfdEdge) => {
    setSelectedEdgeId(edge.id);
    setSelectedNodeId(null);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setShowSourcesMenu(false);
    setShowExportMenu(false);
  }, []);

  // Update node properties from inspector
  const handleUpdateNode = useCallback(
    (updated: CustomDfdNode) => {
      const nextNodes = nodes.map((n) => (n.id === updated.id ? updated : n));
      const linted = runDeterministicDqLinter(nextNodes, edges);
      setNodes([...linted.nodes]);
      setEdges([...linted.edges]);
    },
    [nodes, edges, setNodes, setEdges]
  );

  // Update edge properties from inspector
  const handleUpdateEdge = useCallback(
    (updated: CustomDfdEdge) => {
      const nextEdges = edges.map((e) => (e.id === updated.id ? updated : e));
      const linted = runDeterministicDqLinter(nodes, nextEdges);
      setNodes([...linted.nodes]);
      setEdges([...linted.edges]);
    },
    [nodes, edges, setNodes, setEdges]
  );

  // Delete node
  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      setNodes((nds) => nds.filter((n) => n.id !== nodeId));
      setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId));
      setSelectedNodeId(null);
      if (tracedSourceId === nodeId) {
        setTracedSourceId(null);
        onChangeTracedSource?.(null);
      }
    },
    [setNodes, setEdges, tracedSourceId, onChangeTracedSource]
  );

  // Delete edge
  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      setEdges((eds) => eds.filter((e) => e.id !== edgeId));
      setSelectedEdgeId(null);
    },
    [setEdges]
  );

  // Add new node from modal (with optional auto-connect & layout for new Flow Sources)
  const handleAddNode = useCallback(
    (newNode: CustomDfdNode, autoConnectSource?: boolean) => {
      let updatedNodes = [...nodes, newNode];
      let updatedEdges = [...edges];

      if (
        (newNode.type === 'sourceNode' || newNode.data.category === 'Source') &&
        autoConnectSource
      ) {
        const targetNode =
          nodes.find((n) => n.type === 'operationNode' || n.data.category === 'Operations') ||
          nodes.find((n) => n.type === 'childNode' || n.data.category === 'Child');

        if (targetNode) {
          const protocol = newNode.data.metadata?.protocol || 'mTLS 1.3 / REST';
          const sla = newNode.data.metadata?.sla || 'Real-time (<150ms)';
          const newEdge: CustomDfdEdge = {
            id: `e-${newNode.id}-${targetNode.id}-${Date.now().toString().slice(-4)}`,
            source: newNode.id,
            target: targetNode.id,
            type: 'dataContractEdge',
            animated: true,
            label: protocol,
            data: {
              protocol,
              encryption: 'mTLS',
              payloadFormat: protocol.toLowerCase().includes('avro') ? 'Avro' : 'JSON',
              schemaContract: 'Avro v2.1 / JSON Schema',
              timelinessSla: sla,
              encryptionAtRestAndTransit: true,
            },
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: '#10b981',
            },
          };
          updatedEdges.push(newEdge);
        }

        const layouted = getLayoutedElements(updatedNodes, updatedEdges, {
          direction: layoutDirection,
        });
        const linted = runDeterministicDqLinter(layouted.nodes, layouted.edges);
        setNodes([...linted.nodes]);
        setEdges([...linted.edges]);
        setSelectedNodeId(newNode.id);
        setCopiedNotification(`✓ Added Flow Source "${newNode.data.label}" and wired pipeline contract`);
        setTimeout(() => setCopiedNotification(null), 3500);
        return;
      }

      const linted = runDeterministicDqLinter(updatedNodes, updatedEdges);
      setNodes([...linted.nodes]);
      setEdges([...linted.edges]);
      setSelectedNodeId(newNode.id);
    },
    [nodes, edges, layoutDirection, setNodes, setEdges]
  );

  // Focus & select a Source node when triggered from the Assessment Form
  useEffect(() => {
    if (!focusedSourceLabel) return;
    const match = nodes.find(
      (n) =>
        (n.type === 'sourceNode' || n.data.category === 'Source') &&
        n.data.label.toLowerCase() === focusedSourceLabel.toLowerCase()
    );
    if (match) {
      setSelectedNodeId(match.id);
      setSelectedEdgeId(null);
      reactFlowInstance.fitView({ nodes: [{ id: match.id }], padding: 0.5, duration: 400 });
      setCopiedNotification(`Focused Flow Source "${match.data.label}"`);
      setTimeout(() => setCopiedNotification(null), 3000);
    }
    onClearFocusedSource?.();
  }, [focusedSourceLabel, nodes, reactFlowInstance, onClearFocusedSource]);

  // Execute a direct governance / topology action on a Source node via Phase 4 Atomic Transaction
  const handleExecuteSourceAction = useCallback(
    (sourceNodeId: string, action: SourceDirectActionType) => {
      if (action === 'insert-validator') {
        const tx = applyRemediation(
          nodes,
          edges,
          'INSERT_VALIDATOR_GATE',
          sourceNodeId,
          layoutDirection
        );
        commitGraphTransaction(tx);
        return;
      }
      if (action === 'insert-masking') {
        const tx = applyRemediation(
          nodes,
          edges,
          'INSERT_MASKING_SHIELD',
          sourceNodeId,
          layoutDirection
        );
        commitGraphTransaction(tx);
        return;
      }
      if (action === 'enforce-mtls') {
        const tx = applyRemediation(
          nodes,
          edges,
          'ENFORCE_MTLS_TRANSIT',
          sourceNodeId,
          layoutDirection
        );
        commitGraphTransaction(tx);
        return;
      }

      const beforeNodes: CustomDfdNode[] = JSON.parse(JSON.stringify(nodes));
      const beforeEdges: CustomDfdEdge[] = JSON.parse(JSON.stringify(edges));
      const res = executeSourceAction(nodes, edges, sourceNodeId, action);
      const layouted = getIncrementalLayoutedElements(res.nodes, res.edges, {
        direction: layoutDirection,
        pinnedNodeIds: pinnedNodeIdsRef.current,
        preserveExistingPositions: true,
      });
      const linted = runDeterministicDqLinter(layouted.nodes, layouted.edges);
      commitGraphTransaction({
        id: `tx-src-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action,
        targetId: sourceNodeId,
        description: res.actionSummary,
        beforeNodes,
        beforeEdges,
        afterNodes: linted.nodes,
        afterEdges: linted.edges,
      });
    },
    [nodes, edges, layoutDirection, commitGraphTransaction]
  );

  // Act upon a specific Source-Child Contract Mismatch via Phase 4 Atomic Transaction
  const handleActUponMismatch = useCallback(
    (mismatch: SourceChildContractMismatch) => {
      const beforeNodes: CustomDfdNode[] = JSON.parse(JSON.stringify(nodes));
      const beforeEdges: CustomDfdEdge[] = JSON.parse(JSON.stringify(edges));
      const res = actUponSourceMismatch(nodes, edges, mismatch);
      const layouted = getIncrementalLayoutedElements(res.nodes, res.edges, {
        direction: layoutDirection,
        pinnedNodeIds: pinnedNodeIdsRef.current,
        preserveExistingPositions: true,
      });
      const linted = runDeterministicDqLinter(layouted.nodes, layouted.edges);
      commitGraphTransaction({
        id: `tx-mismatch-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: mismatch.mismatchType,
        targetId: mismatch.sourceNodeId,
        description: res.actionSummary,
        beforeNodes,
        beforeEdges,
        afterNodes: linted.nodes,
        afterEdges: linted.edges,
      });
    },
    [nodes, edges, layoutDirection, commitGraphTransaction]
  );

  // Remediate all active Source contract mismatches in one non-destructive atomic transaction
  const handleRemediateAllSources = useCallback(() => {
    const beforeNodes: CustomDfdNode[] = JSON.parse(JSON.stringify(nodes));
    const beforeEdges: CustomDfdEdge[] = JSON.parse(JSON.stringify(edges));
    const res = remediateAllSourceMismatches(nodes, edges);
    const layouted = getIncrementalLayoutedElements(res.nodes, res.edges, {
      direction: layoutDirection,
      pinnedNodeIds: pinnedNodeIdsRef.current,
      preserveExistingPositions: true,
    });
    const linted = runDeterministicDqLinter(layouted.nodes, layouted.edges);
    commitGraphTransaction({
      id: `tx-heal-all-${Date.now()}`,
      timestamp: new Date().toISOString(),
      action: 'HEAL_ALL_COMPOSITE',
      description: `Healed all Flow Sources (${res.remediatedCount} violation(s) resolved · DQ: ${linted.summary.overallHealthScore}%)`,
      beforeNodes,
      beforeEdges,
      afterNodes: linted.nodes,
      afterEdges: linted.edges,
    });
  }, [nodes, edges, layoutDirection, commitGraphTransaction]);

  // Handle pendingSourceAction dispatched from Assessment Form
  useEffect(() => {
    if (!pendingSourceAction) return;
    if (pendingSourceAction.action === 'remediate-all') {
      handleRemediateAllSources();
    } else if (pendingSourceAction.sourceLabel) {
      const match = nodes.find(
        (n) =>
          (n.type === 'sourceNode' || n.data.category === 'Source') &&
          n.data.label.toLowerCase() === pendingSourceAction.sourceLabel!.toLowerCase()
      );
      if (match) {
        handleExecuteSourceAction(match.id, pendingSourceAction.action);
      }
    }
    onClearPendingSourceAction?.();
  }, [
    pendingSourceAction,
    nodes,
    handleRemediateAllSources,
    handleExecuteSourceAction,
    onClearPendingSourceAction,
  ]);

  // Listen to custom DOM event 'pentaflow:source-action' from SourceNode cards on the canvas
  useEffect(() => {
    const handler = (e: Event) => {
      const customEvent = e as CustomEvent<{
        sourceNodeId: string;
        sourceLabel: string;
        action: SourceDirectActionType | 'trace-lineage';
      }>;
      const { sourceNodeId, sourceLabel, action } = customEvent.detail || {};
      if (!sourceNodeId) return;

      if (action === 'trace-lineage') {
        setTracedSourceId((prev) => {
          const next = prev === sourceNodeId ? null : sourceNodeId;
          onChangeTracedSource?.(next ? sourceLabel : null);
          if (next) {
            setCopiedNotification(`Tracing downstream lineage from Flow Source "${sourceLabel}"`);
            setTimeout(() => setCopiedNotification(null), 3000);
          }
          return next;
        });
      } else {
        handleExecuteSourceAction(sourceNodeId, action);
      }
    };

    window.addEventListener('pentaflow:source-action', handler);
    return () => window.removeEventListener('pentaflow:source-action', handler);
  }, [handleExecuteSourceAction, onChangeTracedSource]);

  // Compute BFS downstream lineage for tracedSourceId
  const lineageTrace = useMemo(() => {
    if (!tracedSourceId) return null;
    const sourceNode = nodes.find((n) => n.id === tracedSourceId);
    if (!sourceNode) return null;

    const visitedNodes = new Set<string>([tracedSourceId]);
    const visitedEdges = new Set<string>();
    const queue: string[] = [tracedSourceId];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      edges.forEach((edge) => {
        if (edge.source === curr) {
          visitedEdges.add(edge.id);
          if (!visitedNodes.has(edge.target)) {
            visitedNodes.add(edge.target);
            queue.push(edge.target);
          }
        }
      });
    }

    // Also include parent trust-zone groups of any visited node so boundaries stay visible
    nodes.forEach((n) => {
      if (visitedNodes.has(n.id) && n.parentId) {
        visitedNodes.add(n.parentId);
      }
    });

    const downstreamOps = Array.from(visitedNodes).filter((nid) => {
      const n = nodes.find((x) => x.id === nid);
      return n && (n.type === 'operationNode' || n.data.category === 'Operations');
    }).length;

    const downstreamSinks = Array.from(visitedNodes).filter((nid) => {
      const n = nodes.find((x) => x.id === nid);
      return n && (n.type === 'childNode' || n.data.category === 'Child');
    }).length;

    return {
      sourceNode,
      visitedNodes,
      visitedEdges,
      downstreamOps,
      downstreamSinks,
      edgeCount: visitedEdges.size,
    };
  }, [tracedSourceId, nodes, edges]);

  // Two-Way Sync Back to Assessment Form
  const handleSyncBackToAssessment = useCallback(() => {
    const extractedSources: string[] = [];
    const extractedChildren: string[] = [];
    const extractedOperations: string[] = [];
    const extractedInfra: string[] = [];
    const extractedArchitecture: string[] = [];

    nodes.forEach((n) => {
      const label = n.data.label;
      if (!label) return;

      if (n.type === 'sourceNode' || n.data.category === 'Source') {
        if (!extractedSources.includes(label)) extractedSources.push(label);
      } else if (n.type === 'childNode' || n.data.category === 'Child') {
        if (!extractedChildren.includes(label)) extractedChildren.push(label);
      } else if (n.type === 'operationNode' || n.data.category === 'Operations') {
        if (!extractedOperations.includes(label)) extractedOperations.push(label);
      } else if (n.type === 'group' || n.data.category === 'Infra' || n.data.category === 'Architecture') {
        if (n.data.category === 'Architecture') {
          if (!extractedArchitecture.includes(label)) extractedArchitecture.push(label);
        } else {
          if (!extractedInfra.includes(label)) extractedInfra.push(label);
        }
      }
    });

    onSyncToForm?.({
      source: extractedSources,
      child: extractedChildren,
      operations: extractedOperations,
      infra: extractedInfra,
      architecture: extractedArchitecture,
    });

    setCopiedNotification('Canvas state synced back to Assessment Form!');
    setTimeout(() => setCopiedNotification(null), 3000);
  }, [nodes, onSyncToForm]);

  // Export Diagram as Structured DFD-Spec JSON (v2.1) & Archive in IndexedDB
  const handleExportJson = useCallback(() => {
    const spec = buildDfdSpec(nodes, edges, dqLinterResult, systemName || 'Enterprise DFD');
    const slug = (systemName || 'enterprise-dfd').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const timestamp = new Date().toISOString().slice(0, 10);
    const serialized = JSON.stringify(spec, null, 2);
    downloadFile(serialized, `${slug}-dfd-spec-${timestamp}.json`, 'application/json');
    void saveGovernanceArtifactToIndexedDb({
      id: `artifact-json-${Date.now()}`,
      assessmentId: assessmentPayload?.metadata?.assessmentId || slug,
      createdAt: new Date().toISOString(),
      format: 'json',
      title: `${systemName || 'Enterprise DFD'} DFD-Spec v2.1`,
      payload: serialized,
    });
    setCopiedNotification('✓ Structured DFD-spec JSON exported & archived in IndexedDB!');
    setTimeout(() => setCopiedNotification(null), 3000);
  }, [nodes, edges, dqLinterResult, systemName, assessmentPayload]);

  // Quick High-Res PNG Export (2x HD)
  const handleQuickExportPng = useCallback(async () => {
    if (!canvasWrapperRef.current) return;
    setIsQuickExportingPng(true);
    setCopiedNotification('Rendering High-Res PNG (2x HD)...');
    try {
      reactFlowInstance.fitView({ padding: 0.2, duration: 200 });
      await new Promise((r) => setTimeout(r, 220));

      const dataUrl = await captureCanvasToPng(canvasWrapperRef.current, {
        pixelRatio: 2,
        backgroundColor: '#020617',
        systemName: systemName || 'Enterprise DFD Flow',
        includeWatermark: true,
        dqScore: dqLinterResult.summary.overallHealthScore,
      });

      const slug = (systemName || 'enterprise-dfd').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const timestamp = new Date().toISOString().slice(0, 10);
      downloadFile(dataUrl, `${slug}-canvas-2x-${timestamp}.png`, 'image/png');
      setCopiedNotification('✓ High-Res PNG downloaded successfully!');
    } catch (err) {
      console.error('PNG export error:', err);
      setCopiedNotification('Failed to generate PNG');
    } finally {
      setIsQuickExportingPng(false);
      setTimeout(() => setCopiedNotification(null), 3500);
    }
  }, [reactFlowInstance, systemName, dqLinterResult]);

  // Open Export Studio with chosen initial tab
  const handleOpenExportStudio = useCallback((tab: 'png' | 'gif' | 'json' | 'pdf') => {
    setExportModalTab(tab);
    setIsExportModalOpen(true);
    setShowExportMenu(false);
  }, []);

  // Export as Mermaid.js Diagram
  const handleExportMermaid = useCallback(() => {
    const lines: string[] = ['flowchart LR'];

    const groups = nodes.filter((n) => n.type === 'group');
    groups.forEach((grp) => {
      const sanitizedId = grp.id.replace(/-/g, '_');
      lines.push(`  subgraph ${sanitizedId} ["${grp.data.label}"]`);
      const children = nodes.filter((n) => n.parentId === grp.id);
      children.forEach((c) => {
        const cId = c.id.replace(/-/g, '_');
        lines.push(`    ${cId}["${c.data.label}"]`);
      });
      lines.push('  end');
    });

    nodes
      .filter((n) => n.type !== 'group' && !n.parentId)
      .forEach((n) => {
        const nId = n.id.replace(/-/g, '_');
        lines.push(`  ${nId}["${n.data.label}"]`);
      });

    edges.forEach((e) => {
      const sId = e.source.replace(/-/g, '_');
      const tId = e.target.replace(/-/g, '_');
      const label = e.label ? `|${e.label}|` : '';
      lines.push(`  ${sId} -->${label} ${tId}`);
    });

    const mermaidText = lines.join('\n');
    navigator.clipboard.writeText(mermaidText);
    void saveGovernanceArtifactToIndexedDb({
      id: `artifact-mermaid-${Date.now()}`,
      assessmentId: assessmentPayload?.metadata?.assessmentId || 'enterprise-dfd',
      createdAt: new Date().toISOString(),
      format: 'mermaid',
      title: `${systemName || 'Enterprise DFD'} Mermaid Flowchart`,
      payload: mermaidText,
    });
    setCopiedNotification('Mermaid diagram copied & archived in IndexedDB!');
    setTimeout(() => setCopiedNotification(null), 3000);
  }, [nodes, edges, assessmentPayload, systemName]);

  // Count nodes per taxonomy layer for badge indicators
  const nodeCountsByLayer = useMemo(() => {
    const counts: Record<Exclude<TaxonomyLayerId, 'all'>, number> = {
      perimeter: 0,
      source: 0,
      operation: 0,
      sink: 0,
      infra: 0,
    };
    nodes.forEach((n) => {
      if (n.id.startsWith('taxonomy-zone-')) return;
      const layer = resolveNodeTaxonomyLayer(n);
      counts[layer] = (counts[layer] || 0) + 1;
    });
    return counts;
  }, [nodes]);

  // Project nodes & edges according to the active Layering View Mode (Standard | Colored Zones | Isometric 3D Stack)
  const layeredProjection = useMemo(
    () =>
      projectGraphByTaxonomyLayering(
        nodes,
        edges,
        effectiveLayeringMode,
        effectiveTaxonomyLayer
      ),
    [nodes, edges, effectiveLayeringMode, effectiveTaxonomyLayer]
  );

  // Re-fit view when propLayeringViewMode changes from App header
  useEffect(() => {
    if (propLayeringViewMode === undefined) return;
    const timer = setTimeout(() => {
      reactFlowInstance.fitView({ padding: 0.18, duration: 420 });
    }, 90);
    return () => clearTimeout(timer);
  }, [propLayeringViewMode, reactFlowInstance]);

  // Filtered nodes when search query or Source Lineage Trace is active
  const displayNodes = useMemo(() => {
    return layeredProjection.nodes.map((n) => {
      let matchesSearch = true;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        matchesSearch =
          n.data.label.toLowerCase().includes(q) ||
          n.data.category.toLowerCase().includes(q) ||
          n.id.toLowerCase().includes(q);
      }

      const matchesLineage = lineageTrace ? lineageTrace.visitedNodes.has(n.id) : true;
      const isVisible = matchesSearch && matchesLineage;

      return {
        ...n,
        data: {
          ...n.data,
          showNistOverlay,
          stakeholderPersona: effectivePersona,
        },
        style: {
          ...n.style,
          opacity: isVisible ? (n.style?.opacity ?? 1) : 0.18,
          transition: 'all 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        },
      };
    });
  }, [layeredProjection.nodes, searchQuery, lineageTrace, showNistOverlay, effectivePersona]);

  // Filtered edges when Source Lineage Trace is active
  const displayEdges = useMemo(() => {
    if (!lineageTrace) return layeredProjection.edges;
    return layeredProjection.edges.map((e) => {
      const inTrace = lineageTrace.visitedEdges.has(e.id);
      return {
        ...e,
        style: {
          ...e.style,
          opacity: inTrace ? 1 : 0.15,
        },
      };
    });
  }, [layeredProjection.edges, lineageTrace]);

  // MiniMap node color mapper (Blueprint Obsidian 5-Layer Chalk Spectrum)
  const getMiniMapNodeColor = (node: CustomDfdNode) => {
    if (showNistOverlay) {
      return evaluateNodeNistOverlay(node.data).statusHex;
    }
    switch (node.type) {
      case 'sourceNode':
        return '#93C5FD'; // L1 Powder Cyan
      case 'operationNode':
        return '#FDE047'; // L2 Mineral Amber
      case 'childNode':
        return '#86EFAC'; // L3 Sage Calcite
      case 'group':
        return '#7DD3FC'; // L4 Atmosphere Sky
      default:
        return '#C4B5FD'; // L0 Dust Lilac
    }
  };

  // Debounced High-DPI & Device Orientation Resize Observer for React Flow Canvas
  useEffect(() => {
    let resizeTimer: number | null = null;
    const handleOrientationOrResize = () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        try {
          reactFlowInstance.fitView({ padding: 0.2, duration: 250 });
        } catch {
          // ignore if unmounted
        }
      }, 180);
    };
    window.addEventListener('orientationchange', handleOrientationOrResize, { passive: true });
    return () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      window.removeEventListener('orientationchange', handleOrientationOrResize);
    };
  }, [reactFlowInstance]);

  return (
    <div ref={canvasWrapperRef} className="relative h-full w-full bg-[#0D1117] blueprint-obsidian-grid overflow-hidden select-none">
      {/* Top Floating Canvas Toolbar (2D Canvas Mode) */}
      {!is3dSimMode && (
      <div className="no-export absolute top-4 left-4 z-20 max-w-[calc(100vw-2rem)] flex flex-wrap items-center gap-2 rounded-2xl border border-[#30363D] bg-[#21262D]/95 p-2 shadow-2xl backdrop-blur-md">
        {/* Search Input */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter flow nodes..."
            className="w-32 sm:w-36 rounded-lg bg-[#0D1117] border border-[#30363D] pl-8 pr-2.5 py-1.5 text-xs text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#FB923C]"
          />
        </div>

        <div className="h-4 w-px bg-[#30363D]" />

        {/* Flow Sources Interactive Hub Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowSourcesMenu((prev) => !prev);
              setShowExportMenu(false);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              lineageTrace
                ? 'border-indigo-400 bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'border-indigo-500/40 bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-200'
            }`}
            title="Flow Sources Hub: Inspect, Trace Lineage, or Add Flow Sources"
          >
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>Sources ({sourceNodes.length})</span>
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>

          {showSourcesMenu && (
            <div
              className="absolute left-0 top-full mt-2 w-80 rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl p-3 z-50 text-xs animate-in fade-in slide-in-from-top-1"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                <div>
                  <span className="font-bold text-white text-xs block">
                    Flow Sources &amp; Lineage Hub
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Click any origin to focus or trace downstream flow
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAddNodeInitialType('sourceNode');
                    setIsAddNodeOpen(true);
                    setShowSourcesMenu(false);
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold transition cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Source</span>
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-0.5">
                {sourceNodes.map((src) => {
                  const dqScore = src.data.dataQuality?.score ?? 100;
                  const isCrit = src.data.dataQuality?.rules?.some((r) => r.status === 'CRITICAL');
                  const isWarn = src.data.dataQuality?.rules?.some((r) => r.status === 'WARN');
                  const isTraced = tracedSourceId === src.id;

                  return (
                    <div
                      key={src.id}
                      className={`p-2 rounded-xl border transition flex items-center justify-between gap-2 ${
                        isTraced
                          ? 'border-indigo-400 bg-indigo-950/50'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-100 truncate text-[11px]">
                            {src.data.label}
                          </span>
                          <span
                            className={`text-[9.5px] font-mono tabular-nums font-bold ${
                              isCrit
                                ? 'text-rose-400'
                                : isWarn
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {dqScore}%
                          </span>
                        </div>
                        <div className="text-[9.5px] font-mono text-slate-400 truncate">
                          {src.data.metadata?.protocol || 'HTTPS / REST'} ·{' '}
                          {src.data.metadata?.dataClassification || 'INTERNAL'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedNodeId(src.id);
                            setSelectedEdgeId(null);
                            reactFlowInstance.fitView({
                              nodes: [{ id: src.id }],
                              padding: 0.5,
                              duration: 400,
                            });
                            setShowSourcesMenu(false);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition cursor-pointer"
                          title="Focus & Inspect Flow Source"
                        >
                          <Crosshair className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const next = isTraced ? null : src.id;
                            setTracedSourceId(next);
                            onChangeTracedSource?.(next ? src.data.label : null);
                            setShowSourcesMenu(false);
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-medium flex items-center gap-1 transition cursor-pointer ${
                            isTraced
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white'
                          }`}
                          title="Trace downstream lineage from this Flow Source"
                        >
                          <GitBranch className="w-3 h-3" />
                          <span>{isTraced ? 'Tracing' : 'Trace'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(dqLinterResult.summary.sourceChildContractViolationCount ?? 0) > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-[10px] text-rose-300 font-medium">
                    {dqLinterResult.summary.sourceChildContractViolationCount} contract violation(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      handleRemediateAllSources();
                      setShowSourcesMenu(false);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold transition cursor-pointer"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Heal All Sources</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Unified Flow Display Dropdown (2D/3D · Data/Regulatory/Infrastructure · Stakeholder Persona) */}
        <FlowDisplayDropdown
          is3dSimMode={is3dSimMode}
          onChange3dSimMode={setIs3dSimMode}
          layeringViewMode={effectiveLayeringMode}
          onChangeLayeringViewMode={handleSetLayeringMode}
          activeFlowMode={activeFlowMode}
          onChangeFlowMode={handleSwitchFlowMode}
          stakeholderPersona={effectivePersona}
          onChangeStakeholderPersona={handleSetStakeholderPersona}
        />

        {/* Multi-Flow Perspective Switcher (Data Flow | IT Architecture | Regulatory Impact) */}
        <div className="flex items-center gap-1 rounded-xl bg-[#161B22] p-1 border border-[#30363D]">
          {ENTERPRISE_FLOW_MODES.map((fm) => {
            const isSelected = activeFlowMode === fm.id;
            return (
              <button
                key={fm.id}
                type="button"
                onClick={() => handleSwitchFlowMode(fm.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? fm.id === 'regulatory_impact'
                      ? 'bg-[#FDE047] text-[#0D1117] font-bold shadow-xs'
                      : fm.id === 'it_architecture'
                      ? 'bg-[#7DD3FC] text-[#0D1117] font-bold shadow-xs'
                      : 'bg-[#93C5FD] text-[#0D1117] font-bold shadow-xs'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#21262D]'
                }`}
                title={fm.subtitle}
              >
                {fm.id === 'data_flow' && <Database className="w-3 h-3" />}
                {fm.id === 'it_architecture' && <Server className="w-3 h-3" />}
                {fm.id === 'regulatory_impact' && <Scale className="w-3 h-3" />}
                <span>{fm.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Auto-Layout & 3D Simulator Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleAutoLayout('LR')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              layoutDirection === 'LR'
                ? 'border-[#FB923C] bg-[#161B22] text-[#FB923C]'
                : 'border-[#30363D] bg-[#161B22] text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
            title="Auto Layout Left to Right"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#FB923C]" />
            <span>LR</span>
          </button>

          <button
            type="button"
            onClick={() => handleAutoLayout('TB')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              layoutDirection === 'TB'
                ? 'border-[#FB923C] bg-[#161B22] text-[#FB923C]'
                : 'border-[#30363D] bg-[#161B22] text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
            title="Auto Layout Top to Bottom"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#FB923C] rotate-90" />
            <span>TB</span>
          </button>

          <button
            type="button"
            onClick={() => setIs3dSimMode(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#FB923C] hover:bg-[#fdba74] text-[#0D1117] shadow-xs transition cursor-pointer"
            title="Simulate Data Flow Diagram in 3D Layer-by-Layer (Base Layer -> 1st Layer -> 2nd Layer -> 3rd Layer -> 4th Layer)"
          >
            <Box className="w-3.5 h-3.5 text-[#0D1117]" />
            <span>3D Layer Sim</span>
          </button>
        </div>

        <div className="h-4 w-px bg-[#30363D]" />

        {/* Quick Add Node */}
        <button
          type="button"
          onClick={() => {
            setAddNodeInitialType('sourceNode');
            setIsAddNodeOpen(true);
          }}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
          title="Add Flow Source or Architecture Node to Canvas"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-400" />
          <span>Add Node</span>
        </button>

        {/* Two-Way Sync to Form */}
        <button
          type="button"
          onClick={handleSyncBackToAssessment}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-500/40 transition cursor-pointer"
          title="Extract changes from canvas and update assessment form"
        >
          <FolderSync className="w-3.5 h-3.5 text-indigo-400" />
          <span className="hidden md:inline">Sync to Form</span>
        </button>

        {/* Phase 4 Atomic Transactional Undo / Redo Controls */}
        <div className="flex items-center gap-0.5 rounded-lg bg-slate-950/90 border border-slate-800 p-0.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition cursor-pointer"
            title={
              undoStack.length > 0
                ? `Undo Atomic Transaction: ${undoStack[undoStack.length - 1].description}`
                : 'No atomic transactions to undo'
            }
          >
            <Undo2 className="w-3.5 h-3.5 text-indigo-400" />
            {undoStack.length > 0 && (
              <span className="text-[10px] font-mono text-indigo-300">{undoStack.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-35 disabled:pointer-events-none transition cursor-pointer"
            title={
              redoStack.length > 0
                ? `Redo Atomic Transaction: ${redoStack[redoStack.length - 1].description}`
                : 'No atomic transactions to redo'
            }
          >
            <Redo2 className="w-3.5 h-3.5 text-indigo-400" />
            {redoStack.length > 0 && (
              <span className="text-[10px] font-mono text-indigo-300">{redoStack.length}</span>
            )}
          </button>
        </div>

        <div className="h-4 w-px bg-slate-800" />

        {/* Data Quality & Governance Linter Button */}
        <button
          type="button"
          onClick={() => setIsValidationOpen((prev) => !prev)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            dqLinterResult.summary.criticalCount > 0
              ? 'border-rose-500/80 bg-rose-950/50 text-rose-300 hover:bg-rose-900/60'
              : dqLinterResult.summary.warnCount > 0
              ? 'border-amber-500/70 bg-amber-950/40 text-amber-300 hover:bg-amber-900/50'
              : 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
          }`}
          title="Data Quality & Governance Linter (DAMA 6 Dimensions)"
        >
          {dqLinterResult.summary.criticalCount > 0 ? (
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
          ) : dqLinterResult.summary.warnCount > 0 ? (
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span className="font-mono tabular-nums" title={`Single-Pass O(V+E) Composite Governance: ${compositeGovernanceReport.healthScore}% (DAMA ${compositeGovernanceReport.damaScore}% · NIST ${compositeGovernanceReport.nistScore}% · DPDPA ${compositeGovernanceReport.dpdpaScore}% · ${compositeGovernanceReport.scanDurationMs}ms)`}>
            DQ: {dqLinterResult.summary.overallHealthScore}% · CG: {compositeGovernanceReport.healthScore}%
            {dqLinterResult.summary.criticalCount > 0 && ` · ${dqLinterResult.summary.criticalCount} Crit`}
            {dqLinterResult.summary.criticalCount === 0 && dqLinterResult.summary.warnCount > 0 && ` · ${dqLinterResult.summary.warnCount} Warn`}
          </span>
        </button>

        {/* Regulatory Impact Matrix Inspector Toggle */}
        <button
          type="button"
          onClick={() => setIsRegulatoryPanelOpen((prev) => !prev)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            isRegulatoryPanelOpen
              ? 'border-amber-400 bg-amber-600 text-white shadow-md shadow-amber-600/30'
              : 'border-amber-500/50 bg-slate-950/80 text-amber-300 hover:bg-amber-950/40'
          }`}
          title="Open Regulatory Impact Matrix over Data & IT Architecture (DPDPA 2023, GDPR, NIST 800-53)"
        >
          <Scale className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">
            Reg Impact: {regulatoryImpactReport.overallReadinessScore}%
          </span>
        </button>

        {/* NIST SP 800-53 Control Coverage Overlay Toggle */}
        <button
          type="button"
          aria-pressed={showNistOverlay}
          onClick={() => setShowNistOverlay((prev) => !prev)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            showNistOverlay
              ? nistNodeCounts.critical > 0
                ? 'border-rose-400 bg-rose-600/90 text-white ring-2 ring-rose-500/40 shadow-md shadow-rose-600/30'
                : nistNodeCounts.warning > 0
                ? 'border-amber-400 bg-amber-600/90 text-white ring-2 ring-amber-500/40 shadow-md shadow-amber-600/30'
                : 'border-emerald-400 bg-emerald-600/90 text-white ring-2 ring-emerald-500/40 shadow-md shadow-emerald-600/30'
              : nistNodeCounts.critical > 0
              ? 'border-rose-500/60 bg-slate-950/80 text-rose-300 hover:bg-rose-950/50'
              : nistNodeCounts.warning > 0
              ? 'border-amber-500/60 bg-slate-950/80 text-amber-300 hover:bg-amber-950/50'
              : 'border-emerald-500/60 bg-slate-950/80 text-emerald-300 hover:bg-emerald-950/50'
          }`}
          title="Toggle NIST SP 800-53 Rev 5 Control Coverage Overlay onto individual nodes using Critical/Warning/Compliant severity colors"
        >
          {nistNodeCounts.critical > 0 ? (
            <ShieldAlert className={`w-3.5 h-3.5 ${showNistOverlay ? 'text-white' : 'text-rose-400'}`} />
          ) : nistNodeCounts.warning > 0 ? (
            <AlertTriangle className={`w-3.5 h-3.5 ${showNistOverlay ? 'text-white' : 'text-amber-400'}`} />
          ) : (
            <ShieldCheck className={`w-3.5 h-3.5 ${showNistOverlay ? 'text-white' : 'text-emerald-400'}`} />
          )}
          <span className="font-mono tabular-nums">
            NIST 800-53: {nistSummary.coverageScore}%
          </span>
          <span
            className={`text-[9.5px] font-mono uppercase px-1.5 py-0.2 rounded ${
              showNistOverlay
                ? 'bg-black/30 text-white font-bold'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {showNistOverlay ? 'Overlay ON' : 'Overlay'}
          </span>
        </button>

        {/* Enterprise & Modern Data Architecture Frameworks Studio Button (Zachman · TOGAF · DAMA-DMBOK2 · Modern 5 Pillars) */}
        <button
          type="button"
          onClick={() => setIsEaFrameworksOpen(true)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            isEaFrameworksOpen
              ? 'border-indigo-400 bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
              : 'border-indigo-500/50 bg-slate-950/80 text-indigo-300 hover:bg-indigo-950/50'
          }`}
          title="Open Enterprise & Modern Data Architecture Frameworks Studio: Zachman 36-Cell Matrix, TOGAF Standard, DAMA-DMBOK2 & Modern Data Architecture (Cloud-Native, Streaming, ELT, Data Fabric, Loosely Coupled)"
        >
          <Compass className="w-3.5 h-3.5 text-indigo-400" />
          <span className="font-mono tabular-nums">
            EA &amp; Modern: {eaFrameworksReport.overallEnterpriseScore}%
          </span>
        </button>

        <div className="h-4 w-px bg-slate-800" />

        {/* Enhanced Export Suite with Quick Buttons & Studio Dropdown */}
        <div className="relative flex items-center gap-1">
          <button
            type="button"
            onClick={handleQuickExportPng}
            disabled={isQuickExportingPng}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer disabled:opacity-50"
            title="Download High-Resolution PNG (2x HD, all styles & watermarks preserved)"
          >
            {isQuickExportingPng ? (
              <RefreshCw className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
            )}
            <span className="hidden sm:inline">PNG (2x)</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenExportStudio('gif')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
            title="Generate Animated GIF capturing live packet flows and contract transitions"
          >
            <Film className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">GIF</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
            title="Download Structured DFD-spec v2.1 JSON Specification"
          >
            <FileJson className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">JSON</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenExportStudio('pdf')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-950/70 hover:bg-rose-900/90 text-rose-300 hover:text-white border border-rose-800/60 shadow-sm transition cursor-pointer"
            title="Export official DQ DAMA Data Quality &amp; Governance Dossier to PDF"
          >
            <FileText className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden sm:inline">Dossier PDF</span>
          </button>

          {/* Export Studio Menu Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowExportMenu((prev) => !prev);
                setShowSourcesMenu(false);
              }}
              className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/30 transition cursor-pointer"
              title="Open Export Studio for custom resolutions, GIF frames, PDF Dossiers, and DFD-spec previews"
            >
              <Download className="w-3.5 h-3.5" />
              <ChevronDown className="w-3 h-3 opacity-80" />
            </button>

            {showExportMenu && (
              <div
                className="absolute right-0 top-full mt-2 w-64 rounded-xl bg-slate-900 border border-slate-700/80 shadow-2xl p-1.5 z-50 text-xs animate-in fade-in slide-in-from-top-1"
                onClick={() => setShowExportMenu(false)}
              >
                <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-slate-800 mb-1">
                  Export Structured Flow
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenExportStudio('pdf')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition text-left cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-rose-400" />
                  <div>
                    <div className="font-medium text-rose-300">DQ DAMA Dossier (PDF)...</div>
                    <div className="text-[10px] text-slate-400">DAMA-DMBOK 6-dim compliance audit</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenExportStudio('png')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition text-left cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-indigo-400" />
                  <div>
                    <div className="font-medium">High-Res PNG Studio...</div>
                    <div className="text-[10px] text-slate-400">1x, 2x Retina, 3x Ultra-HD</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenExportStudio('gif')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition text-left cursor-pointer"
                >
                  <Film className="w-4 h-4 text-purple-400" />
                  <div>
                    <div className="font-medium">Animated GIF Studio...</div>
                    <div className="text-[10px] text-slate-400">Live data flow loops &amp; frames</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenExportStudio('json')}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition text-left cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="font-medium">Structured DFD-spec JSON...</div>
                    <div className="text-[10px] text-slate-400">Preview &amp; download schema v2.1</div>
                  </div>
                </button>
                <div className="my-1 border-t border-slate-800" />
                <button
                  type="button"
                  onClick={handleExportMermaid}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800 hover:text-white transition text-left cursor-pointer"
                >
                  <Code2 className="w-4 h-4 text-amber-400" />
                  <div>
                    <div className="font-medium">Copy Mermaid.js</div>
                    <div className="text-[10px] text-slate-400">For GitHub Markdown &amp; docs</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Active NIST SP 800-53 Control Coverage Overlay Legend Banner */}
      {!is3dSimMode && showNistOverlay && (
        <div
          className={`no-export absolute ${
            lineageTrace ? 'top-36' : 'top-20'
          } left-4 z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-700/90 bg-slate-900/95 px-3.5 py-2 shadow-2xl backdrop-blur-md text-xs animate-in fade-in slide-in-from-top-1`}
        >
          <div className="flex items-center gap-2">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-lg border text-white font-bold"
              style={{
                backgroundColor:
                  nistNodeCounts.critical > 0
                    ? '#EF4444'
                    : nistNodeCounts.warning > 0
                    ? '#F59E0B'
                    : '#10B981',
                borderColor: 'rgba(255,255,255,0.25)',
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-200">
                  NIST SP 800-53 Rev 5 Coverage Overlay
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono font-bold text-white">
                  {nistSummary.coverageScore}% Overall ({nistSummary.totalControlsEvaluated} Controls)
                </span>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-mono tabular-nums mt-0.5">
                <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                  Compliant: {nistNodeCounts.compliant} node(s)
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                  Warning (Partial): {nistNodeCounts.warning} node(s)
                </span>
                <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                  Critical (Gap): {nistNodeCounts.critical} node(s)
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNistOverlay(false)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[10px] font-medium border border-slate-700 transition cursor-pointer"
            title="Turn off NIST 800-53 Coverage Overlay"
          >
            <X className="w-3 h-3" />
            <span>Hide Overlay</span>
          </button>
        </div>
      )}

      {/* Active Flow Source Lineage Trace Floating Banner */}
      {!is3dSimMode && lineageTrace && (
        <div className="no-export absolute top-20 left-4 z-20 flex flex-wrap items-center gap-3 rounded-2xl border border-indigo-500/50 bg-slate-900/95 px-3.5 py-2 shadow-2xl backdrop-blur-md text-xs animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
              <GitBranch className="w-3.5 h-3.5" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-400">
                  Flow Source Lineage Trace
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-semibold text-white">
                  {lineageTrace.sourceNode.data.label}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-400">
                <span>{lineageTrace.downstreamOps} Operations</span>
                <span>·</span>
                <span>{lineageTrace.downstreamSinks} Child Sinks</span>
                <span>·</span>
                <span>{lineageTrace.edgeCount} Contracts</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 border-l border-slate-800 pl-2.5">
            <button
              type="button"
              onClick={() =>
                handleExecuteSourceAction(lineageTrace.sourceNode.id, 'insert-validator')
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-[10px] font-medium text-slate-200 hover:text-white transition cursor-pointer"
              title="Insert Schema Validator & DLQ Gate on this Source"
            >
              <ShieldCheck className="w-3 h-3 text-emerald-400" />
              <span>+Validator</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleExecuteSourceAction(lineageTrace.sourceNode.id, 'insert-masking')
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-[10px] font-medium text-slate-200 hover:text-white transition cursor-pointer"
              title="Insert PII Masking & Tokenizer on this Source"
            >
              <Lock className="w-3 h-3 text-amber-400" />
              <span>+Masking</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleExecuteSourceAction(lineageTrace.sourceNode.id, 'enforce-mtls')
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-[10px] font-medium text-slate-200 hover:text-white transition cursor-pointer"
              title="Enforce mTLS 1.3 on outbound contracts"
            >
              <Activity className="w-3 h-3 text-cyan-400" />
              <span>mTLS 1.3</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTracedSourceId(null);
                onChangeTracedSource?.(null);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900 text-rose-200 text-[10px] font-medium border border-rose-500/30 transition cursor-pointer"
              title="Clear Source Lineage Filter"
            >
              <X className="w-3 h-3" />
              <span>Clear Trace</span>
            </button>
          </div>
        </div>
      )}

            {/* Top Right Canvas Watermark Badge (Non-exported) */}
      {!is3dSimMode && (
        <div className="no-export absolute top-4 right-4 z-20 hidden xl:flex items-center gap-2 rounded-xl border border-[#30363D] bg-[#161B22]/95 px-3 py-1.5 shadow-lg text-xs pointer-events-none">
          <span className="font-semibold text-[#94A3B8]">
            Structured Flow:
          </span>
          <span className="font-mono text-[#FB923C] font-bold">
            {systemName || 'Enterprise Architecture'}
          </span>
        </div>
      )}

      {/* Notification Toast */}
      {copiedNotification && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-xl bg-[#FB923C] px-4 py-2 text-xs font-bold text-[#0D1117] shadow-xl animate-in fade-in slide-in-from-top duration-200">
          <Check className="w-4 h-4 text-[#0D1117]" />
          <span>{copiedNotification}</span>
        </div>
      )}

      {/* Active Taxonomy Layering View Banner (Colored Zones or Stacked 3D Isometric Projection) */}
      {!is3dSimMode && (effectiveLayeringMode !== 'standard' || effectiveTaxonomyLayer !== 'all') && (
        <div className="no-export absolute bottom-4 right-4 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-[#30363D] bg-[#21262D]/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md text-xs animate-in fade-in slide-in-from-bottom-2">
          <div className="flex items-center gap-2 pr-2 border-r border-[#30363D]">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#FB923C]">
              {effectiveLayeringMode === 'isometric_stack'
                ? '3D Isometric Taxonomy Stack'
                : effectiveLayeringMode === 'colored_zones'
                ? '5-Layer Chalk Taxonomy Zones'
                : 'Taxonomy Stratum Spotlight'}
            </span>
            {effectiveLayeringMode === 'isometric_stack' && (
              <div className="flex items-center gap-1 ml-1 bg-[#0D1117] rounded-lg p-0.5 border border-[#30363D]">
                {(['deck', 'steep', 'flat'] as const).map((angle) => (
                  <button
                    key={angle}
                    type="button"
                    onClick={() => setIsoTiltAngle(angle)}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase transition cursor-pointer ${
                      isoTiltAngle === angle
                        ? 'bg-[#FB923C] text-[#0D1117] font-bold'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                    title={`Adjust Isometric Tilt (${angle})`}
                  >
                    {angle}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TAXONOMY_LAYER_DESCRIPTORS.map((desc) => {
              const isSelected = effectiveTaxonomyLayer === desc.id;
              return (
                <button
                  key={desc.id}
                  type="button"
                  onClick={() =>
                    handleSetTaxonomyLayer(isSelected ? 'all' : desc.id)
                  }
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-semibold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#161B22] text-[#F1F5F9] border-[#FDE68A] ring-1 ring-[#FDE68A]/40'
                      : effectiveTaxonomyLayer === 'all'
                      ? `${desc.badgeClass} hover:opacity-90`
                      : 'bg-[#0D1117] text-[#94A3B8] border-[#30363D] hover:text-[#F1F5F9]'
                  }`}
                  title={`Click to isolate ${desc.title}`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: desc.accentHex }}
                  />
                  <span>{desc.shortTitle}</span>
                  <span className="font-mono opacity-80">
                    ({nodeCountsByLayer[desc.id]})
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              handleSetLayeringMode('standard');
              handleSetTaxonomyLayer('all');
            }}
            className="ml-1 px-2 py-1 rounded-lg bg-[#161B22] hover:bg-[#30363D] text-[#94A3B8] hover:text-[#F1F5F9] text-[10px] font-medium border border-[#30363D] transition cursor-pointer"
            title="Exit Layering View and return to Standard Flow"
          >
            Reset View
          </button>
        </div>
      )}

      {/* 3D Layer-by-Layer Spatial Simulator OR 2D / Isometric React Flow Core Canvas */}
      {is3dSimMode ? (
        <Layered3dDfdSimulator
          nodes={nodes}
          edges={edges}
          systemName={systemName || 'Enterprise Architecture'}
          showNistOverlay={showNistOverlay}
          onToggleNistOverlay={() => setShowNistOverlay((prev) => !prev)}
          selectedNodeId={selectedNodeId}
          onSelectNode={(nid) => {
            setSelectedNodeId(nid);
            setSelectedEdgeId(null);
          }}
          tracedSourceId={tracedSourceId}
          lineageNodeIds={lineageTrace?.visitedNodes || null}
          onExit3dMode={() => setIs3dSimMode(false)}
          activeFlowMode={activeFlowMode}
          onChangeFlowMode={handleSwitchFlowMode}
        />
      ) : (
        <div
          className="h-full w-full transition-transform duration-500 ease-out"
          style={
            effectiveLayeringMode === 'isometric_stack'
              ? {
                  transform:
                    isoTiltAngle === 'steep'
                      ? 'perspective(2200px) rotateX(46deg) rotateZ(-20deg) scale(0.84)'
                      : isoTiltAngle === 'flat'
                      ? 'perspective(2200px) rotateX(22deg) rotateZ(-8deg) scale(0.94)'
                      : 'perspective(2200px) rotateX(36deg) rotateZ(-14deg) scale(0.88)',
                  transformStyle: 'preserve-3d',
                  transformOrigin: 'center center',
                }
              : undefined
          }
        >
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            onNodeDragStop={onNodeDragStop}
            onEdgeClick={onEdgeClick}
            onPaneClick={onPaneClick}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.15}
            maxZoom={2.5}
            defaultEdgeOptions={{
              type: 'dataContractEdge',
              animated: true,
              markerEnd: {
                type: MarkerType.ArrowClosed,
                color: '#86EFAC',
              },
            }}
            className="dfd-canvas"
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1}
              color="rgba(241, 245, 249, 0.08)"
            />

            <Controls
              className="!bg-[#161B22] !border !border-[#30363D] !rounded-xl !shadow-xl !overflow-hidden [&>button]:!bg-[#161B22] [&>button]:!border-b [&>button]:!border-[#30363D] [&>button]:!text-[#F1F5F9] [&>button:hover]:!bg-[#21262D]"
              showInteractive={false}
            />

            <MiniMap
              nodeColor={getMiniMapNodeColor}
              nodeStrokeWidth={2}
              maskColor="rgba(13, 17, 23, 0.78)"
              className="!bottom-4 !left-4 !rounded-xl !border !border-[#30363D] !bg-[#161B22]/95 !shadow-2xl"
            />
          </ReactFlow>
        </div>
      )}

      {/* Inspector Slide-over Drawer */}
      <NodeDetailsDrawer
        selectedNode={selectedNode}
        selectedEdge={selectedEdge}
        allGroups={groupNodes}
        onClose={() => {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
        }}
        onUpdateNode={handleUpdateNode}
        onUpdateEdge={handleUpdateEdge}
        onDeleteNode={handleDeleteNode}
        onDeleteEdge={handleDeleteEdge}
        onExecuteSourceAction={handleExecuteSourceAction}
      />

      {/* Architecture & Data Quality Validation Panel */}
      <ArchitectureValidationPanel
        summary={validationSummary}
        dqResult={dqLinterResult}
        isOpen={isValidationOpen}
        onClose={() => setIsValidationOpen(false)}
        onSelectNode={(nid) => {
          setSelectedNodeId(nid);
          setSelectedEdgeId(null);
        }}
        onSelectEdge={(eid) => {
          setSelectedEdgeId(eid);
          setSelectedNodeId(null);
        }}
        onExportPdfDossier={() => handleOpenExportStudio('pdf')}
        onExportGovernanceReport={() => handleOpenExportStudio('json')}
        onActUponMismatch={handleActUponMismatch}
        onRemediateAllSources={handleRemediateAllSources}
      />

      {/* Regulatory Impact over Data & IT Architecture Panel */}
      <RegulatoryImpactPanel
        isOpen={isRegulatoryPanelOpen}
        onClose={() => setIsRegulatoryPanelOpen(false)}
        report={regulatoryImpactReport}
        activeFlowMode={activeFlowMode}
        onSwitchFlowMode={handleSwitchFlowMode}
        onAutoRemediateRegulatoryGaps={handleAutoRemediateRegulatoryGaps}
      />

      {/* Enterprise & Modern Data Architecture Frameworks Studio Modal */}
      <EnterpriseArchitectureFrameworksModal
        isOpen={isEaFrameworksOpen}
        onClose={() => setIsEaFrameworksOpen(false)}
        report={eaFrameworksReport}
        onApplyModernAttribute={handleApplyModernAttribute}
        onSelectNodeOnCanvas={(nodeId) => {
          setSelectedNodeId(nodeId);
          setSelectedEdgeId(null);
          const targetNode = nodes.find((n) => n.id === nodeId);
          if (targetNode) {
            reactFlowInstance.setCenter(
              targetNode.position.x + 130,
              targetNode.position.y + 60,
              { zoom: 1.05, duration: 400 }
            );
          }
        }}
      />

      {/* Add Node Modal */}
      <AddNodeModal
        isOpen={isAddNodeOpen}
        onClose={() => setIsAddNodeOpen(false)}
        onAdd={handleAddNode}
        groups={groupNodes}
        initialNodeType={addNodeInitialType}
      />

      {/* Export Studio Modal (PNG, GIF, DFD-spec JSON) */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        nodes={nodes}
        edges={edges}
        linterResult={dqLinterResult}
        systemName={systemName || 'Enterprise DFD Flow'}
        canvasContainerRef={canvasWrapperRef}
        onFitView={() => reactFlowInstance.fitView({ padding: 0.2, duration: 250 })}
        initialTab={exportModalTab}
      />
    </div>
  );
};

export const StructuredDfdCanvas: React.FC<StructuredDfdCanvasProps> = (props) => {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
};
