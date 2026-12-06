/**
 * Phase 3 & Phase 4 — Single-Pass Composite Governance Engine & Atomic Transactional Self-Healing
 *
 * Consolidates DAMA-DMBOK Data Quality, NIST SP 800-53 Rev 5 (OSCAL v1.4.0), and DPDPA 2023
 * statutory scanners into a single O(V + E) graph visitor pass, paired with non-destructive
 * edge-splitting atomic self-healing transactions (+120px directional coordinate shift)
 * and a lossless Undo/Redo transaction stack.
 */

import { MarkerType } from '@xyflow/react';
import {
  CustomDfdNode,
  CustomDfdEdge,
  PentaNodeData,
  PentaEdgeData,
  AssessmentInputPayload,
  DqDimension,
  DqSeverity,
} from '../types/dfd';

export type CompositePillar =
  | 'DATA_CONTRACTS'
  | 'PROTECTION_AT_REST'
  | 'ENCRYPTION_IN_TRANSIT'
  | 'CROSS_BORDER_AND_VENDOR';

export interface CompositeGovernanceFinding {
  id: string;
  targetType: 'node' | 'edge';
  nodeId?: string;
  edgeId?: string;
  targetLabel: string;
  pillar: CompositePillar;
  severity: 'CRITICAL' | 'WARNING' | 'COMPLIANT';
  damaDimension: DqDimension;
  nistControls: string[];
  dpdpaClause: string;
  title: string;
  message: string;
  remediationAction: AtomicRemediationActionType;
  remediationLabel: string;
}

export interface CompositeGovernanceReport {
  healthScore: number; // 0 - 100%
  damaScore: number;
  nistScore: number;
  dpdpaScore: number;
  criticalCount: number;
  warningCount: number;
  compliantCount: number;
  totalEntitiesScanned: number;
  scanDurationMs: number;
  findings: CompositeGovernanceFinding[];
  nodeFindingsMap: Record<string, CompositeGovernanceFinding[]>;
  edgeFindingsMap: Record<string, CompositeGovernanceFinding[]>;
}

export type AtomicRemediationActionType =
  | 'INSERT_VALIDATOR_GATE'
  | 'INSERT_MASKING_SHIELD'
  | 'INSERT_CONSENT_GATE'
  | 'ENFORCE_AT_REST_CRYPTO'
  | 'ENFORCE_MTLS_TRANSIT'
  | 'SIGN_VENDOR_DPA_AND_SOVEREIGNTY'
  | 'ATTACH_AUDIT_DLQ_SINK'
  | 'HEAL_ALL_COMPOSITE';

export interface GraphTransactionRecord {
  id: string;
  timestamp: string;
  action: AtomicRemediationActionType | string;
  targetId?: string;
  description: string;
  beforeNodes: CustomDfdNode[];
  beforeEdges: CustomDfdEdge[];
  afterNodes: CustomDfdNode[];
  afterEdges: CustomDfdEdge[];
}

/**
 * Ensures every node has a self-describing canonical `PentaNodeData` AST attached
 */
export function ensureNodePentaAst(node: CustomDfdNode): PentaNodeData {
  if (node.data.pentaAst) {
    return node.data.pentaAst;
  }

  const label = node.data.label || node.id;
  const isSource = node.type === 'sourceNode' || node.data.category === 'Source';
  const isSink = node.type === 'childNode' || node.data.category === 'Child';
  const isGroup = node.type === 'group';
  const isAi = /ai|llm|ml|inference|scoring|model/i.test(label);
  const isMask = /mask|token|crypto|redact|shield/i.test(label);
  const isConsent = /consent|notice|validat|schema/i.test(label);
  const isTprm = /tprm|processor|vendor|external|partner|bureau/i.test(label);
  const isCrossBorder = /cross-border|us-east|frankfurt|eu|us|sg|uk|foreign|sec 16/i.test(
    `${label} ${node.data.metadata?.location || ''}`
  );

  const rawCrypto = node.data.metadata?.encryptionAtRest || '';
  const cryptoAtRest: PentaNodeData['cryptoAtRest'] = /none|unencrypted/i.test(rawCrypto)
    ? 'None'
    : /fips|hsm/i.test(rawCrypto)
    ? 'FIPS-140-3'
    : 'AES-256-GCM';

  const ast: PentaNodeData = {
    id: node.id,
    label,
    layer: isGroup
      ? /dmz|edge|perimeter/i.test(label)
        ? 'perimeter'
        : 'infra'
      : isSource
      ? 'source'
      : isSink
      ? 'sink'
      : 'operation',
    trustZone: isSource
      ? 'dmz'
      : isTprm
      ? 'third_party'
      : isSink
      ? 'vault'
      : 'app_mesh',
    cryptoAtRest,
    dataContract: {
      schemaType: isSink ? 'Avro' : isAi ? 'Protobuf' : 'JSON_SCHEMA',
      version: 'v2.1-draft-07',
      rawContract: {
        id: node.id,
        label,
      },
    },
    dpdpaProfile: {
      lawfulBasis: 'Sec_6_Consent',
      isCrossBorder,
      destinationRegion: node.data.metadata?.location || 'India (ap-south-1)',
      dpaStatus: isTprm && /unsigned|pending|missing/i.test(label) ? 'Pending' : 'Signed',
    },
    nistControls:
      node.data.metadata?.nistControls && node.data.metadata.nistControls.length > 0
        ? node.data.metadata.nistControls
        : isSource
        ? ['AC-3', 'IA-2', 'SC-8', 'SI-10', 'PT-2']
        : isMask
        ? ['SC-28', 'SI-19', 'SC-12', 'AC-3']
        : isConsent
        ? ['PT-2', 'PT-4', 'SI-10', 'AU-2']
        : isSink
        ? ['SC-28', 'AU-9', 'MP-6', 'CP-9']
        : ['SI-10', 'SC-8', 'AU-2', 'CM-3'],
    metrics: {
      latencyMs: 120,
      volumePerDay: '2.5M events/day',
    },
    perspectiveLenses: {
      dataFlowLabel: label,
      itArchitectureLabel: isGroup
        ? label
        : isSource
        ? `[Edge Ingress] ${label.replace(/^\[.*?\]\s*/, '')}`
        : isSink
        ? `[Storage Cluster] ${label.replace(/^\[.*?\]\s*/, '')}`
        : isAi
        ? `[GPU Inference Pod] ${label.replace(/^\[.*?\]\s*/, '')}`
        : isMask
        ? `[HSM Sidecar Pod] ${label.replace(/^\[.*?\]\s*/, '')}`
        : `[K8s Microservice] ${label.replace(/^\[.*?\]\s*/, '')}`,
      itTechnology:
        node.data.metadata?.technology ||
        (isSource
          ? 'Envoy / NGINX Ingress + WAF'
          : isSink
          ? 'HA PostgreSQL / S3 KMS Cluster'
          : 'Kubernetes Deployment (Istio Sidecar)'),
      regulatoryImpactLabel: isGroup
        ? `${label.replace(/\s*\[Regime:.*\]$/, '')} [Regime: DPDPA Sec 8 / NIST 800-53]`
        : isSource
        ? `[Sec 5/6 Notice & Consent] ${label.replace(/^\[.*?\]\s*/, '')}`
        : isSink
        ? `[Sec 8(5) Crypto & Sec 8(7) TTL] ${label.replace(/^\[.*?\]\s*/, '')}`
        : `[Sec 8(4) Governed Op] ${label.replace(/^\[.*?\]\s*/, '')}`,
      statutoryMandate:
        node.data.metadata?.statutoryMandate || 'DPDPA Sec 8(5) Safeguard',
    },
  };

  return ast;
}

/**
 * Ensures every edge has a self-describing canonical `PentaEdgeData` AST attached
 */
export function ensureEdgePentaAst(edge: CustomDfdEdge): PentaEdgeData {
  if (edge.data?.pentaEdgeAst) {
    return edge.data.pentaEdgeAst;
  }

  const protocol = edge.data?.protocol || (typeof edge.label === 'string' ? edge.label : 'HTTPS / REST');
  const isPlain =
    /raw|http:\/\/|plain|unencrypted|none/i.test(protocol) ||
    edge.data?.encryption === 'None' ||
    edge.data?.encryptionAtRestAndTransit === false;

  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    protocol,
    encryptionInTransit: isPlain
      ? 'Plaintext'
      : /mtls/i.test(protocol)
      ? 'mTLS-1.3'
      : /ipsec/i.test(protocol)
      ? 'IPSec'
      : 'TLS-1.3',
    schemaType:
      edge.data?.payloadFormat === 'Avro'
        ? 'Avro'
        : edge.data?.payloadFormat === 'Protobuf'
        ? 'Protobuf'
        : 'JSON_SCHEMA',
    isCrossBorder: Boolean(edge.data?.isCrossBorder),
    destinationRegion: edge.data?.destinationCountry || 'India (ap-south-1)',
    nistControls: isPlain ? ['SC-8'] : ['SC-8', 'SC-23', 'SI-10', 'AU-2'],
    slaLatencyMs: 120,
  };
}

/**
 * Phase 3: Single-Pass Unified Compliance Scanner (O(V + E))
 * Evaluates all 4 governance pillars in a single pass over nodes (V) and edges (E):
 *  1. Data Contracts (DAMA Validity + NIST SI-10)
 *  2. Data Protection at Rest (DAMA Accuracy + NIST SC-28 + DPDPA Sec 8(5))
 *  3. Encryption in Transit (NIST SC-8 + DAMA Timeliness)
 *  4. Cross-Border & Vendor Safeguards (DPDPA Sec 8(2), Sec 16 + NIST SA-9, CA-3)
 */
export function runSinglePassCompositeGovernance(
  nodes: CustomDfdNode[],
  edges: CustomDfdEdge[],
  payload?: AssessmentInputPayload
): CompositeGovernanceReport {
  const startTime = performance.now();
  const findings: CompositeGovernanceFinding[] = [];
  const nodeFindingsMap: Record<string, CompositeGovernanceFinding[]> = {};
  const edgeFindingsMap: Record<string, CompositeGovernanceFinding[]> = {};

  // Build O(1) adjacency lookup maps in a single pass over E
  const outgoingByNode = new Map<string, CustomDfdEdge[]>();
  const incomingByNode = new Map<string, CustomDfdEdge[]>();
  const nodeById = new Map<string, CustomDfdNode>();

  nodes.forEach((n) => {
    nodeById.set(n.id, n);
    outgoingByNode.set(n.id, []);
    incomingByNode.set(n.id, []);
    nodeFindingsMap[n.id] = [];
  });

  // Pass 1 (O(E)): Traverse all Edges to index adjacency & evaluate Pillar 3 (Encryption in Transit) & Pillar 1 (Edge Contract)
  edges.forEach((edge) => {
    edgeFindingsMap[edge.id] = [];
    outgoingByNode.get(edge.source)?.push(edge);
    incomingByNode.get(edge.target)?.push(edge);

    const edgeAst = ensureEdgePentaAst(edge);
    const srcNode = nodeById.get(edge.source);
    const tgtNode = nodeById.get(edge.target);
    const edgeTitle = `${srcNode?.data.label || edge.source} → ${tgtNode?.data.label || edge.target}`;

    // Pillar 3: Encryption in Transit (NIST SC-8 + DAMA Timeliness + DPDPA Sec 8(5))
    const isPlainTransit =
      edgeAst.encryptionInTransit === 'Plaintext' ||
      edge.data?.dqStatus === 'CRITICAL' ||
      /raw|http:\/\/|plain|unencrypted/i.test(edge.data?.protocol || '');

    if (isPlainTransit) {
      const f: CompositeGovernanceFinding = {
        id: `cg-edge-transit-${edge.id}`,
        targetType: 'edge',
        edgeId: edge.id,
        nodeId: edge.source,
        targetLabel: edgeTitle,
        pillar: 'ENCRYPTION_IN_TRANSIT',
        severity: 'CRITICAL',
        damaDimension: 'Timeliness',
        nistControls: ['SC-8', 'SC-8(1)', 'SC-23'],
        dpdpaClause: 'DPDPA Sec 8(5) Transit Safeguard',
        title: 'Unencrypted / Plaintext Conduit in Transit',
        message: `Conduit "${edgeTitle}" transmits payloads over "${edgeAst.protocol}" without mTLS 1.3 / TLS 1.3 cryptographic protection.`,
        remediationAction: 'ENFORCE_MTLS_TRANSIT',
        remediationLabel: 'Enforce mTLS 1.3 + Schema Contract',
      };
      findings.push(f);
      edgeFindingsMap[edge.id].push(f);
    }

    // Check Direct Source -> Sink Bypass (Pillar 1: Data Contracts / DAMA Validity + NIST SI-10)
    const isDirectSourceToSink =
      (srcNode?.type === 'sourceNode' || srcNode?.data.category === 'Source') &&
      (tgtNode?.type === 'childNode' || tgtNode?.data.category === 'Child');

    if (isDirectSourceToSink) {
      const f: CompositeGovernanceFinding = {
        id: `cg-edge-bypass-${edge.id}`,
        targetType: 'edge',
        edgeId: edge.id,
        nodeId: edge.source,
        targetLabel: edgeTitle,
        pillar: 'DATA_CONTRACTS',
        severity: 'CRITICAL',
        damaDimension: 'Validity',
        nistControls: ['SI-10', 'PT-2', 'AC-4'],
        dpdpaClause: 'DPDPA Sec 6 & Sec 8(4) Validation Gate',
        title: 'Direct Source-to-Sink Ingestion Bypass',
        message: `Source "${srcNode?.data.label}" writes directly to sink "${tgtNode?.data.label}" without an intermediate Schema Validator or Masking operation.`,
        remediationAction: 'INSERT_VALIDATOR_GATE',
        remediationLabel: 'Split Edge & Insert Validator Gate (+120px)',
      };
      findings.push(f);
      edgeFindingsMap[edge.id].push(f);
    }
  });

  // Global flags for cross-node checks
  const hasAnyMaskingOp = nodes.some(
    (n) =>
      (n.type === 'operationNode' || n.data.category === 'Operations') &&
      /mask|token|crypto|redact|anonym|shield/i.test(n.data.label)
  );
  const hasAnyConsentOp = nodes.some(
    (n) =>
      (n.type === 'operationNode' || n.data.category === 'Operations') &&
      /consent|notice|validat|schema|gate/i.test(n.data.label)
  );

  // Pass 2 (O(V)): Traverse all Nodes in a single pass evaluating Pillars 1, 2, and 4
  const contentNodes = nodes.filter((n) => n.type !== 'group');
  contentNodes.forEach((node) => {
    const ast = ensureNodePentaAst(node);
    const outEdges = outgoingByNode.get(node.id) || [];
    const inEdges = incomingByNode.get(node.id) || [];

    // 1. Pillar 1: Data Contracts (DAMA Validity + NIST SI-10)
    const missingSchemaContract =
      !ast.dataContract ||
      (ast.layer === 'source' &&
        outEdges.some((e) => !e.data?.schemaContract || /unspecified|none/i.test(e.data.schemaContract)));

    if (missingSchemaContract) {
      const f: CompositeGovernanceFinding = {
        id: `cg-node-contract-${node.id}`,
        targetType: 'node',
        nodeId: node.id,
        targetLabel: node.data.label,
        pillar: 'DATA_CONTRACTS',
        severity: 'WARNING',
        damaDimension: 'Validity',
        nistControls: ['SI-10', 'CM-3'],
        dpdpaClause: 'DPDPA Sec 8(3) Data Completeness & Validity',
        title: 'Missing Explicit Schema Contract on Ingress',
        message: `Node "${node.data.label}" lacks a verified JSON Schema / Avro / Protobuf data contract on its outbound conduit.`,
        remediationAction: 'INSERT_VALIDATOR_GATE',
        remediationLabel: 'Insert Schema Validator Gate',
      };
      findings.push(f);
      nodeFindingsMap[node.id].push(f);
    }

    // Check if Source lacks downstream Consent/Notice verification
    if (ast.layer === 'source' && !hasAnyConsentOp) {
      const f: CompositeGovernanceFinding = {
        id: `cg-node-consent-${node.id}`,
        targetType: 'node',
        nodeId: node.id,
        targetLabel: node.data.label,
        pillar: 'DATA_CONTRACTS',
        severity: 'WARNING',
        damaDimension: 'Completeness',
        nistControls: ['PT-2', 'PT-4', 'AC-3'],
        dpdpaClause: 'DPDPA Sec 5 & Sec 6 Consent Artifact',
        title: 'Missing Lawful Basis / Consent Artifact Gate',
        message: `Ingress source "${node.data.label}" feeds downstream operations without a Consent Artifact / Notice Verification Gate.`,
        remediationAction: 'INSERT_CONSENT_GATE',
        remediationLabel: 'Insert DPDPA Sec 6 Consent Gate',
      };
      findings.push(f);
      nodeFindingsMap[node.id].push(f);
    }

    // 2. Pillar 2: Data Protection at Rest (DAMA Accuracy + NIST SC-28 + DPDPA Sec 8(5))
    if (ast.layer === 'sink') {
      const unencryptedAtRest =
        ast.cryptoAtRest === 'None' ||
        /none|unencrypted/i.test(node.data.metadata?.encryptionAtRest || '');

      if (unencryptedAtRest) {
        const f: CompositeGovernanceFinding = {
          id: `cg-node-rest-${node.id}`,
          targetType: 'node',
          nodeId: node.id,
          targetLabel: node.data.label,
          pillar: 'PROTECTION_AT_REST',
          severity: 'CRITICAL',
          damaDimension: 'Accuracy',
          nistControls: ['SC-28', 'SC-28(1)', 'SC-12'],
          dpdpaClause: 'DPDPA Sec 8(5) Cryptographic Storage Safeguard',
          title: 'Unencrypted Data Repository at Rest',
          message: `Storage sink "${node.data.label}" persists sensitive records without AES-256-GCM / FIPS 140-3 HSM encryption at rest.`,
          remediationAction: 'ENFORCE_AT_REST_CRYPTO',
          remediationLabel: 'Enforce AES-256-GCM + FIPS 140-3 HSM',
        };
        findings.push(f);
        nodeFindingsMap[node.id].push(f);
      } else if (!hasAnyMaskingOp && /pii|restricted|confidential/i.test(node.data.metadata?.dataClassification || 'RESTRICTED_PII')) {
        const f: CompositeGovernanceFinding = {
          id: `cg-node-mask-${node.id}`,
          targetType: 'node',
          nodeId: node.id,
          targetLabel: node.data.label,
          pillar: 'PROTECTION_AT_REST',
          severity: 'WARNING',
          damaDimension: 'Consistency',
          nistControls: ['SI-19', 'SC-28'],
          dpdpaClause: 'DPDPA Sec 8(4) De-Identification & Tokenization',
          title: 'PII Persisted Without Upstream Field Masking',
          message: `Storage sink "${node.data.label}" receives PII without an upstream Tokenization or Dynamic Masking operation.`,
          remediationAction: 'INSERT_MASKING_SHIELD',
          remediationLabel: 'Insert PII Tokenization Shield',
        };
        findings.push(f);
        nodeFindingsMap[node.id].push(f);
      }
    }

    // 4. Pillar 4: Cross-Border & Vendor Safeguards (DPDPA Sec 8(2), Sec 16 + NIST SA-9, CA-3)
    const isCrossBorderOrTprm =
      ast.trustZone === 'third_party' ||
      Boolean(ast.dpdpaProfile?.isCrossBorder) ||
      /tprm|processor|cross-border|us-east|frankfurt/i.test(node.data.label);

    if (isCrossBorderOrTprm) {
      const unsignedDpa =
        ast.dpdpaProfile?.dpaStatus === 'None' ||
        ast.dpdpaProfile?.dpaStatus === 'Pending' ||
        payload?.ingestionChannel?.thirdPartyInvolvement.processors.some(
          (p) => p.contractStatus !== 'Signed Sec 8(2) DPA'
        ) ||
        payload?.ingestionChannel?.crossBorderComponent.transferSafeguard === 'Unverified Transfer';

      if (unsignedDpa) {
        const f: CompositeGovernanceFinding = {
          id: `cg-node-xbrd-${node.id}`,
          targetType: 'node',
          nodeId: node.id,
          targetLabel: node.data.label,
          pillar: 'CROSS_BORDER_AND_VENDOR',
          severity: 'CRITICAL',
          damaDimension: 'Validity',
          nistControls: ['SA-9', 'CA-3', 'SC-7(5)'],
          dpdpaClause: 'DPDPA Sec 8(2) & Sec 16 Cross-Border / TPRM',
          title: 'Unverified Cross-Border Transfer or Missing Sec 8(2) DPA',
          message: `External/Cross-border node "${node.data.label}" lacks a verified Sovereign Whitelist (Sec 16) or signed Sec 8(2) Processor DPA.`,
          remediationAction: 'SIGN_VENDOR_DPA_AND_SOVEREIGNTY',
          remediationLabel: 'Enforce Sec 16 Guardrail & Lock Sec 8(2) DPA',
        };
        findings.push(f);
        nodeFindingsMap[node.id].push(f);
      }
    }

    // Check for orphaned nodes (DAMA Uniqueness)
    if (outEdges.length === 0 && inEdges.length === 0 && contentNodes.length > 1) {
      const f: CompositeGovernanceFinding = {
        id: `cg-node-orphan-${node.id}`,
        targetType: 'node',
        nodeId: node.id,
        targetLabel: node.data.label,
        pillar: 'DATA_CONTRACTS',
        severity: 'WARNING',
        damaDimension: 'Uniqueness',
        nistControls: ['CM-8', 'CA-7'],
        dpdpaClause: 'DPDPA Sec 8(3) Lineage Completeness',
        title: 'Disconnected / Orphaned Architecture Node',
        message: `Node "${node.data.label}" has zero active ingress or egress data contracts.`,
        remediationAction: 'INSERT_VALIDATOR_GATE',
        remediationLabel: 'Wire Node into Pipeline',
      };
      findings.push(f);
      nodeFindingsMap[node.id].push(f);
    }
  });

  const totalEntitiesScanned = Math.max(1, contentNodes.length + edges.length);
  const criticalCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length;
  const compliantCount = Math.max(0, totalEntitiesScanned - criticalCount - warningCount);

  const healthScore = Math.max(
    18,
    Math.min(100, Math.round(100 - criticalCount * 14 - warningCount * 6))
  );
  const damaScore = Math.max(
    20,
    Math.min(
      100,
      Math.round(
        100 -
          findings.filter((f) => f.pillar === 'DATA_CONTRACTS' || f.pillar === 'PROTECTION_AT_REST')
            .length *
            10
      )
    )
  );
  const nistScore = Math.max(
    25,
    Math.min(100, Math.round(100 - criticalCount * 12 - warningCount * 5))
  );
  const dpdpaScore = Math.max(
    20,
    Math.min(
      100,
      Math.round(
        100 -
          findings.filter(
            (f) => f.pillar === 'CROSS_BORDER_AND_VENDOR' || f.pillar === 'PROTECTION_AT_REST'
          ).length *
            12 -
          criticalCount * 8
      )
    )
  );

  const scanDurationMs = Math.max(1, Math.round((performance.now() - startTime) * 100) / 100);

  return {
    healthScore,
    damaScore,
    nistScore,
    dpdpaScore,
    criticalCount,
    warningCount,
    compliantCount,
    totalEntitiesScanned,
    scanDurationMs,
    findings,
    nodeFindingsMap,
    edgeFindingsMap,
  };
}

/**
 * Helper: Shifts all downstream nodes reachable from `startNodeId` along the primary layout axis
 * by `offsetPx` (+120px in LR mode, +100px in TB mode), preserving relative manual coordinates
 * without triggering a destructive full-graph Dagre layout!
 */
function shiftDownstreamNodesDirectional(
  nodes: CustomDfdNode[],
  edges: CustomDfdEdge[],
  startNodeId: string,
  direction: 'LR' | 'TB' = 'LR',
  offsetPx: number = 120
): CustomDfdNode[] {
  const visited = new Set<string>();
  const queue: string[] = [startNodeId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (visited.has(curr)) continue;
    visited.add(curr);

    edges.forEach((e) => {
      if (e.source === curr && !visited.has(e.target)) {
        queue.push(e.target);
      }
    });
  }

  return nodes.map((n) => {
    if (!visited.has(n.id) || n.type === 'group') return n;
    return {
      ...n,
      position: {
        x: direction === 'LR' ? n.position.x + offsetPx : n.position.x,
        y: direction === 'TB' ? n.position.y + offsetPx : n.position.y,
      },
    };
  });
}

/**
 * Phase 4: Atomic Transactional Self-Healing (`applyRemediation`)
 * Executes graph mutations as atomic, undoable transactions that:
 *  1. Split the target edge (Node A) -> (Node B)
 *  2. Insert the new intermediate canonical AST node (Validator / Masking / Consent Gate)
 *  3. Shift downstream connected nodes along the primary layout axis by +120px,
 *     preserving existing relative coordinates without a full Dagre reset
 *  4. Return a complete `GraphTransactionRecord` for the Undo/Redo stack
 */
export function applyRemediation(
  nodes: CustomDfdNode[],
  edges: CustomDfdEdge[],
  action: AtomicRemediationActionType,
  targetId?: string,
  direction: 'LR' | 'TB' = 'LR'
): GraphTransactionRecord {
  const beforeNodes: CustomDfdNode[] = JSON.parse(JSON.stringify(nodes));
  const beforeEdges: CustomDfdEdge[] = JSON.parse(JSON.stringify(edges));

  let workingNodes: CustomDfdNode[] = JSON.parse(JSON.stringify(nodes));
  let workingEdges: CustomDfdEdge[] = JSON.parse(JSON.stringify(edges));
  let description = '';

  const insertIntermediateNodeBySplittingEdge = (
    edgeToSplit: CustomDfdEdge,
    nodeConfig: {
      idPrefix: string;
      label: string;
      processType: string;
      technology: string;
      nistControls: string[];
      statutoryMandate: string;
      itLabel: string;
      regLabel: string;
    }
  ) => {
    const srcNode = workingNodes.find((n) => n.id === edgeToSplit.source);
    const tgtNode = workingNodes.find((n) => n.id === edgeToSplit.target);
    if (!srcNode || !tgtNode) return;

    // 1. Shift downstream nodes from tgtNode by +120px along the primary layout axis
    workingNodes = shiftDownstreamNodesDirectional(
      workingNodes,
      workingEdges,
      tgtNode.id,
      direction,
      120
    );

    // 2. Calculate intermediate position right between Node A and shifted Node B
    const newNodeId = `${nodeConfig.idPrefix}-${Date.now().toString().slice(-4)}`;
    const midX =
      direction === 'LR'
        ? srcNode.position.x + Math.max(140, (tgtNode.position.x - srcNode.position.x) * 0.48)
        : (srcNode.position.x + tgtNode.position.x) / 2;
    const midY =
      direction === 'TB'
        ? srcNode.position.y + Math.max(110, (tgtNode.position.y - srcNode.position.y) * 0.48)
        : (srcNode.position.y + tgtNode.position.y) / 2;

    const newPentaAst: PentaNodeData = {
      id: newNodeId,
      label: nodeConfig.label,
      layer: 'operation',
      trustZone: 'app_mesh',
      cryptoAtRest: 'FIPS-140-3',
      dataContract: {
        schemaType: 'JSON_SCHEMA',
        version: 'v2.1-draft-07',
        rawContract: { enforcedBy: nodeConfig.label },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: false,
        destinationRegion: 'India (ap-south-1)',
        dpaStatus: 'Signed',
      },
      nistControls: nodeConfig.nistControls,
      metrics: {
        latencyMs: 15,
        volumePerDay: '2.5M events/day',
      },
      perspectiveLenses: {
        dataFlowLabel: nodeConfig.label,
        itArchitectureLabel: nodeConfig.itLabel,
        itTechnology: nodeConfig.technology,
        regulatoryImpactLabel: nodeConfig.regLabel,
        statutoryMandate: nodeConfig.statutoryMandate,
      },
    };

    const newNode: CustomDfdNode = {
      id: newNodeId,
      type: 'operationNode',
      parentId: srcNode.parentId || tgtNode.parentId,
      extent: srcNode.parentId || tgtNode.parentId ? 'parent' : undefined,
      position: { x: Math.round(midX), y: Math.round(midY) },
      data: {
        label: nodeConfig.label,
        category: 'Operations',
        pentaAst: newPentaAst,
        metadata: {
          processType: nodeConfig.processType,
          technology: nodeConfig.technology,
          protocol: 'mTLS 1.3 / gRPC',
          dataClassification: 'RESTRICTED_PII',
          statutoryMandate: nodeConfig.statutoryMandate,
          nistControls: nodeConfig.nistControls,
          encryptionAtRest: 'FIPS-140-3',
        },
        dataQuality: {
          score: 100,
          slaLatency: 'Real-time (<25ms)',
          hasQuarantineDLQ: true,
          rules: [
            {
              dimension: 'Validity',
              ruleDescription: `${nodeConfig.label} enforced`,
              status: 'PASS',
            },
          ],
        },
      },
    };

    // 3. Split Edge (Node A -> Intermediate -> Node B)
    workingEdges = workingEdges.filter((e) => e.id !== edgeToSplit.id);

    const edgeA: CustomDfdEdge = {
      id: `e-${srcNode.id}-${newNodeId}`,
      source: srcNode.id,
      target: newNodeId,
      type: 'dataContractEdge',
      animated: true,
      label: 'mTLS 1.3 · Schema Validated',
      data: {
        protocol: 'mTLS 1.3 / REST',
        encryption: 'mTLS',
        payloadFormat: 'JSON',
        schemaContract: 'JSON Schema Draft-07',
        timelinessSla: 'Real-time (<50ms)',
        encryptionAtRestAndTransit: true,
        dqStatus: 'PASS',
      },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' },
    };

    const edgeB: CustomDfdEdge = {
      id: `e-${newNodeId}-${tgtNode.id}`,
      source: newNodeId,
      target: tgtNode.id,
      type: 'dataContractEdge',
      animated: true,
      label: 'mTLS 1.3 · Governed Payload',
      data: {
        protocol: 'mTLS 1.3 / gRPC',
        encryption: 'TLS 1.3',
        payloadFormat: 'Avro',
        schemaContract: 'Avro v2.1 Governed Contract',
        timelinessSla: 'Real-time (<50ms)',
        encryptionAtRestAndTransit: true,
        dqStatus: 'PASS',
      },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' },
    };

    workingNodes.push(newNode);
    workingEdges.push(edgeA, edgeB);
  };

  // Find target edge or first outgoing edge from targetId
  const targetEdge =
    workingEdges.find((e) => e.id === targetId) ||
    workingEdges.find((e) => e.source === targetId) ||
    workingEdges.find((e) => e.target === targetId) ||
    workingEdges[0];

  if (action === 'INSERT_VALIDATOR_GATE' && targetEdge) {
    insertIntermediateNodeBySplittingEdge(targetEdge, {
      idPrefix: 'op-val',
      label: 'Schema Validator & DLQ Gate',
      processType: 'Validation',
      technology: 'JSON Schema Draft-07 + Kafka DLQ Sidecar',
      nistControls: ['SI-10', 'AU-2', 'CM-3'],
      statutoryMandate: 'DPDPA Sec 8(3) Completeness & Validity',
      itLabel: '[K8s Validator Pod] Schema & DLQ Gate',
      regLabel: '[Sec 8(3) SI-10 Gate] Schema Validator & DLQ',
    });
    description = 'Split conduit and inserted Schema Validator & DLQ Gate (+120px shift)';
  } else if (action === 'INSERT_MASKING_SHIELD' && targetEdge) {
    insertIntermediateNodeBySplittingEdge(targetEdge, {
      idPrefix: 'op-mask',
      label: 'PII Tokenization & Masking Shield',
      processType: 'Cryptographic Masking',
      technology: 'HashiCorp Vault FPE + FIPS 140-3 HSM',
      nistControls: ['SC-28', 'SI-19', 'SC-12'],
      statutoryMandate: 'DPDPA Sec 8(4)–(5) De-Identification',
      itLabel: '[HSM Sidecar Pod] PII Tokenization Shield',
      regLabel: '[Sec 8(5) SI-19 Shield] PII Tokenization Gate',
    });
    description = 'Split conduit and inserted PII Tokenization & Masking Shield (+120px shift)';
  } else if (action === 'INSERT_CONSENT_GATE' && targetEdge) {
    insertIntermediateNodeBySplittingEdge(targetEdge, {
      idPrefix: 'op-consent',
      label: 'DPDPA Sec 6 Consent & Notice Gate',
      processType: 'Validation',
      technology: 'Consent Manager Ledger (Sec 6(7))',
      nistControls: ['PT-2', 'PT-4', 'AC-3', 'AU-2'],
      statutoryMandate: 'DPDPA Sec 5 & Sec 6 Lawful Consent',
      itLabel: '[OIDC Policy Pod] Sec 6 Consent Ledger Gate',
      regLabel: '[Sec 6 PT-4 Gate] Consent & Notice Artifact Verifier',
    });
    description = 'Split conduit and inserted DPDPA Sec 6 Consent & Notice Gate (+120px shift)';
  } else if (action === 'ENFORCE_MTLS_TRANSIT') {
    workingEdges = workingEdges.map((e) => {
      if (targetId && e.id !== targetId && e.source !== targetId && e.target !== targetId) {
        return e;
      }
      const edgeAst = ensureEdgePentaAst(e);
      return {
        ...e,
        label: 'mTLS 1.3 / gRPC (Encrypted)',
        data: {
          ...e.data,
          protocol: 'mTLS 1.3 / gRPC',
          encryption: 'mTLS',
          schemaContract: e.data?.schemaContract || 'JSON Schema Draft-07',
          encryptionAtRestAndTransit: true,
          dqStatus: 'PASS',
          dqViolations: [],
          pentaEdgeAst: {
            ...edgeAst,
            protocol: 'mTLS 1.3 / gRPC',
            encryptionInTransit: 'mTLS-1.3',
            nistControls: ['SC-8', 'SC-8(1)', 'SC-23', 'SI-10'],
          },
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' },
      };
    });
    description = 'Upgraded conduit transit encryption to mTLS 1.3 + JSON Schema Contract (SC-8)';
  } else if (action === 'ENFORCE_AT_REST_CRYPTO') {
    workingNodes = workingNodes.map((n) => {
      if (targetId && n.id !== targetId && n.type !== 'childNode') return n;
      if (n.type !== 'childNode' && n.data.category !== 'Child') return n;
      const ast = ensureNodePentaAst(n);
      return {
        ...n,
        data: {
          ...n.data,
          pentaAst: {
            ...ast,
            cryptoAtRest: 'FIPS-140-3',
            nistControls: Array.from(new Set([...ast.nistControls, 'SC-28', 'SC-28(1)', 'SC-12'])),
          },
          metadata: {
            ...n.data.metadata,
            encryptionAtRest: 'AES-256-GCM + HSM (FIPS 140-3)',
            nistControls: Array.from(new Set([...(n.data.metadata?.nistControls || []), 'SC-28', 'SC-12'])),
          },
        },
      };
    });
    description = 'Enforced AES-256-GCM + FIPS 140-3 HSM encryption at rest (SC-28)';
  } else if (action === 'SIGN_VENDOR_DPA_AND_SOVEREIGNTY') {
    workingNodes = workingNodes.map((n) => {
      if (targetId && n.id !== targetId) return n;
      const ast = ensureNodePentaAst(n);
      return {
        ...n,
        data: {
          ...n.data,
          pentaAst: {
            ...ast,
            dpdpaProfile: {
              lawfulBasis: ast.dpdpaProfile?.lawfulBasis || 'Sec_6_Consent',
              isCrossBorder: Boolean(ast.dpdpaProfile?.isCrossBorder),
              destinationRegion: ast.dpdpaProfile?.destinationRegion || 'India (ap-south-1)',
              dpaStatus: 'Signed',
            },
            nistControls: Array.from(new Set([...ast.nistControls, 'SA-9', 'CA-3', 'SC-7(5)'])),
          },
          metadata: {
            ...n.data.metadata,
            statutoryMandate: 'DPDPA Sec 8(2) Signed DPA & Sec 16 Sovereign Whitelist',
          },
        },
      };
    });
    description = 'Locked signed DPDPA Sec 8(2) Processor DPA & Sec 16 Sovereign Guardrail (SA-9 / CA-3)';
  } else {
    // HEAL_ALL_COMPOSITE: Non-destructively heal edges, at-rest crypto, and split direct bypass edges
    const bypassEdge = workingEdges.find((e) => {
      const s = workingNodes.find((n) => n.id === e.source);
      const t = workingNodes.find((n) => n.id === e.target);
      return (
        (s?.type === 'sourceNode' || s?.data.category === 'Source') &&
        (t?.type === 'childNode' || t?.data.category === 'Child')
      );
    });

    if (bypassEdge) {
      insertIntermediateNodeBySplittingEdge(bypassEdge, {
        idPrefix: 'op-shield',
        label: 'Consent Validator & PII Tokenization Shield',
        processType: 'Cryptographic Masking',
        technology: 'Consent Ledger + Vault FPE Tokenizer',
        nistControls: ['PT-2', 'SI-10', 'SI-19', 'SC-28'],
        statutoryMandate: 'DPDPA Sec 6 & Sec 8(5) Safeguard',
        itLabel: '[HSM Sidecar Pod] Consent & PII Tokenization Shield',
        regLabel: '[Sec 6 & 8(5) Gate] Consent & PII Tokenization Shield',
      });
    } else if (
      !workingNodes.some(
        (n) =>
          (n.type === 'operationNode' || n.data.category === 'Operations') &&
          /mask|token|consent|validat/i.test(n.data.label)
      ) &&
      workingEdges[0]
    ) {
      insertIntermediateNodeBySplittingEdge(workingEdges[0], {
        idPrefix: 'op-shield',
        label: 'Consent Validator & PII Tokenization Shield',
        processType: 'Cryptographic Masking',
        technology: 'Consent Ledger + Vault FPE Tokenizer',
        nistControls: ['PT-2', 'SI-10', 'SI-19', 'SC-28'],
        statutoryMandate: 'DPDPA Sec 6 & Sec 8(5) Safeguard',
        itLabel: '[HSM Sidecar Pod] Consent & PII Tokenization Shield',
        regLabel: '[Sec 6 & 8(5) Gate] Consent & PII Tokenization Shield',
      });
    }

    // Upgrade all nodes & edges in place without changing existing node coordinates
    workingNodes = workingNodes.map((n) => {
      const ast = ensureNodePentaAst(n);
      return {
        ...n,
        data: {
          ...n.data,
          pentaAst: {
            ...ast,
            cryptoAtRest: 'FIPS-140-3',
            dpdpaProfile: {
              lawfulBasis: ast.dpdpaProfile?.lawfulBasis || 'Sec_6_Consent',
              isCrossBorder: Boolean(ast.dpdpaProfile?.isCrossBorder),
              destinationRegion: ast.dpdpaProfile?.destinationRegion || 'India (ap-south-1)',
              dpaStatus: 'Signed',
            },
            nistControls: Array.from(
              new Set([...ast.nistControls, 'SC-8', 'SC-28', 'SI-10', 'PT-2'])
            ),
          },
          metadata: {
            ...n.data.metadata,
            encryptionAtRest: 'AES-256-GCM + HSM (FIPS 140-3)',
            protocol: 'mTLS 1.3 / gRPC',
          },
        },
      };
    });

    workingEdges = workingEdges.map((e) => {
      const edgeAst = ensureEdgePentaAst(e);
      return {
        ...e,
        label: e.label && !/raw|unencrypted/i.test(String(e.label)) ? e.label : 'mTLS 1.3 / gRPC',
        data: {
          ...e.data,
          protocol: 'mTLS 1.3 / gRPC',
          encryption: 'mTLS',
          schemaContract: e.data?.schemaContract || 'JSON Schema Draft-07',
          encryptionAtRestAndTransit: true,
          dqStatus: 'PASS',
          dqViolations: [],
          pentaEdgeAst: {
            ...edgeAst,
            protocol: 'mTLS 1.3 / gRPC',
            encryptionInTransit: 'mTLS-1.3',
            nistControls: ['SC-8', 'SC-23', 'SI-10', 'AU-2'],
          },
        },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#10b981' },
      };
    });

    description =
      'Executed Atomic Self-Healing across Data Contracts, mTLS 1.3 Transit, FIPS 140-3 At-Rest Crypto & DPDPA Gates';
  }

  return {
    id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    action,
    targetId,
    description,
    beforeNodes,
    beforeEdges,
    afterNodes: workingNodes,
    afterEdges: workingEdges,
  };
}
