/**
 * Phase 2 — Reactive Viewport Projection & Multi-Flow Perspective Engine
 *
 * Refactored for the 5-Phase Unified Reactive Graph Lifecycle:
 * - Eliminates destructive teardown/re-instantiation across `data_flow`, `it_architecture`, and `regulatory_impact`.
 * - Maintains one authoritative canonical graph instance (`PentaNodeData` / `PentaEdgeData`).
 * - Applies perspective lenses via conditional node/edge styles, classNames, visibility states,
 *   and dynamic HUD labels while preserving 100% of user-dragged manual coordinates.
 */

import { MarkerType } from '@xyflow/react';
import {
  CustomDfdNode,
  CustomDfdEdge,
  AssessmentInputPayload,
} from '../types/dfd';
import { getIncrementalLayoutedElements } from './dagreLayout';
import { runDeterministicDqLinter } from './dqGraphLinter';
import {
  ensureNodePentaAst,
  ensureEdgePentaAst,
  applyRemediation,
} from './compositeGovernanceEngine';

export type EnterpriseFlowMode =
  | 'data_flow'
  | 'it_architecture'
  | 'regulatory_impact';

export interface FlowModeDescriptor {
  id: EnterpriseFlowMode;
  shortLabel: string;
  title: string;
  subtitle: string;
  badgeColor: string;
  accentHex: string;
}

export const ENTERPRISE_FLOW_MODES: FlowModeDescriptor[] = [
  {
    id: 'data_flow',
    shortLabel: 'Data Flow',
    title: 'Logical Data Flow & Contract Lineage',
    subtitle:
      'Sources → Validation & Masking Operations → Child Storage Sinks with DAMA 6-Dim Data Quality Contracts',
    badgeColor: 'bg-indigo-600 text-white',
    accentHex: '#6366F1',
  },
  {
    id: 'it_architecture',
    shortLabel: 'IT Architecture Flow',
    title: 'IT Infrastructure, Compute & Network Topology',
    subtitle:
      'Edge WAF / Ingress Load Balancers → K8s Compute & Kafka Mesh → Storage Clusters, FIPS HSMs & VPC Subnets',
    badgeColor: 'bg-cyan-600 text-white',
    accentHex: '#06B6D4',
  },
  {
    id: 'regulatory_impact',
    shortLabel: 'Regulatory Impact Flow',
    title: 'Regulatory Impact over Data & IT Architecture',
    subtitle:
      'Statutory Mandates (DPDPA 2023, GDPR, NIST 800-53) mapped directly onto Data Assets & IT Infrastructure Nodes',
    badgeColor: 'bg-amber-600 text-white',
    accentHex: '#F59E0B',
  },
];

export interface RegulatoryClauseImpactItem {
  id: string;
  clauseCode: string;
  nistMapping: string;
  domain: 'Data Privacy' | 'IT Security' | 'Cross-Border & TPRM' | 'Audit & Governance';
  title: string;
  impactedDataAssets: string[];
  impactedItComponents: string[];
  severity: 'CRITICAL' | 'WARNING' | 'COMPLIANT';
  finding: string;
  remediationAction: string;
}

export interface RegulatoryImpactReport {
  overallReadinessScore: number;
  criticalGapCount: number;
  warningGapCount: number;
  compliantCount: number;
  impactedDataNodeCount: number;
  impactedItNodeCount: number;
  crossBorderActive: boolean;
  childDataActive: boolean;
  aiGovernanceActive: boolean;
  items: RegulatoryClauseImpactItem[];
}

/**
 * Evaluates comprehensive Regulatory Impact across both Data Assets and IT Infrastructure
 */
export function evaluateRegulatoryImpactOverDataAndIt(
  baseNodes: CustomDfdNode[],
  baseEdges: CustomDfdEdge[],
  payload?: AssessmentInputPayload
): RegulatoryImpactReport {
  const ing = payload?.ingestionChannel;

  const sourceNodes = baseNodes.filter(
    (n) => n.type === 'sourceNode' || n.data.category === 'Source'
  );
  const opNodes = baseNodes.filter(
    (n) => n.type === 'operationNode' || n.data.category === 'Operations'
  );
  const childNodes = baseNodes.filter(
    (n) => n.type === 'childNode' || n.data.category === 'Child'
  );
  const groupNodes = baseNodes.filter((n) => n.type === 'group');

  const sourceLabels = sourceNodes.map(
    (n) => n.data.pentaAst?.perspectiveLenses?.dataFlowLabel || n.data.label
  );
  const opLabels = opNodes.map(
    (n) => n.data.pentaAst?.perspectiveLenses?.dataFlowLabel || n.data.label
  );
  const childLabels = childNodes.map(
    (n) => n.data.pentaAst?.perspectiveLenses?.dataFlowLabel || n.data.label
  );
  const infraLabels =
    groupNodes.length > 0
      ? groupNodes.map((n) => n.data.pentaAst?.perspectiveLenses?.dataFlowLabel || n.data.label)
      : payload?.infra || ['Primary Cloud VPC', 'Core K8s Compute Cluster'];

  const hasConsentNode =
    opNodes.some((n) => /consent|notice|auth|validator|gate/i.test(n.data.label)) ||
    ing?.dataPrivacy.readinessGates.noticeItemisation === 'Pass';

  const unencryptedEdges = baseEdges.filter(
    (e) =>
      !e.data?.encryption ||
      e.data.encryption === 'None' ||
      /http:\/\/|unencrypted|plain/i.test(e.data?.protocol || '')
  );

  const unencryptedSinks = childNodes.filter(
    (n) =>
      n.data.pentaAst?.cryptoAtRest === 'None' ||
      /none|unencrypted/i.test(n.data.metadata?.encryptionAtRest || '')
  );
  const hasMaskingNode = opNodes.some((n) =>
    /mask|token|redact|anonym|pseudonym|crypto|shield/i.test(n.data.label)
  );

  const crossBorderActive =
    Boolean(ing?.crossBorderComponent.hasCrossBorderTransfer) ||
    baseNodes.some((n) => n.data.pentaAst?.dpdpaProfile?.isCrossBorder);
  const crossBorderCompliant =
    !crossBorderActive ||
    ing?.crossBorderComponent.transferSafeguard === 'Sovereign Whitelist (Sec 16)' ||
    ing?.crossBorderComponent.transferSafeguard === 'Standard Contractual Clauses';

  const thirdPartyProcessors = ing?.thirdPartyInvolvement.processors || [];
  const unsignedProcessors = thirdPartyProcessors.filter(
    (p) => p.contractStatus !== 'Signed Sec 8(2) DPA'
  );

  const hasAuditOrDlqSink = childNodes.some((n) =>
    /audit|siem|dlq|quarantine|log|ledger/i.test(n.data.label)
  );

  const childDataActive = Boolean(ing?.contextOfProcessing.processesChildData);
  const aiGovernanceActive =
    Boolean(ing?.dataUsage.usesAiMlModels) ||
    opNodes.some((n) => /ai|llm|ml|inference|scoring/i.test(n.data.label));

  const items: RegulatoryClauseImpactItem[] = [
    {
      id: 'reg-consent-notice',
      clauseCode: 'DPDPA Sec 5 & 6 · GDPR Art 6 & 7',
      nistMapping: 'PT-2, PT-4, IA-2',
      domain: 'Data Privacy',
      title: 'Itemised Notice & Verifiable Consent Artifact Gate',
      impactedDataAssets: sourceLabels.slice(0, 3),
      impactedItComponents: ['Edge API Gateway', 'Consent Manager Ledger', ...infraLabels.slice(0, 1)],
      severity: hasConsentNode ? 'COMPLIANT' : 'CRITICAL',
      finding: hasConsentNode
        ? 'Ingress channels verify principal consent artifacts and schema contracts prior to downstream processing.'
        : 'Ingress data sources feed downstream processors without an explicit Consent Artifact / Notice Validation Gate.',
      remediationAction: 'Insert Consent & Schema Validation Gate at the Edge Ingress boundary.',
    },
    {
      id: 'reg-crypto-security',
      clauseCode: 'DPDPA Sec 8(4)–(5) · GDPR Art 32',
      nistMapping: 'SC-8(1), SC-28(1), SI-19',
      domain: 'IT Security',
      title: 'Cryptographic Safeguards in Transit (mTLS 1.3) & At Rest (AES-256-GCM)',
      impactedDataAssets: [...opLabels.slice(0, 2), ...childLabels.slice(0, 3)],
      impactedItComponents: [
        'Service Mesh (mTLS 1.3)',
        'FIPS 140-3 KMS/HSM',
        ...infraLabels.slice(0, 2),
      ],
      severity:
        unencryptedEdges.length > 0 || unencryptedSinks.length > 0
          ? 'CRITICAL'
          : !hasMaskingNode
          ? 'WARNING'
          : 'COMPLIANT',
      finding:
        unencryptedEdges.length > 0
          ? `${unencryptedEdges.length} network conduit(s) lack TLS 1.3 / mTLS encryption across IT boundaries.`
          : !hasMaskingNode
          ? 'Encryption at rest is active, but field-level PII Tokenization/Masking is not isolated in the compute tier.'
          : 'All network conduits enforce TLS 1.3/mTLS and storage repositories enforce AES-256-GCM + PII masking.',
      remediationAction:
        'Enforce mTLS 1.3 on all inter-zone conduits and deploy a PII Tokenization & Masking Node.',
    },
    {
      id: 'reg-breach-audit',
      clauseCode: 'DPDPA Sec 8(6) (72h DPBI) · GDPR Art 33',
      nistMapping: 'AU-2, AU-9, CP-10, IR-4',
      domain: 'Audit & Governance',
      title: '72-Hour Breach Telemetry, SIEM Immutable Logs & DLQ Recovery',
      impactedDataAssets: childLabels.slice(0, 3),
      impactedItComponents: ['Immutable SIEM Vault', 'Kafka Dead-Letter Queue (DLQ)', 'K8s Audit Daemon'],
      severity: hasAuditOrDlqSink ? 'COMPLIANT' : 'WARNING',
      finding: hasAuditOrDlqSink
        ? 'Dedicated Audit / DLQ Quarantine sink captures anomalous payloads and supports 72-hour DPBI reporting.'
        : 'Architecture lacks an isolated Dead-Letter Queue (DLQ) or Immutable SIEM Audit Vault for 72-hr breach forensics.',
      remediationAction: 'Attach an Immutable Audit & DLQ Quarantine Vault to processing pipelines.',
    },
    {
      id: 'reg-cross-border-tprm',
      clauseCode: 'DPDPA Sec 8(2) & Sec 16 · GDPR Art 28 & 44',
      nistMapping: 'CA-3, SA-9, SR-3, SC-7(5)',
      domain: 'Cross-Border & TPRM',
      title: 'Cross-Border Cloud Sovereignty & Third-Party Processor DPAs',
      impactedDataAssets: childLabels.slice(0, 2),
      impactedItComponents: crossBorderActive
        ? ['Foreign Cloud Region (Cross-Border VPC)', 'Border Egress Firewall']
        : ['Primary Sovereign Cloud Region (ap-south-1)', 'TPRM Partner API Gateway'],
      severity:
        !crossBorderCompliant || unsignedProcessors.length > 0
          ? unsignedProcessors.some((p) => p.contractStatus === 'No Formal Contract')
            ? 'CRITICAL'
            : 'WARNING'
          : 'COMPLIANT',
      finding: !crossBorderCompliant
        ? 'Cross-border cloud transfer detected without verified Sec 16 Sovereign Whitelist or SCC safeguard.'
        : unsignedProcessors.length > 0
        ? `${unsignedProcessors.length} Third-Party Processor(s) lack a signed Sec 8(2) Data Processing Agreement.`
        : 'All processor agreements and sovereign cloud residency controls are verified.',
      remediationAction:
        'Enforce Sovereign Residency / SCC Gate and lock Sec 8(2) DPA contracts on external processors.',
    },
    {
      id: 'reg-ropa-retention-ai',
      clauseCode: 'DPDPA Sec 8(7), Sec 9 & Sec 10 (SDF) · ISO 42001',
      nistMapping: 'PM-5, RA-3, SI-10',
      domain: 'Data Privacy',
      title: 'Purpose Exhaustion Erasure, Child Safety & AI Model Governance',
      impactedDataAssets: [...sourceLabels.slice(0, 2), ...opLabels.slice(0, 2)],
      impactedItComponents: ['Automated Retention Purge Cron', 'AI Inference Guardrail Cluster'],
      severity:
        childDataActive && ing?.dataPrivacy.readinessGates.childTrackingProhibition === 'Fail'
          ? 'CRITICAL'
          : aiGovernanceActive && !hasConsentNode
          ? 'WARNING'
          : 'COMPLIANT',
      finding:
        childDataActive && ing?.dataPrivacy.readinessGates.childTrackingProhibition === 'Fail'
          ? 'Children (<18) data cohort detected without Sec 9 parental verification & tracking prohibition gate.'
          : 'Automated retention schedules (Sec 8(7)) and RoPA inventory mappings are aligned with processing scope.',
      remediationAction:
        'Bind automated TTL erasure policy and AI/Child safety guardrails to core operations.',
    },
  ];

  const criticalGapCount = items.filter((i) => i.severity === 'CRITICAL').length;
  const warningGapCount = items.filter((i) => i.severity === 'WARNING').length;
  const compliantCount = items.filter((i) => i.severity === 'COMPLIANT').length;

  const rawScore = Math.round(
    ((compliantCount * 100 + warningGapCount * 65 + criticalGapCount * 20) /
      Math.max(1, items.length * 100)) *
      100
  );

  return {
    overallReadinessScore: Math.max(15, Math.min(100, rawScore)),
    criticalGapCount,
    warningGapCount,
    compliantCount,
    impactedDataNodeCount: sourceNodes.length + opNodes.length + childNodes.length,
    impactedItNodeCount: Math.max(3, groupNodes.length + opNodes.length),
    crossBorderActive,
    childDataActive,
    aiGovernanceActive,
    items,
  };
}

/**
 * Phase 2 Reactive Viewport Projection Engine (`buildProjectedFlowGraph`):
 * - Does NOT destroy or re-instantiate canonical nodes when switching between
 *   `data_flow`, `it_architecture`, and `regulatory_impact`.
 * - Maintains one authoritative graph instance where every node keeps its canonical `id`
 *   and user-dragged `position`.
 * - Applies perspective lenses via conditional node/edge labels, metadata, styles,
 *   and visibility states (`hidden`), running incremental Dagre layout ONLY on
 *   unpositioned `(0,0)` nodes so manual user coordinates are never lost.
 */
export function buildProjectedFlowGraph(
  mode: EnterpriseFlowMode,
  baseNodes: CustomDfdNode[],
  baseEdges: CustomDfdEdge[],
  payload?: AssessmentInputPayload,
  direction: 'LR' | 'TB' = 'LR',
  pinnedNodeIds?: Set<string>
): { nodes: CustomDfdNode[]; edges: CustomDfdEdge[] } {
  const ing = payload?.ingestionChannel;
  const primaryRegion = ing?.dataStorage.primaryRegion || 'India (ap-south-1 Mumbai)';
  const encryptionAtRest = ing?.dataStorage.encryptionAtRest || 'AES-256-GCM + HSM';

  // Ensure all canonical nodes have their self-describing PentaNodeData AST
  const workingNodes: CustomDfdNode[] = baseNodes.map((node) => {
    const pentaAst = ensureNodePentaAst(node);
    const baseLabel = pentaAst.perspectiveLenses?.dataFlowLabel || pentaAst.label;
    const itLabel =
      pentaAst.perspectiveLenses?.itArchitectureLabel || `[IT Node] ${baseLabel}`;
    const regLabel =
      pentaAst.perspectiveLenses?.regulatoryImpactLabel || `[DPDPA Governed] ${baseLabel}`;

    const projectedLabel =
      mode === 'it_architecture'
        ? itLabel
        : mode === 'regulatory_impact'
        ? regLabel
        : baseLabel;

    const projectedTech =
      mode === 'it_architecture'
        ? pentaAst.perspectiveLenses?.itTechnology || node.data.metadata?.technology
        : node.data.metadata?.technology;

    return {
      ...node,
      className: `pentaflow-lens-${mode}`,
      data: {
        ...node.data,
        label: projectedLabel,
        pentaAst,
        activePerspective: mode,
        showNistOverlay: mode === 'regulatory_impact' ? true : node.data.showNistOverlay,
        metadata: {
          ...node.data.metadata,
          technology: projectedTech,
          encryptionAtRest:
            node.data.metadata?.encryptionAtRest || encryptionAtRest,
          location: node.data.metadata?.location || primaryRegion,
          nistControls: pentaAst.nistControls,
          statutoryMandate:
            pentaAst.perspectiveLenses?.statutoryMandate ||
            node.data.metadata?.statutoryMandate,
        },
      },
    };
  });

  // Apply perspective lens to canonical edges without destroying edge IDs
  const workingEdges: CustomDfdEdge[] = baseEdges.map((edge) => {
    const pentaEdgeAst = ensureEdgePentaAst(edge);
    const baseProtocol = pentaEdgeAst.protocol || edge.data?.protocol || 'mTLS 1.3 / REST';

    const projectedEdgeLabel =
      mode === 'it_architecture'
        ? `${baseProtocol} · Istio Service Mesh`
        : mode === 'regulatory_impact'
        ? `${baseProtocol} [Sec 8(5) / NIST SC-8]`
        : baseProtocol;

    return {
      ...edge,
      label: projectedEdgeLabel,
      data: {
        ...edge.data,
        pentaEdgeAst,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color:
          mode === 'it_architecture'
            ? '#06b6d4'
            : mode === 'regulatory_impact'
            ? '#f59e0b'
            : '#10b981',
      },
    };
  });

  // Check if any nodes are still at initial (0,0) coordinates
  const needsInitialLayout = workingNodes.some(
    (n) => n.type !== 'group' && n.position.x === 0 && n.position.y === 0
  );

  if (needsInitialLayout) {
    const layouted = getIncrementalLayoutedElements(workingNodes, workingEdges, {
      direction,
      pinnedNodeIds,
      preserveExistingPositions: true,
    });
    return runDeterministicDqLinter(layouted.nodes, layouted.edges);
  }

  return runDeterministicDqLinter(workingNodes, workingEdges);
}

/**
 * Phase 4 Non-Destructive Atomic Auto-Remediation for Regulatory & IT Gaps:
 * Delegates to `applyRemediation(..., 'HEAL_ALL_COMPOSITE')` so intermediate nodes
 * are inserted via edge-splitting and +120px directional coordinate offsets,
 * preserving user-dragged coordinates instead of triggering a full Dagre reset.
 */
export function remediateRegulatoryImpactGaps(
  nodes: CustomDfdNode[],
  edges: CustomDfdEdge[],
  direction: 'LR' | 'TB' = 'LR'
): { nodes: CustomDfdNode[]; edges: CustomDfdEdge[] } {
  const tx = applyRemediation(nodes, edges, 'HEAL_ALL_COMPOSITE', undefined, direction);
  return runDeterministicDqLinter(tx.afterNodes, tx.afterEdges);
}
