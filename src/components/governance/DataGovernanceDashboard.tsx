import React, { useState, useMemo, useRef } from 'react';
import {
  AssessmentInputPayload,
  CustomDfdNode,
  CustomDfdEdge,
  DataQualityDimension,
  DfdCategory,
} from '../../types/dfd';
import { AssessmentPreset } from '../../data/sampleAssessments';
import { generateDeterministicDfd } from '../../services/localLlmService';
import { runDeterministicDqLinter } from '../../utils/dqGraphLinter';
import { evaluateEnterpriseArchitectureFrameworks } from '../../utils/enterpriseArchitectureFrameworksEngine';
import {
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  Layers,
  ArrowUpRight,
  Wrench,
  BookOpen,
  CheckCircle2,
  Sparkles,
  Search,
  UserCheck,
  FileCheck2,
  RotateCcw,
  Flag,
} from 'lucide-react';

interface DataGovernanceDashboardProps {
  allFlows: AssessmentPreset[];
  activePayload: AssessmentInputPayload;
  liveNodes: CustomDfdNode[];
  liveEdges: CustomDfdEdge[];
  onSelectFlowAndOpenCanvas: (flow: AssessmentPreset) => void;
  onRemediateActiveFlowOnCanvas: () => void;
  onReturnToCanvas: () => void;
  onUpdateActiveNodes?: (updatedNodes: CustomDfdNode[], toastBanner?: string) => void;
  onInspectNodeOnCanvas?: (nodeLabel: string) => void;
}

export type DamaDmbok2FlagStatus =
  | 'COMPLIANT'
  | 'FLAGGED_MISSING_STEWARDSHIP'
  | 'FLAGGED_MISSING_POLICY'
  | 'FLAGGED_BOTH_MISSING';

export interface DamaDmbok2NodeAuditItem {
  nodeId: string;
  label: string;
  category: DfdCategory;
  nodeType: string;
  classification: string;
  dataStewardship: string;
  dataQualityPolicy: string;
  hasStewardship: boolean;
  hasDqPolicy: boolean;
  isFlagged: boolean;
  flagStatus: DamaDmbok2FlagStatus;
  flagReason: string;
  recommendedStewardship: string;
  recommendedPolicy: string;
}

export function getRecommendedDamaDmbok2Metadata(
  category: DfdCategory,
  label: string
): { recommendedStewardship: string; recommendedPolicy: string } {
  const lower = label.toLowerCase();
  if (category === 'Source') {
    return {
      recommendedStewardship:
        lower.includes('partner') || lower.includes('external') || lower.includes('webhook')
          ? 'External Integration Steward · Third-Party Ingress Governance (DAMA Ch.3)'
          : 'Domain Data Steward · Customer & Channel Ingress (DAMA Ch.3)',
      recommendedPolicy:
        'DAMA-DQP-SRC-01: Mandatory JSON Schema Draft-07 & Origin Attestation Policy (DAMA Ch.13)',
    };
  }
  if (category === 'Operations') {
    return {
      recommendedStewardship:
        lower.includes('ai') || lower.includes('llm') || lower.includes('model') || lower.includes('scoring')
          ? 'AI & Model Risk Data Steward · Algorithmic Governance (DAMA Ch.3 / ISO 42001)'
          : 'Technical Data Steward · Pipeline & Privacy Engineering (DAMA Ch.3)',
      recommendedPolicy:
        'DAMA-DQP-OPS-01: Deterministic Validation, PII Tokenization & DLQ Quarantine Policy (DAMA Ch.13)',
    };
  }
  if (category === 'Child') {
    return {
      recommendedStewardship:
        lower.includes('lake') || lower.includes('analytics') || lower.includes('warehouse')
          ? 'Analytical Domain Steward · Enterprise DW/BI Governance (DAMA Ch.3)'
          : 'Custodial Data Steward · System of Record & Retention (DAMA Ch.3)',
      recommendedPolicy:
        'DAMA-DQP-SINK-01: Referential Integrity, Primary Key Uniqueness & Retention TTL Policy (DAMA Ch.13)',
    };
  }
  return {
    recommendedStewardship:
      'Enterprise Architecture Steward · Security Perimeter & Infrastructure Governance (DAMA Ch.3)',
    recommendedPolicy:
      'DAMA-DQP-INFRA-01: Zero-Trust Boundary Protection & Information Flow Policy (DAMA Ch.13)',
  };
}

export function evaluateNodesDamaDmbok2Compliance(nodes: CustomDfdNode[]): {
  items: DamaDmbok2NodeAuditItem[];
  totalNodes: number;
  compliantCount: number;
  flaggedCount: number;
  bothMissingCount: number;
  missingStewardshipCount: number;
  missingPolicyCount: number;
  stewardshipPopulatedCount: number;
  policyPopulatedCount: number;
  stewardshipCoveragePct: number;
  policyCoveragePct: number;
  overallCompliancePct: number;
} {
  const items: DamaDmbok2NodeAuditItem[] = nodes.map((node) => {
    const category: DfdCategory =
      node.data.category ||
      (node.type === 'sourceNode'
        ? 'Source'
        : node.type === 'childNode'
        ? 'Child'
        : node.type === 'group'
        ? 'Architecture'
        : 'Operations');
    const dataStewardship = (node.data.metadata?.dataStewardship || '').trim();
    const dataQualityPolicy = (node.data.metadata?.dataQualityPolicy || '').trim();
    const hasStewardship = dataStewardship.length > 0;
    const hasDqPolicy = dataQualityPolicy.length > 0;
    const isFlagged = !hasStewardship || !hasDqPolicy;

    let flagStatus: DamaDmbok2FlagStatus = 'COMPLIANT';
    let flagReason = "Compliant: Both 'Data Stewardship' and 'Data Quality Policy' metadata fields are populated.";

    if (!hasStewardship && !hasDqPolicy) {
      flagStatus = 'FLAGGED_BOTH_MISSING';
      flagReason =
        "Flagged (Critical): Unpopulated 'Data Stewardship' and 'Data Quality Policy' metadata fields.";
    } else if (!hasStewardship) {
      flagStatus = 'FLAGGED_MISSING_STEWARDSHIP';
      flagReason =
        "Flagged (Warning): Missing 'Data Stewardship' owner assignment in node metadata.";
    } else if (!hasDqPolicy) {
      flagStatus = 'FLAGGED_MISSING_POLICY';
      flagReason =
        "Flagged (Warning): Missing 'Data Quality Policy' specification in node metadata.";
    }

    const { recommendedStewardship, recommendedPolicy } = getRecommendedDamaDmbok2Metadata(
      category,
      node.data.label
    );

    return {
      nodeId: node.id,
      label: node.data.label,
      category,
      nodeType: node.type || 'operationNode',
      classification: node.data.metadata?.dataClassification || 'INTERNAL',
      dataStewardship,
      dataQualityPolicy,
      hasStewardship,
      hasDqPolicy,
      isFlagged,
      flagStatus,
      flagReason,
      recommendedStewardship,
      recommendedPolicy,
    };
  });

  const totalNodes = items.length;
  const compliantCount = items.filter((i) => !i.isFlagged).length;
  const flaggedCount = items.filter((i) => i.isFlagged).length;
  const bothMissingCount = items.filter((i) => i.flagStatus === 'FLAGGED_BOTH_MISSING').length;
  const missingStewardshipCount = items.filter((i) => !i.hasStewardship).length;
  const missingPolicyCount = items.filter((i) => !i.hasDqPolicy).length;
  const stewardshipPopulatedCount = items.filter((i) => i.hasStewardship).length;
  const policyPopulatedCount = items.filter((i) => i.hasDqPolicy).length;

  const stewardshipCoveragePct =
    totalNodes > 0 ? Math.round((stewardshipPopulatedCount / totalNodes) * 100) : 100;
  const policyCoveragePct =
    totalNodes > 0 ? Math.round((policyPopulatedCount / totalNodes) * 100) : 100;
  const overallCompliancePct =
    totalNodes > 0
      ? Math.round(
          ((stewardshipPopulatedCount + policyPopulatedCount) / (totalNodes * 2)) * 100
        )
      : 100;

  return {
    items,
    totalNodes,
    compliantCount,
    flaggedCount,
    bothMissingCount,
    missingStewardshipCount,
    missingPolicyCount,
    stewardshipPopulatedCount,
    policyPopulatedCount,
    stewardshipCoveragePct,
    policyCoveragePct,
    overallCompliancePct,
  };
}

const DAMA_SIX_DIMENSIONS: {
  id: DataQualityDimension;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'Completeness',
    shortLabel: 'Completeness',
    description: 'Mandatory schema attributes, NOT NULL assertions, and full ingestion capture.',
  },
  {
    id: 'Accuracy',
    shortLabel: 'Accuracy',
    description: 'Cryptographic integrity, verified source origin, and authoritative reference alignment.',
  },
  {
    id: 'Validity',
    shortLabel: 'Validity',
    description: 'Strict schema contract conformance (Avro, Protobuf, JSON Schema Draft-07).',
  },
  {
    id: 'Consistency',
    shortLabel: 'Consistency',
    description: 'Cross-stratum referential integrity, semantic Data Fabric parity, and idempotent sinks.',
  },
  {
    id: 'Uniqueness',
    shortLabel: 'Uniqueness',
    description: 'Primary key deduplication, golden principal resolution, and replay protection.',
  },
  {
    id: 'Timeliness',
    shortLabel: 'Timeliness',
    description: 'Sub-second streaming watermarks (<150ms–500ms) and SLA contract adherence.',
  },
];

const FLOW_PALETTE = [
  '#38bdf8', // sky-400
  '#a855f7', // purple-500
  '#f59e0b', // amber-500
  '#ec4899', // pink-500
  '#14b8a6', // teal-500
  '#818cf8', // indigo-400
];

interface EvaluatedFlowRecord {
  preset: AssessmentPreset;
  isCurrentWorkspace: boolean;
  overallDqScore: number;
  damaWheelScore: number;
  damaDmbok2CompliancePct: number;
  damaDmbok2FlaggedNodes: number;
  zachmanScore: number;
  togafScore: number;
  modernScore: number;
  criticalCount: number;
  warnCount: number;
  nodeCount: number;
  edgeCount: number;
  sixDimensionScores: Record<DataQualityDimension, number>;
  knowledgeAreaScores: {
    id: string;
    areaNumber: number;
    name: string;
    shortName: string;
    score: number;
  }[];
}

export const DataGovernanceDashboard: React.FC<DataGovernanceDashboardProps> = ({
  allFlows,
  activePayload,
  liveNodes,
  liveEdges,
  onSelectFlowAndOpenCanvas,
  onRemediateActiveFlowOnCanvas,
  onReturnToCanvas,
  onUpdateActiveNodes,
  onInspectNodeOnCanvas,
}) => {
  const [radarMode, setRadarMode] = useState<'six_dimensions' | 'eleven_knowledge_areas'>(
    'six_dimensions'
  );
  const [selectedAxisIndex, setSelectedAxisIndex] = useState<number>(0);
  const [comparedFlowIds, setComparedFlowIds] = useState<string[]>(() =>
    allFlows.slice(0, 3).map((f) => f.id)
  );

  // DAMA-DMBOK 2 Compliance Check filter & search states
  const [dmbokFilter, setDmbokFilter] = useState<
    'all' | 'flagged' | 'missing_stewardship' | 'missing_policy' | 'compliant'
  >('all');
  const [dmbokSearch, setDmbokSearch] = useState<string>('');
  const dmbokSectionRef = useRef<HTMLDivElement>(null);

  // Resolve effective active nodes for the DAMA-DMBOK 2 Compliance Check
  const activeWorkspaceNodes: CustomDfdNode[] = useMemo(() => {
    if (liveNodes && liveNodes.length > 0) {
      return liveNodes;
    }
    const raw = generateDeterministicDfd(activePayload);
    return raw.nodes as CustomDfdNode[];
  }, [liveNodes, activePayload]);

  // Run DAMA-DMBOK 2 Compliance Check on active workspace nodes
  const activeDmbok2Report = useMemo(
    () => evaluateNodesDamaDmbok2Compliance(activeWorkspaceNodes),
    [activeWorkspaceNodes]
  );

  // Filtered nodes for the DAMA-DMBOK 2 Compliance Check table
  const filteredDmbok2Items = useMemo(() => {
    const q = dmbokSearch.trim().toLowerCase();
    return activeDmbok2Report.items.filter((item) => {
      if (dmbokFilter === 'flagged' && !item.isFlagged) return false;
      if (dmbokFilter === 'missing_stewardship' && item.hasStewardship) return false;
      if (dmbokFilter === 'missing_policy' && item.hasDqPolicy) return false;
      if (dmbokFilter === 'compliant' && item.isFlagged) return false;

      if (q) {
        const hay = `${item.label} ${item.category} ${item.classification} ${item.dataStewardship} ${item.dataQualityPolicy}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [activeDmbok2Report.items, dmbokFilter, dmbokSearch]);

  // Handlers for updating node 'Data Stewardship' and 'Data Quality Policy' metadata
  const handleUpdateSingleNodeDmbokMetadata = (
    nodeId: string,
    updates: { dataStewardship?: string; dataQualityPolicy?: string },
    toastBanner?: string
  ) => {
    if (!onUpdateActiveNodes) return;
    const nextNodes = activeWorkspaceNodes.map((n) => {
      if (n.id !== nodeId) return n;
      return {
        ...n,
        data: {
          ...n.data,
          metadata: {
            ...n.data.metadata,
            ...(updates.dataStewardship !== undefined
              ? { dataStewardship: updates.dataStewardship }
              : {}),
            ...(updates.dataQualityPolicy !== undefined
              ? { dataQualityPolicy: updates.dataQualityPolicy }
              : {}),
          },
        },
      };
    });
    onUpdateActiveNodes(nextNodes, toastBanner);
  };

  const handleAutoPopulateAllFlaggedNodes = () => {
    if (!onUpdateActiveNodes) return;
    let remediatedCount = 0;
    const nextNodes = activeWorkspaceNodes.map((n) => {
      const cat: DfdCategory =
        n.data.category ||
        (n.type === 'sourceNode'
          ? 'Source'
          : n.type === 'childNode'
          ? 'Child'
          : n.type === 'group'
          ? 'Architecture'
          : 'Operations');
      const curSteward = (n.data.metadata?.dataStewardship || '').trim();
      const curPolicy = (n.data.metadata?.dataQualityPolicy || '').trim();
      if (curSteward && curPolicy) return n;

      remediatedCount++;
      const { recommendedStewardship, recommendedPolicy } = getRecommendedDamaDmbok2Metadata(
        cat,
        n.data.label
      );
      return {
        ...n,
        data: {
          ...n.data,
          metadata: {
            ...n.data.metadata,
            dataStewardship: curSteward || recommendedStewardship,
            dataQualityPolicy: curPolicy || recommendedPolicy,
          },
        },
      };
    });
    onUpdateActiveNodes(
      nextNodes,
      `✓ DAMA-DMBOK 2 Compliance: Populated Data Stewardship & Data Quality Policy across ${remediatedCount} flagged node(s)`
    );
  };

  const handleResetDemoFlags = () => {
    if (!onUpdateActiveNodes) return;
    const freshBaseline = generateDeterministicDfd(activePayload).nodes as CustomDfdNode[];
    const metaById = new Map<string, { dataStewardship?: string; dataQualityPolicy?: string }>();
    freshBaseline.forEach((fn) => {
      metaById.set(fn.id, {
        dataStewardship: fn.data.metadata?.dataStewardship,
        dataQualityPolicy: fn.data.metadata?.dataQualityPolicy,
      });
    });

    const nextNodes = activeWorkspaceNodes.map((n, idx) => {
      const baselineMeta = metaById.get(n.id);
      return {
        ...n,
        data: {
          ...n.data,
          metadata: {
            ...n.data.metadata,
            dataStewardship:
              baselineMeta !== undefined
                ? baselineMeta.dataStewardship
                : idx % 2 === 0
                ? n.data.metadata?.dataStewardship
                : undefined,
            dataQualityPolicy:
              baselineMeta !== undefined
                ? baselineMeta.dataQualityPolicy
                : idx % 3 === 0
                ? n.data.metadata?.dataQualityPolicy
                : undefined,
          },
        },
      };
    });
    onUpdateActiveNodes(
      nextNodes,
      'Restored baseline DAMA-DMBOK 2 audit state with unpopulated node flags'
    );
  };

  // Evaluate every flow in allFlows (using liveNodes/liveEdges for the currently active flow)
  const evaluatedFlows: EvaluatedFlowRecord[] = useMemo(() => {
    const activeAssessmentId = activePayload.metadata?.assessmentId;

    return allFlows.map((preset) => {
      const isCurrent =
        preset.payload.metadata?.assessmentId === activeAssessmentId ||
        preset.payload.metadata?.systemName === activePayload.metadata?.systemName;

      let flowNodes: CustomDfdNode[];
      let flowEdges: CustomDfdEdge[];
      const effectivePayload = isCurrent ? activePayload : preset.payload;

      if (isCurrent && liveNodes.length > 0) {
        flowNodes = liveNodes;
        flowEdges = liveEdges;
      } else {
        const raw = generateDeterministicDfd(effectivePayload);
        flowNodes = raw.nodes as CustomDfdNode[];
        flowEdges = raw.edges as CustomDfdEdge[];
      }

      const linted = runDeterministicDqLinter(flowNodes, flowEdges);
      const dmbok2Eval = evaluateNodesDamaDmbok2Compliance(linted.nodes);
      const eaReport = evaluateEnterpriseArchitectureFrameworks(
        linted.nodes,
        linted.edges,
        effectivePayload
      );

      // Compute exact per-dimension score (0-100) across the 6 DAMA dimensions for this flow
      const sixDimensionScores: Record<DataQualityDimension, number> = {
        Completeness: 92,
        Accuracy: 90,
        Validity: 91,
        Consistency: 89,
        Uniqueness: 90,
        Timeliness: 93,
      };

      DAMA_SIX_DIMENSIONS.forEach(({ id: dim }) => {
        let total = 0;
        let pass = 0;
        let warn = 0;
        let crit = 0;

        linted.nodes.forEach((n) => {
          if (n.type === 'group') return;
          const rules = n.data.dataQuality?.rules || [];
          rules.forEach((r) => {
            if (r.dimension === dim) {
              total++;
              if (r.status === 'PASS') pass++;
              else if (r.status === 'WARN') warn++;
              else crit++;
            }
          });
        });

        if (total > 0) {
          const weighted = (pass * 100 + warn * 68 + crit * 28) / total;
          sixDimensionScores[dim] = Math.round(weighted);
        } else {
          const penalty = linted.summary.criticalCount * 9 + linted.summary.warnCount * 3;
          sixDimensionScores[dim] = Math.max(
            52,
            Math.min(99, linted.summary.overallHealthScore - penalty + (dim.length % 5))
          );
        }
      });

      const knowledgeAreaScores = eaReport.damaKnowledgeAreas.map((ka) => {
        const shortNames: Record<number, string> = {
          1: 'Governance',
          2: 'Architecture',
          3: 'Modeling',
          4: 'Storage & Ops',
          5: 'Security',
          6: 'Integration/ELT',
          7: 'Doc & Content',
          8: 'Master Data',
          9: 'DW & BI',
          10: 'Metadata/Fabric',
          11: 'Data Quality',
        };
        const healthDelta = Math.round((linted.summary.overallHealthScore - 90) * 0.35);
        const adjustedScore = Math.max(55, Math.min(99, ka.score + healthDelta));
        return {
          id: ka.id,
          areaNumber: ka.areaNumber,
          name: ka.name,
          shortName: shortNames[ka.areaNumber] || ka.name,
          score: adjustedScore,
        };
      });

      return {
        preset,
        isCurrentWorkspace: isCurrent,
        overallDqScore: linted.summary.overallHealthScore,
        damaWheelScore: Math.round(
          knowledgeAreaScores.reduce((acc, k) => acc + k.score, 0) /
            knowledgeAreaScores.length
        ),
        damaDmbok2CompliancePct: dmbok2Eval.overallCompliancePct,
        damaDmbok2FlaggedNodes: dmbok2Eval.flaggedCount,
        zachmanScore: eaReport.zachmanScore,
        togafScore: eaReport.togafScore,
        modernScore: eaReport.modernArchitectureScore,
        criticalCount: linted.summary.criticalCount,
        warnCount: linted.summary.warnCount,
        nodeCount: linted.nodes.filter((n) => n.type !== 'group').length,
        edgeCount: linted.edges.length,
        sixDimensionScores,
        knowledgeAreaScores,
      };
    });
  }, [allFlows, activePayload, liveNodes, liveEdges]);

  // Compute Aggregated Portfolio Averages across all active flows
  const portfolioAggregates = useMemo(() => {
    const count = Math.max(1, evaluatedFlows.length);
    const avgOverallDq = Math.round(
      evaluatedFlows.reduce((s, f) => s + f.overallDqScore, 0) / count
    );
    const avgDamaWheel = Math.round(
      evaluatedFlows.reduce((s, f) => s + f.damaWheelScore, 0) / count
    );
    const totalCrit = evaluatedFlows.reduce((s, f) => s + f.criticalCount, 0);
    const totalWarn = evaluatedFlows.reduce((s, f) => s + f.warnCount, 0);

    const avgSixDimensions: Record<DataQualityDimension, number> = {
      Completeness: 0,
      Accuracy: 0,
      Validity: 0,
      Consistency: 0,
      Uniqueness: 0,
      Timeliness: 0,
    };
    DAMA_SIX_DIMENSIONS.forEach(({ id }) => {
      avgSixDimensions[id] = Math.round(
        evaluatedFlows.reduce((s, f) => s + f.sixDimensionScores[id], 0) / count
      );
    });

    const firstKaList = evaluatedFlows[0]?.knowledgeAreaScores || [];
    const avgKnowledgeAreas = firstKaList.map((ka, idx) => ({
      ...ka,
      score: Math.round(
        evaluatedFlows.reduce(
          (s, f) => s + (f.knowledgeAreaScores[idx]?.score ?? 90),
          0
        ) / count
      ),
    }));

    return {
      avgOverallDq,
      avgDamaWheel,
      totalCrit,
      totalWarn,
      avgSixDimensions,
      avgKnowledgeAreas,
    };
  }, [evaluatedFlows]);

  // Build radar axes for current radarMode
  const radarAxes = useMemo(() => {
    if (radarMode === 'six_dimensions') {
      return DAMA_SIX_DIMENSIONS.map((d) => ({
        key: d.id,
        label: d.shortLabel,
        fullTitle: `DAMA Dimension: ${d.id}`,
        description: d.description,
        portfolioScore: portfolioAggregates.avgSixDimensions[d.id],
        getFlowScore: (f: EvaluatedFlowRecord) => f.sixDimensionScores[d.id],
      }));
    }
    return portfolioAggregates.avgKnowledgeAreas.map((ka, idx) => ({
      key: ka.id,
      label: `${ka.areaNumber}. ${ka.shortName}`,
      fullTitle: `DAMA-DMBOK2 Area #${ka.areaNumber}: ${ka.name}`,
      description: `Aggregated compliance posture across all ${evaluatedFlows.length} enterprise data flows for ${ka.name}.`,
      portfolioScore: ka.score,
      getFlowScore: (f: EvaluatedFlowRecord) => f.knowledgeAreaScores[idx]?.score ?? 90,
    }));
  }, [radarMode, portfolioAggregates, evaluatedFlows.length]);

  const toggleComparedFlow = (flowId: string) => {
    setComparedFlowIds((prev) =>
      prev.includes(flowId) ? prev.filter((id) => id !== flowId) : [...prev, flowId]
    );
  };

  // Radar SVG geometry helpers
  const svgSize = 440;
  const center = svgSize / 2;
  const maxRadius = 152;
  const ringLevels = [25, 50, 75, 100];

  const getCoordinatesForValue = (axisIndex: number, totalAxes: number, value: number) => {
    const angle = (Math.PI * 2 * axisIndex) / totalAxes - Math.PI / 2;
    const radius = (Math.max(0, Math.min(100, value)) / 100) * maxRadius;
    return {
      x: center + radius * Math.cos(angle),
      y: center + radius * Math.sin(angle),
      angle,
    };
  };

  const buildPolygonPoints = (values: number[]) => {
    return values
      .map((val, idx) => {
        const pt = getCoordinatesForValue(idx, values.length, val);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');
  };

  const portfolioPolygonPoints = buildPolygonPoints(
    radarAxes.map((a) => a.portfolioScore)
  );

  const safeSelectedAxis = radarAxes[selectedAxisIndex] || radarAxes[0];

  return (
    <div className="flex-1 h-full overflow-y-auto bg-slate-950 text-slate-100 p-4 sm:p-6 pb-20">
      <div className="max-w-[1920px] mx-auto space-y-6">
        {/* Top Header & Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
              <BookOpen className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white tracking-tight">
                DAMA-DMBOK2 Enterprise Data Governance &amp; Radar Telemetry
              </h2>
              <p className="text-xs text-slate-400">
                Aggregated DAMA-DMBOK2 compliance scores across all {evaluatedFlows.length} active flows · Node Stewardship &amp; Data Quality Policy Audit
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                dmbokSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                activeDmbok2Report.flaggedCount > 0
                  ? 'bg-amber-950/60 hover:bg-amber-900/70 text-amber-200 border-amber-500/50'
                  : 'bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-200 border-emerald-500/50'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>
                DAMA-DMBOK 2 Check:{' '}
                {activeDmbok2Report.flaggedCount > 0
                  ? `${activeDmbok2Report.flaggedCount} Flagged Node(s)`
                  : '100% Compliant'}
              </span>
            </button>

            {/* Radar Axis Mode Switcher */}
            <div className="flex items-center rounded-xl bg-slate-900 border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setRadarMode('six_dimensions');
                  setSelectedAxisIndex(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  radarMode === 'six_dimensions'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                6 Core DQ Dimensions
              </button>
              <button
                type="button"
                onClick={() => {
                  setRadarMode('eleven_knowledge_areas');
                  setSelectedAxisIndex(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  radarMode === 'eleven_knowledge_areas'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                11 Knowledge Wheel Areas
              </button>
            </div>

            <button
              type="button"
              onClick={onReturnToCanvas}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span>Back to DFD Canvas</span>
            </button>
          </div>
        </div>

        {/* Top KPI Summary Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">
              Portfolio DAMA 6-Dimension Avg
            </div>
            <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
              <span className="text-2xl font-bold text-emerald-400">
                {portfolioAggregates.avgOverallDq}%
              </span>
              <span className="text-xs text-slate-400">
                Across {evaluatedFlows.length} Active Flows
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">
              DAMA-DMBOK2 11-Area Maturity
            </div>
            <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
              <span className="text-2xl font-bold text-indigo-300">
                {portfolioAggregates.avgDamaWheel}%
              </span>
              <span className="text-xs text-slate-400">
                Knowledge Wheel Index
              </span>
            </div>
          </div>

          <div
            onClick={() =>
              dmbokSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="rounded-xl border border-slate-800 hover:border-emerald-500/50 bg-slate-900/70 p-4 cursor-pointer transition"
            title="Click to jump to DAMA-DMBOK 2 Compliance Check (Data Stewardship & Data Quality Policy)"
          >
            <div className="text-xs text-slate-400 flex items-center justify-between">
              <span>DAMA-DMBOK 2 Compliance</span>
              <span className="text-[10px] font-mono text-emerald-400">Steward + Policy</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
              <span
                className={`text-2xl font-bold ${
                  activeDmbok2Report.flaggedCount === 0
                    ? 'text-emerald-400'
                    : activeDmbok2Report.bothMissingCount > 0
                    ? 'text-rose-400'
                    : 'text-amber-300'
                }`}
              >
                {activeDmbok2Report.flaggedCount} Flagged
              </span>
              <span className="text-xs text-slate-400">
                {activeDmbok2Report.compliantCount}/{activeDmbok2Report.totalNodes} Compliant ({activeDmbok2Report.overallCompliancePct}%)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-xs text-slate-400">
              Active Contract &amp; DQ Violations
            </div>
            <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
              <span
                className={`text-2xl font-bold ${
                  portfolioAggregates.totalCrit > 0
                    ? 'text-rose-400'
                    : portfolioAggregates.totalWarn > 0
                    ? 'text-amber-300'
                    : 'text-emerald-400'
                }`}
              >
                {portfolioAggregates.totalCrit} Crit · {portfolioAggregates.totalWarn} Warn
              </span>
              <span className="text-xs text-slate-400">
                Portfolio-Wide
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col justify-between">
            <div className="text-xs text-slate-400">
              Active Workspace Self-Healing
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-slate-300 truncate">
                {activePayload.metadata?.systemName || 'Current Flow'}
              </span>
              <button
                type="button"
                onClick={onRemediateActiveFlowOnCanvas}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                title="Auto-remediate DAMA contract violations on the active canvas"
              >
                <Wrench className="w-3 h-3" />
                <span>Heal Active Flow</span>
              </button>
            </div>
          </div>
        </div>

        {/* =====================================================================
            DAMA-DMBOK 2 COMPLIANCE CHECK (NODE METADATA AUDIT: DATA STEWARDSHIP & DATA QUALITY POLICY)
           ===================================================================== */}
        <div
          ref={dmbokSectionRef}
          className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden shadow-lg"
        >
          {/* Section Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-800 bg-slate-950/60">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  activeDmbok2Report.flaggedCount === 0
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : activeDmbok2Report.bothMissingCount > 0
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                }`}
              >
                {activeDmbok2Report.flaggedCount === 0 ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : (
                  <ShieldAlert className="w-5 h-5" />
                )}
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                    DAMA-DMBOK 2 Compliance Check — Node Metadata Audit
                  </h3>
                  <span
                    className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                      activeDmbok2Report.flaggedCount === 0
                        ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                        : activeDmbok2Report.bothMissingCount > 0
                        ? 'bg-rose-950/80 border-rose-500/40 text-rose-300'
                        : 'bg-amber-950/80 border-amber-500/40 text-amber-300'
                    }`}
                  >
                    {activeDmbok2Report.flaggedCount === 0
                      ? 'ALL NODES COMPLIANT'
                      : `${activeDmbok2Report.flaggedCount} OF ${activeDmbok2Report.totalNodes} NODES FLAGGED`}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Audits every node in <span className="text-slate-200 font-semibold">{activePayload.metadata?.systemName || 'Active Flow'}</span> and flags nodes missing populated <code className="text-emerald-300 font-mono">Data Stewardship</code> (DAMA Ch.3 Data Governance) or <code className="text-sky-300 font-mono">Data Quality Policy</code> (DAMA Ch.13 Data Quality) metadata fields.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeDmbok2Report.flaggedCount > 0 && onUpdateActiveNodes && (
                <button
                  type="button"
                  onClick={handleAutoPopulateAllFlaggedNodes}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                  title="Automatically populate missing Data Stewardship and Data Quality Policy metadata on all flagged nodes"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    Auto-Populate All Flagged Nodes ({activeDmbok2Report.flaggedCount})
                  </span>
                </button>
              )}

              {activeDmbok2Report.flaggedCount === 0 && onUpdateActiveNodes && (
                <button
                  type="button"
                  onClick={handleResetDemoFlags}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-medium transition cursor-pointer"
                  title="Restore baseline unpopulated metadata flags for audit simulation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Audit Flags</span>
                </button>
              )}
            </div>
          </div>

          {/* 4-Card Telemetry Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-950/40 border-b border-slate-800/80">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>DAMA-DMBOK 2 Metadata Score</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-bold text-white">
                  {activeDmbok2Report.overallCompliancePct}%
                </span>
                <span className="text-[11px] text-emerald-400">
                  {activeDmbok2Report.compliantCount}/{activeDmbok2Report.totalNodes} Nodes Fully Compliant
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 rounded-full transition-all duration-300"
                  style={{ width: `${activeDmbok2Report.overallCompliancePct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Flagged Nodes (Action Required)</span>
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                <span
                  className={`text-xl font-bold ${
                    activeDmbok2Report.flaggedCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {activeDmbok2Report.flaggedCount} Flagged
                </span>
                <span className="text-[11px] text-slate-400">
                  {activeDmbok2Report.bothMissingCount} Both Missing ·{' '}
                  {activeDmbok2Report.flaggedCount - activeDmbok2Report.bothMissingCount} Partial
                </span>
              </div>
              <div className="mt-2 text-[11px] text-slate-400 truncate">
                {activeDmbok2Report.flaggedCount === 0
                  ? 'Zero unpopulated governance fields remaining'
                  : 'Nodes missing Data Stewardship or Data Quality Policy'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>&lsquo;Data Stewardship&rsquo; Populated</span>
                <UserCheck className="w-4 h-4 text-teal-400" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-bold text-teal-300">
                  {activeDmbok2Report.stewardshipCoveragePct}%
                </span>
                <span className="text-[11px] text-slate-400">
                  {activeDmbok2Report.stewardshipPopulatedCount}/{activeDmbok2Report.totalNodes} Populated ({activeDmbok2Report.missingStewardshipCount} Missing)
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-teal-400 rounded-full transition-all duration-300"
                  style={{ width: `${activeDmbok2Report.stewardshipCoveragePct}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>&lsquo;Data Quality Policy&rsquo; Populated</span>
                <FileCheck2 className="w-4 h-4 text-sky-400" />
              </div>
              <div className="mt-1.5 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-xl font-bold text-sky-300">
                  {activeDmbok2Report.policyCoveragePct}%
                </span>
                <span className="text-[11px] text-slate-400">
                  {activeDmbok2Report.policyPopulatedCount}/{activeDmbok2Report.totalNodes} Populated ({activeDmbok2Report.missingPolicyCount} Missing)
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 rounded-full transition-all duration-300"
                  style={{ width: `${activeDmbok2Report.policyCoveragePct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Filter Tabs & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-slate-800 bg-slate-900/90">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDmbokFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  dmbokFilter === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                All Nodes ({activeDmbok2Report.totalNodes})
              </button>
              <button
                type="button"
                onClick={() => setDmbokFilter('flagged')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  dmbokFilter === 'flagged'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-950 text-rose-300 hover:bg-rose-950/50 border border-rose-500/30'
                }`}
              >
                Flagged Nodes ({activeDmbok2Report.flaggedCount})
              </button>
              <button
                type="button"
                onClick={() => setDmbokFilter('missing_stewardship')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  dmbokFilter === 'missing_stewardship'
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-950 text-amber-300 hover:bg-amber-950/40 border border-amber-500/30'
                }`}
              >
                Missing Data Stewardship ({activeDmbok2Report.missingStewardshipCount})
              </button>
              <button
                type="button"
                onClick={() => setDmbokFilter('missing_policy')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  dmbokFilter === 'missing_policy'
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-950 text-amber-300 hover:bg-amber-950/40 border border-amber-500/30'
                }`}
              >
                Missing Data Quality Policy ({activeDmbok2Report.missingPolicyCount})
              </button>
              <button
                type="button"
                onClick={() => setDmbokFilter('compliant')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  dmbokFilter === 'compliant'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-950 text-emerald-300 hover:bg-emerald-950/40 border border-emerald-500/30'
                }`}
              >
                Compliant ({activeDmbok2Report.compliantCount})
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={dmbokSearch}
                onChange={(e) => setDmbokSearch(e.target.value)}
                placeholder="Filter by node, steward, or policy..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Node Audit Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/80 text-slate-400 font-semibold">
                  <th className="py-3 px-4">Node &amp; 5-Layer Stratum</th>
                  <th className="py-3 px-3">DAMA-DMBOK 2 Check Status</th>
                  <th className="py-3 px-3 min-w-[260px]">
                    Data Stewardship Metadata (<code className="text-teal-300 font-mono">dataStewardship</code>)
                  </th>
                  <th className="py-3 px-3 min-w-[280px]">
                    Data Quality Policy Metadata (<code className="text-sky-300 font-mono">dataQualityPolicy</code>)
                  </th>
                  <th className="py-3 px-4 text-right">Governance Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredDmbok2Items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No nodes match the current DAMA-DMBOK 2 filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredDmbok2Items.map((item) => {
                    const isBothMissing = item.flagStatus === 'FLAGGED_BOTH_MISSING';
                    return (
                      <tr
                        key={item.nodeId}
                        className={`transition ${
                          isBothMissing
                            ? 'bg-rose-950/15 hover:bg-rose-950/25'
                            : item.isFlagged
                            ? 'bg-amber-950/15 hover:bg-amber-950/25'
                            : 'hover:bg-slate-900/70'
                        }`}
                      >
                        {/* Node Name & Category */}
                        <td className="py-3 px-4 align-top">
                          <div className="font-semibold text-white flex items-center gap-2">
                            <span>{item.label}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                              {item.category}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 text-indigo-300 border border-slate-800">
                              {item.classification}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              #{item.nodeId}
                            </span>
                          </div>
                        </td>

                        {/* DAMA-DMBOK 2 Flag Status */}
                        <td className="py-3 px-3 align-top">
                          {item.flagStatus === 'COMPLIANT' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>COMPLIANT</span>
                            </span>
                          ) : item.flagStatus === 'FLAGGED_BOTH_MISSING' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/80 border border-rose-500/50 text-rose-300 font-mono text-[11px] font-bold">
                              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              <span>FLAGGED · BOTH MISSING</span>
                            </span>
                          ) : item.flagStatus === 'FLAGGED_MISSING_STEWARDSHIP' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-950/80 border border-amber-500/50 text-amber-300 font-mono text-[11px] font-bold">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>FLAGGED · NO STEWARDSHIP</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-950/80 border border-amber-500/50 text-amber-300 font-mono text-[11px] font-bold">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>FLAGGED · NO DQ POLICY</span>
                            </span>
                          )}
                          <div className="text-[10.5px] text-slate-400 mt-1 max-w-[230px] leading-snug">
                            {item.flagReason}
                          </div>
                        </td>

                        {/* Data Stewardship Metadata Input & Flag */}
                        <td className="py-3 px-3 align-top">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-[10px] font-mono font-semibold flex items-center gap-1 ${
                                  item.hasStewardship ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {item.hasStewardship ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Populated</span>
                                  </>
                                ) : (
                                  <>
                                    <ShieldAlert className="w-3 h-3" />
                                    <span>FLAGGED: Unpopulated</span>
                                  </>
                                )}
                              </span>
                              {!item.hasStewardship && onUpdateActiveNodes && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateSingleNodeDmbokMetadata(
                                      item.nodeId,
                                      { dataStewardship: item.recommendedStewardship },
                                      `✓ Assigned Data Stewardship on "${item.label}"`
                                    )
                                  }
                                  className="text-[10px] font-mono text-teal-400 hover:text-teal-300 underline cursor-pointer"
                                >
                                  + Assign Default Steward
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={item.dataStewardship}
                              onChange={(e) =>
                                handleUpdateSingleNodeDmbokMetadata(item.nodeId, {
                                  dataStewardship: e.target.value,
                                })
                              }
                              placeholder="Unpopulated — Enter Data Stewardship owner..."
                              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs bg-slate-950 text-slate-100 focus:outline-none transition ${
                                item.hasStewardship
                                  ? 'border-slate-700 focus:border-teal-400'
                                  : 'border-rose-500/60 bg-rose-950/20 placeholder:text-rose-300/60 focus:border-rose-400'
                              }`}
                            />
                          </div>
                        </td>

                        {/* Data Quality Policy Metadata Input & Flag */}
                        <td className="py-3 px-3 align-top">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span
                                className={`text-[10px] font-mono font-semibold flex items-center gap-1 ${
                                  item.hasDqPolicy ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {item.hasDqPolicy ? (
                                  <>
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Populated</span>
                                  </>
                                ) : (
                                  <>
                                    <ShieldAlert className="w-3 h-3" />
                                    <span>FLAGGED: Unpopulated</span>
                                  </>
                                )}
                              </span>
                              {!item.hasDqPolicy && onUpdateActiveNodes && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateSingleNodeDmbokMetadata(
                                      item.nodeId,
                                      { dataQualityPolicy: item.recommendedPolicy },
                                      `✓ Assigned Data Quality Policy on "${item.label}"`
                                    )
                                  }
                                  className="text-[10px] font-mono text-sky-400 hover:text-sky-300 underline cursor-pointer"
                                >
                                  + Assign Default Policy
                                </button>
                              )}
                            </div>
                            <input
                              type="text"
                              value={item.dataQualityPolicy}
                              onChange={(e) =>
                                handleUpdateSingleNodeDmbokMetadata(item.nodeId, {
                                  dataQualityPolicy: e.target.value,
                                })
                              }
                              placeholder="Unpopulated — Enter Data Quality Policy..."
                              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs bg-slate-950 text-slate-100 focus:outline-none transition ${
                                item.hasDqPolicy
                                  ? 'border-slate-700 focus:border-sky-400'
                                  : 'border-rose-500/60 bg-rose-950/20 placeholder:text-rose-300/60 focus:border-rose-400'
                              }`}
                            />
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 align-top text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {item.isFlagged && onUpdateActiveNodes && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSingleNodeDmbokMetadata(
                                    item.nodeId,
                                    {
                                      dataStewardship:
                                        item.dataStewardship || item.recommendedStewardship,
                                      dataQualityPolicy:
                                        item.dataQualityPolicy || item.recommendedPolicy,
                                    },
                                    `✓ Remediated DAMA-DMBOK 2 metadata on "${item.label}"`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition cursor-pointer"
                                title="Populate missing Data Stewardship and Data Quality Policy for this node"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>Auto-Fill</span>
                              </button>
                            )}

                            {!item.isFlagged && onUpdateActiveNodes && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSingleNodeDmbokMetadata(
                                    item.nodeId,
                                    {
                                      dataStewardship: '',
                                      dataQualityPolicy: '',
                                    },
                                    `Cleared DAMA-DMBOK 2 metadata on "${item.label}" — Node is now Flagged`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-500/40 text-[11px] transition cursor-pointer"
                                title="Clear metadata fields to test DAMA-DMBOK 2 flagging"
                              >
                                <span>Clear</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                if (onInspectNodeOnCanvas) {
                                  onInspectNodeOnCanvas(item.label);
                                } else {
                                  onReturnToCanvas();
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white text-[11px] font-medium transition cursor-pointer"
                              title="Focus and inspect this node on the interactive DFD Canvas"
                            >
                              <span>Canvas</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Main Radar Chart + Dimension Breakdown Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Interactive SVG Radar Chart & Flow Overlay Controls */}
          <div className="xl:col-span-7 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {radarMode === 'six_dimensions'
                    ? 'Aggregated DAMA-DMBOK2 6-Dimension Compliance Radar'
                    : 'Aggregated DAMA-DMBOK2 11 Knowledge Wheel Areas Radar'}
                </h3>
                <p className="text-xs text-slate-400">
                  Solid emerald polygon shows the aggregated portfolio average; toggle individual flows below to overlay their compliance profiles.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" />
                  Portfolio Avg (
                  {radarMode === 'six_dimensions'
                    ? portfolioAggregates.avgOverallDq
                    : portfolioAggregates.avgDamaWheel}
                  %)
                </span>
              </div>
            </div>

            {/* SVG Radar Visualization */}
            <div className="flex items-center justify-center bg-slate-950/80 rounded-xl border border-slate-800/80 py-4">
              <svg
                viewBox={`0 0 ${svgSize} ${svgSize}`}
                className="w-full max-w-[440px] h-auto select-none overflow-visible"
                role="img"
                aria-label="DAMA-DMBOK2 Compliance Radar Chart"
              >
                {/* Concentric Reference Polygons (25%, 50%, 75%, 100%) */}
                {ringLevels.map((lvl) => {
                  const pts = radarAxes
                    .map((_, idx) => {
                      const c = getCoordinatesForValue(idx, radarAxes.length, lvl);
                      return `${c.x.toFixed(1)},${c.y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <g key={lvl}>
                      <polygon
                        points={pts}
                        fill="none"
                        stroke={lvl === 100 ? '#334155' : '#1e293b'}
                        strokeWidth={lvl === 100 ? 1.5 : 1}
                        strokeDasharray={lvl === 75 ? '3 3' : undefined}
                      />
                      <text
                        x={center + 4}
                        y={center - (lvl / 100) * maxRadius + 10}
                        fill="#64748b"
                        fontSize="9"
                        fontFamily="monospace"
                      >
                        {lvl}%
                      </text>
                    </g>
                  );
                })}

                {/* Radial Axis Spokes */}
                {radarAxes.map((axis, idx) => {
                  const outer = getCoordinatesForValue(idx, radarAxes.length, 100);
                  const labelPos = getCoordinatesForValue(idx, radarAxes.length, 122);
                  const isSelected = idx === selectedAxisIndex;
                  const textAnchor =
                    Math.abs(labelPos.x - center) < 12
                      ? 'middle'
                      : labelPos.x > center
                      ? 'start'
                      : 'end';

                  return (
                    <g
                      key={axis.key}
                      onClick={() => setSelectedAxisIndex(idx)}
                      className="cursor-pointer"
                    >
                      <line
                        x1={center}
                        y1={center}
                        x2={outer.x}
                        y2={outer.y}
                        stroke={isSelected ? '#38bdf8' : '#334155'}
                        strokeWidth={isSelected ? 1.8 : 1}
                      />
                      <text
                        x={labelPos.x}
                        y={labelPos.y}
                        textAnchor={textAnchor}
                        dominantBaseline="middle"
                        fill={isSelected ? '#ffffff' : '#cbd5e1'}
                        fontSize="10.5"
                        fontWeight={isSelected ? '700' : '600'}
                      >
                        {axis.label}
                      </text>
                      <text
                        x={labelPos.x}
                        y={labelPos.y + 12}
                        textAnchor={textAnchor}
                        dominantBaseline="middle"
                        fill="#10b981"
                        fontSize="9.5"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        {axis.portfolioScore}%
                      </text>
                    </g>
                  );
                })}

                {/* Individual Compared Flow Polygons */}
                {evaluatedFlows.map((flowRec, fIdx) => {
                  if (!comparedFlowIds.includes(flowRec.preset.id)) return null;
                  const color = FLOW_PALETTE[fIdx % FLOW_PALETTE.length];
                  const pts = buildPolygonPoints(
                    radarAxes.map((a) => a.getFlowScore(flowRec))
                  );
                  return (
                    <g key={flowRec.preset.id}>
                      <polygon
                        points={pts}
                        fill={color}
                        fillOpacity={0.1}
                        stroke={color}
                        strokeWidth={1.75}
                        strokeDasharray={flowRec.isCurrentWorkspace ? undefined : '4 2'}
                      />
                    </g>
                  );
                })}

                {/* Aggregated Portfolio Average Polygon (Primary Anchor) */}
                <polygon
                  points={portfolioPolygonPoints}
                  fill="#10b981"
                  fillOpacity={0.22}
                  stroke="#10b981"
                  strokeWidth={2.6}
                />

                {/* Interactive Vertex Handles for Portfolio Average */}
                {radarAxes.map((axis, idx) => {
                  const pt = getCoordinatesForValue(
                    idx,
                    radarAxes.length,
                    axis.portfolioScore
                  );
                  const isSelected = idx === selectedAxisIndex;
                  return (
                    <circle
                      key={axis.key}
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 5.5 : 4}
                      fill={isSelected ? '#38bdf8' : '#10b981'}
                      stroke="#0f172a"
                      strokeWidth={1.8}
                      className="cursor-pointer transition-all"
                      onClick={() => setSelectedAxisIndex(idx)}
                    >
                      <title>
                        {axis.fullTitle}: {axis.portfolioScore}% (Portfolio Average)
                      </title>
                    </circle>
                  );
                })}
              </svg>
            </div>

            {/* Interactive Flow Overlay Toggles */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Overlay Individual Active Flows on Radar:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setComparedFlowIds(allFlows.map((f) => f.id))}
                    className="text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => setComparedFlowIds([])}
                    className="text-slate-400 hover:text-slate-200 hover:underline cursor-pointer"
                  >
                    Clear Overlays
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {evaluatedFlows.map((flowRec, idx) => {
                  const color = FLOW_PALETTE[idx % FLOW_PALETTE.length];
                  const isChecked = comparedFlowIds.includes(flowRec.preset.id);
                  return (
                    <button
                      key={flowRec.preset.id}
                      type="button"
                      onClick={() => toggleComparedFlow(flowRec.preset.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                        isChecked
                          ? 'bg-slate-900 text-white border-slate-600 shadow-xs'
                          : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{
                          backgroundColor: isChecked ? color : 'transparent',
                          border: `2px solid ${color}`,
                        }}
                      />
                      <span className="truncate max-w-[180px]">
                        {flowRec.preset.badge}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400">
                        {flowRec.overallDqScore}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Selected Axis Drill-Down & All-Axes Score Breakdown */}
          <div className="xl:col-span-5 space-y-4">
            {/* Selected Radar Axis Spotlight Card */}
            {safeSelectedAxis && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono text-sky-400">
                      Selected Radar Axis
                    </span>
                    <h4 className="text-sm font-bold text-white mt-0.5">
                      {safeSelectedAxis.fullTitle}
                    </h4>
                  </div>
                  <span className="font-mono tabular-nums text-lg font-bold text-emerald-400">
                    {safeSelectedAxis.portfolioScore}% Avg
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {safeSelectedAxis.description}
                </p>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="text-xs font-semibold text-slate-300">
                    Score Across Active Flows:
                  </div>
                  {evaluatedFlows.map((flowRec, idx) => {
                    const score = safeSelectedAxis.getFlowScore(flowRec);
                    const color = FLOW_PALETTE[idx % FLOW_PALETTE.length];
                    return (
                      <div key={flowRec.preset.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-200 font-medium truncate">
                            {flowRec.preset.name}
                            {flowRec.isCurrentWorkspace ? ' (Active Workspace)' : ''}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-slate-200">
                            {score}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${score}%`,
                              backgroundColor: color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Complete Axis List for Quick Selection */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-white">
                  {radarMode === 'six_dimensions'
                    ? 'All 6 DAMA Data Quality Dimensions'
                    : 'All 11 DAMA-DMBOK2 Knowledge Areas'}
                </h4>
                <span className="text-[11px] text-slate-400">
                  Click any row to inspect
                </span>
              </div>

              <div className="space-y-1.5 max-h-[310px] overflow-y-auto pr-1">
                {radarAxes.map((axis, idx) => {
                  const isSelected = idx === selectedAxisIndex;
                  return (
                    <button
                      key={axis.key}
                      type="button"
                      onClick={() => setSelectedAxisIndex(idx)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'border-sky-500/60 bg-sky-950/30 text-white'
                          : 'border-slate-800/80 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xs font-medium truncate">
                        {axis.label}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="w-24 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-400 rounded-full"
                            style={{ width: `${axis.portfolioScore}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400 w-9 text-right">
                          {axis.portfolioScore}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Portfolio Compliance Matrix Across All Active Flows */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-white">
                Enterprise Flow Portfolio — DAMA-DMBOK2, Zachman &amp; TOGAF Compliance Matrix
              </h3>
              <p className="text-xs text-slate-400">
                Compare every active flow in your directory and jump directly to its interactive canvas.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-slate-400 font-semibold">
                  <th className="py-3 px-4">Active Data Flow</th>
                  <th className="py-3 px-3 font-mono text-right">DAMA 6-Dim</th>
                  <th className="py-3 px-3 font-mono text-right">DMBOK2 11-Area</th>
                  <th className="py-3 px-3 font-mono text-right">DMBOK2 Steward/Policy</th>
                  {DAMA_SIX_DIMENSIONS.map((d) => (
                    <th key={d.id} className="py-3 px-2.5 font-mono text-right hidden lg:table-cell">
                      {d.shortLabel.slice(0, 4)}.
                    </th>
                  ))}
                  <th className="py-3 px-3 font-mono text-right">Zachman / TOGAF</th>
                  <th className="py-3 px-3 text-center">Findings</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 font-mono tabular-nums">
                {evaluatedFlows.map((flowRec) => (
                  <tr
                    key={flowRec.preset.id}
                    className={
                      flowRec.isCurrentWorkspace
                        ? 'bg-indigo-950/25 hover:bg-indigo-950/40 transition'
                        : 'hover:bg-slate-900/80 transition'
                    }
                  >
                    <td className="py-3 px-4 font-sans">
                      <div className="font-semibold text-white flex items-center gap-2">
                        <span>{flowRec.preset.name}</span>
                        {flowRec.isCurrentWorkspace && (
                          <span className="text-[10px] font-mono text-indigo-300">
                            · Active Workspace
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {flowRec.nodeCount} Nodes · {flowRec.edgeCount} Contracts · {flowRec.preset.badge}
                      </div>
                    </td>

                    <td className="py-3 px-3 text-right font-bold text-emerald-400">
                      {flowRec.overallDqScore}%
                    </td>

                    <td className="py-3 px-3 text-right font-semibold text-indigo-300">
                      {flowRec.damaWheelScore}%
                    </td>

                    <td className="py-3 px-3 text-right">
                      {flowRec.damaDmbok2FlaggedNodes > 0 ? (
                        <span className="text-amber-300 font-semibold">
                          {flowRec.damaDmbok2CompliancePct}% ({flowRec.damaDmbok2FlaggedNodes} Flagged)
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-semibold">100% Pass</span>
                      )}
                    </td>

                    {DAMA_SIX_DIMENSIONS.map((d) => (
                      <td
                        key={d.id}
                        className="py-3 px-2.5 text-right text-slate-300 hidden lg:table-cell"
                      >
                        {flowRec.sixDimensionScores[d.id]}%
                      </td>
                    ))}

                    <td className="py-3 px-3 text-right text-sky-300">
                      {flowRec.zachmanScore}% / {flowRec.togafScore}%
                    </td>

                    <td className="py-3 px-3 text-center font-sans">
                      {flowRec.criticalCount > 0 ? (
                        <span className="text-rose-400 font-semibold">
                          {flowRec.criticalCount} Crit · {flowRec.warnCount} Warn
                        </span>
                      ) : flowRec.warnCount > 0 ? (
                        <span className="text-amber-300 font-medium">
                          {flowRec.warnCount} Warn
                        </span>
                      ) : (
                        <span className="text-emerald-400 font-medium">Compliant</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right font-sans">
                      <button
                        type="button"
                        onClick={() => onSelectFlowAndOpenCanvas(flowRec.preset)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white font-medium transition cursor-pointer"
                      >
                        <span>{flowRec.isCurrentWorkspace ? 'Open Canvas' : 'Load Flow'}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
