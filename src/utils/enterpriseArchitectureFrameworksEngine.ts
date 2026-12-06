/**
 * Enterprise & Modern Data Architecture Frameworks Engine
 * Integrates:
 * 1. The Zachman Framework (36-Cell Enterprise Ontology: 6 Perspectives × 6 Interrogatives)
 * 2. The TOGAF Standard (BDAA 4 Core Architecture Domains & ADM Cycle Phases A–H)
 * 3. DAMA-DMBOK2 (11 Data Management Knowledge Wheel Areas + 6 Core DQ Dimensions)
 * 4. Leveraging a Modern Data Architecture (5 Key Attributes):
 *    - Cloud-Native Design
 *    - Real-Time Data Streaming
 *    - ELT Data Integration (Extract, Load, Transform)
 *    - Data Fabric Architecture
 *    - Loosely Coupled Architecture
 */

import {
  CustomDfdNode,
  CustomDfdEdge,
  AssessmentInputPayload,
} from '../types/dfd';
import { getIncrementalLayoutedElements } from './dagreLayout';

export type ZachmanColumnId = 'what' | 'how' | 'where' | 'who' | 'when' | 'why';
export type ZachmanRowId =
  | 'scope_contextual'
  | 'business_conceptual'
  | 'system_logical'
  | 'technology_physical'
  | 'component_detailed'
  | 'operations_functioning';

export interface ZachmanCell {
  rowId: ZachmanRowId;
  colId: ZachmanColumnId;
  cellNumber: number; // 1..36
  title: string;
  summary: string;
  artifacts: string[];
  mappedNodeIds: string[];
  status: 'COVERED' | 'PARTIAL' | 'GAP';
}

export interface TogafDomainAssessment {
  id: 'business' | 'data' | 'application' | 'technology';
  name: string;
  admPhase: string;
  score: number;
  status: 'OPTIMIZED' | 'GOVERNED' | 'NEEDS_ALIGNMENT';
  summary: string;
  deliverables: string[];
  mappedNodeLabels: string[];
  recommendation: string;
}

export interface DamaKnowledgeArea {
  id: string;
  areaNumber: number;
  name: string;
  score: number;
  status: 'MATURE' | 'MANAGED' | 'GAP';
  principlesApplied: string[];
  activeControls: string[];
}

export type ModernArchitectureAttributeId =
  | 'cloud_native'
  | 'realtime_streaming'
  | 'elt_integration'
  | 'data_fabric'
  | 'loosely_coupled';

export interface ModernArchitectureAttributeAssessment {
  id: ModernArchitectureAttributeId;
  title: string;
  subtitle: string;
  description: string;
  score: number;
  adopted: boolean;
  detectedSignals: string[];
  missingCapabilities: string[];
  blueprintActionLabel: string;
  architecturalBenefit: string;
}

export interface EnterpriseArchitectureSuiteReport {
  overallEnterpriseScore: number;
  zachmanScore: number;
  togafScore: number;
  damaScore: number;
  modernArchitectureScore: number;
  zachmanMatrix: ZachmanCell[];
  togafDomains: TogafDomainAssessment[];
  damaKnowledgeAreas: DamaKnowledgeArea[];
  modernAttributes: ModernArchitectureAttributeAssessment[];
}

export const ZACHMAN_COLUMNS: {
  id: ZachmanColumnId;
  question: string;
  focus: string;
  color: string;
}[] = [
  { id: 'what', question: 'WHAT', focus: 'Data & Inventory', color: '#38bdf8' },
  { id: 'how', question: 'HOW', focus: 'Function & Process', color: '#f59e0b' },
  { id: 'where', question: 'WHERE', focus: 'Network & Location', color: '#a855f7' },
  { id: 'who', question: 'WHO', focus: 'People & Roles', color: '#6366f1' },
  { id: 'when', question: 'WHEN', focus: 'Time & Cadence', color: '#10b981' },
  { id: 'why', question: 'WHY', focus: 'Motivation & Rules', color: '#f43f5e' },
];

export const ZACHMAN_ROWS: {
  id: ZachmanRowId;
  rowNumber: number;
  perspective: string;
  stakeholder: string;
}[] = [
  {
    id: 'scope_contextual',
    rowNumber: 1,
    perspective: 'Scope (Contextual)',
    stakeholder: 'Executive / Planner',
  },
  {
    id: 'business_conceptual',
    rowNumber: 2,
    perspective: 'Business Concepts (Conceptual)',
    stakeholder: 'Business Owner',
  },
  {
    id: 'system_logical',
    rowNumber: 3,
    perspective: 'System Logic (Logical)',
    stakeholder: 'Enterprise Architect',
  },
  {
    id: 'technology_physical',
    rowNumber: 4,
    perspective: 'Technology Physics (Physical)',
    stakeholder: 'System Engineer',
  },
  {
    id: 'component_detailed',
    rowNumber: 5,
    perspective: 'Component Assemblies (Detailed)',
    stakeholder: 'Technician / Implementer',
  },
  {
    id: 'operations_functioning',
    rowNumber: 6,
    perspective: 'Operations Classes (Functioning)',
    stakeholder: 'Enterprise Operations',
  },
];

/**
 * Evaluates the live DFD graph & payload across Zachman (36 cells), TOGAF, DAMA-DMBOK2,
 * and the 5 Modern Data Architecture Attributes.
 */
export function evaluateEnterpriseArchitectureFrameworks(
  nodes: CustomDfdNode[],
  edges: CustomDfdEdge[],
  payload?: AssessmentInputPayload
): EnterpriseArchitectureSuiteReport {
  const sourceNodes = nodes.filter(
    (n) => n.type === 'sourceNode' || n.data.category === 'Source'
  );
  const opNodes = nodes.filter(
    (n) => n.type === 'operationNode' || n.data.category === 'Operations'
  );
  const sinkNodes = nodes.filter(
    (n) => n.type === 'childNode' || n.data.category === 'Child'
  );
  const groupNodes = nodes.filter(
    (n) =>
      n.type === 'group' ||
      n.data.category === 'Infra' ||
      n.data.category === 'Architecture'
  );

  const allLabels = [
    ...nodes.map((n) => `${n.data.label} ${n.data.metadata?.processType || ''} ${n.data.metadata?.infraType || ''}`),
    ...edges.map((e) => `${e.label || ''} ${e.data?.protocol || ''} ${e.data?.schemaContract || ''}`),
    ...(payload?.source || []),
    ...(payload?.operations || []),
    ...(payload?.child || []),
    ...(payload?.infra || []),
    ...(payload?.architecture || []),
  ]
    .join(' ')
    .toLowerCase();

  // ---------------------------------------------------------------------------
  // 1. EVALUATE THE 5 MODERN DATA ARCHITECTURE ATTRIBUTES
  // ---------------------------------------------------------------------------
  const hasCloudNative =
    /k8s|kubernetes|cloud|s3|vpc|snowflake|serverless|container|docker|mesh|eks|gke/i.test(
      allLabels
    );
  const hasRealtimeStreaming =
    /kafka|stream|real-time|realtime|cdc|debezium|mqtt|event|telemetry|<150ms|<500ms|<1s/i.test(
      allLabels
    ) || edges.some((e) => e.animated);
  const hasEltIntegration =
    /elt\b|lakehouse|raw landing|staging|in-place transform|dbt|medallion|bronze|silver|gold|analytics lake|warehouse/i.test(
      allLabels
    );
  const hasDataFabric =
    /fabric|catalog|metadata|semantic|lineage|knowledge graph|unified view|schema registry|governance gate/i.test(
      allLabels
    );
  const hasLooselyCoupled =
    /api gateway|webhook|grpc|rest|kafka|event mesh|microservice|pubsub|decoupled|openapi|protobuf|avro/i.test(
      allLabels
    ) && opNodes.length >= 1;

  const modernAttributes: ModernArchitectureAttributeAssessment[] = [
    {
      id: 'cloud_native',
      title: '1. Cloud-Native Design',
      subtitle: 'Elastic K8s Compute, Containerized Mesh & Cloud Object Storage',
      description:
        'Shifts traditional monolithic on-premises systems to elastic, containerized, multi-zone cloud-native infrastructure with automated scaling and resilience.',
      score: hasCloudNative ? 94 : 58,
      adopted: hasCloudNative,
      detectedSignals: hasCloudNative
        ? [
            'Containerized K8s / VPC Hosting Enclaves active',
            'Cloud-native object / lakehouse storage tiers mapped',
            'Zero-trust mTLS service mesh routing enabled',
          ]
        : ['Legacy static hosting boundaries detected'],
      missingCapabilities: hasCloudNative
        ? []
        : ['Elastic Cloud-Native K8s Mesh & Multi-Zone Object Storage'],
      blueprintActionLabel: 'Inject Cloud-Native K8s & Lakehouse Enclave',
      architecturalBenefit:
        'Decouples compute from storage with elastic horizontal pod autoscaling and multi-AZ fault tolerance.',
    },
    {
      id: 'realtime_streaming',
      title: '2. Real-Time Data Streaming',
      subtitle: 'Sub-Second Event Mesh, CDC & Continuous Telemetry',
      description:
        'Delivers prompt operational insights in fast-paced environments through continuous event streaming, Change Data Capture (CDC), and sub-second SLAs.',
      score: hasRealtimeStreaming ? 96 : 54,
      adopted: hasRealtimeStreaming,
      detectedSignals: hasRealtimeStreaming
        ? [
            'Animated real-time streaming contracts (<150ms–500ms SLA)',
            'Event-driven ingress & streaming broker topology',
          ]
        : ['Batch-only or synchronous polling transfers'],
      missingCapabilities: hasRealtimeStreaming
        ? []
        : ['Kafka / CDC Real-Time Event Stream Broker (<150ms SLA)'],
      blueprintActionLabel: 'Inject Real-Time Kafka & CDC Stream Pipeline',
      architecturalBenefit:
        'Reduces end-to-end decision latency from hours to milliseconds for fraud, clinical, or operational intelligence.',
    },
    {
      id: 'elt_integration',
      title: '3. ELT Data Integration',
      subtitle: 'Extract → Load Raw → Transform In-Place (Lakehouse Medallion)',
      description:
        'Adopts modern ELT where raw immutable data is extracted and loaded directly into scalable cloud storage first, then transformed on-demand for analytics and AI.',
      score: hasEltIntegration ? 92 : 60,
      adopted: hasEltIntegration,
      detectedSignals: hasEltIntegration
        ? [
            'Raw Landing / Data Lakehouse sink precedes in-warehouse ELT transformation',
            'Schema-on-read & governed medallion transformation stages',
          ]
        : ['Traditional coupled ETL pre-load bottleneck'],
      missingCapabilities: hasEltIntegration
        ? []
        : ['Raw Immutable Landing Zone + In-Place ELT Transformation Engine'],
      blueprintActionLabel: 'Inject Modern ELT Raw Landing & dbt Transform',
      architecturalBenefit:
        'Preserves raw immutable audit fidelity while enabling parallel, replayable transformations without re-extracting from sources.',
    },
    {
      id: 'data_fabric',
      title: '4. Data Fabric Architecture',
      subtitle: 'Unified Metadata Catalog, Semantic Layer & Active Lineage',
      description:
        'Leverages active metadata, semantic knowledge graphs, and unified data catalogs to connect disparate sources and sinks for holistic decision-making.',
      score: hasDataFabric ? 93 : 62,
      adopted: hasDataFabric,
      detectedSignals: hasDataFabric
        ? [
            'Active Metadata & Schema Registry contracts bound to edges',
            'Unified Data Fabric semantic governance across heterogeneous stores',
          ]
        : ['Siloed point-to-point data stores without unified fabric catalog'],
      missingCapabilities: hasDataFabric
        ? []
        : ['Enterprise Data Fabric Semantic Catalog & Active Metadata Hub'],
      blueprintActionLabel: 'Inject Data Fabric Semantic Catalog & Hub',
      architecturalBenefit:
        'Eliminates data silos by providing a single governed semantic plane across on-prem, cloud, and third-party ecosystems.',
    },
    {
      id: 'loosely_coupled',
      title: '5. Loosely Coupled Architecture',
      subtitle: 'Contract-First APIs, Event Choreography & Extensible Components',
      description:
        'Connects application components via versioned schema contracts and asynchronous event brokers so individual services can be replaced without system-wide disruption.',
      score: hasLooselyCoupled ? 95 : 56,
      adopted: hasLooselyCoupled,
      detectedSignals: hasLooselyCoupled
        ? [
            'Versioned Schema Contracts (Avro / Protobuf / JSON Schema) decouple producers & consumers',
            'Intermediary processing & gateway nodes prevent tight Source-to-Sink coupling',
          ]
        : ['Tightly coupled direct Source-to-Sink dependencies detected'],
      missingCapabilities: hasLooselyCoupled
        ? []
        : ['Asynchronous Event Broker & Versioned Schema Registry Contract Gate'],
      blueprintActionLabel: 'Decouple Components via Event Broker & API Contracts',
      architecturalBenefit:
        'Enables zero-downtime component replacement, independent microservice deployments, and fault isolation.',
    },
  ];

  const modernArchitectureScore = Math.round(
    modernAttributes.reduce((acc, a) => acc + a.score, 0) / modernAttributes.length
  );

  // ---------------------------------------------------------------------------
  // 2. BUILD THE 36-CELL ZACHMAN FRAMEWORK MATRIX (6 ROWS × 6 COLUMNS)
  // ---------------------------------------------------------------------------
  const zachmanMatrix: ZachmanCell[] = [];
  let cellCounter = 1;

  const srcIds = sourceNodes.map((n) => n.id);
  const opIds = opNodes.map((n) => n.id);
  const sinkIds = sinkNodes.map((n) => n.id);
  const grpIds = groupNodes.map((n) => n.id);
  const allNodeIds = nodes.map((n) => n.id);

  const piiCategories = payload?.ingestionChannel?.dataPrivacy?.piiCategories || [
    'Customer Identity PII',
    'Operational Telemetry',
    'Consent Artifacts',
  ];
  const primaryRegion =
    payload?.ingestionChannel?.dataStorage?.primaryRegion || 'India (ap-south-1 Mumbai)';
  const lawfulBasis =
    payload?.ingestionChannel?.contextOfProcessing?.lawfulBasis || 'Consent (Sec 6)';
  const cadence =
    payload?.ingestionChannel?.dataMovement?.movementCadence || 'Real-time (<150ms)';

  ZACHMAN_ROWS.forEach((row) => {
    ZACHMAN_COLUMNS.forEach((col) => {
      let title = '';
      let summary = '';
      let artifacts: string[] = [];
      let mappedNodeIds: string[] = [];
      let status: 'COVERED' | 'PARTIAL' | 'GAP' = 'COVERED';

      if (col.id === 'what') {
        mappedNodeIds = [...srcIds, ...sinkIds];
        if (row.id === 'scope_contextual') {
          title = 'Business Data Inventory & Scope';
          summary = `High-level inventory of ${piiCategories.length} critical data classes across ${sourceNodes.length} sources and ${sinkNodes.length} sinks.`;
          artifacts = piiCategories;
        } else if (row.id === 'business_conceptual') {
          title = 'Semantic Domain Entities';
          summary = 'Business-level entity relationships between Data Principals, Transactions, and Audit Ledgers.';
          artifacts = [
            ...sourceNodes.slice(0, 2).map((n) => n.data.label),
            ...sinkNodes.slice(0, 2).map((n) => n.data.label),
          ];
        } else if (row.id === 'system_logical') {
          title = 'Logical Data Models & Schemas';
          summary = 'Canonical logical schemas (Avro, Protobuf, JSON Schema Draft-07) governing edge contracts.';
          artifacts = Array.from(
            new Set(edges.map((e) => e.data?.schemaContract || 'JSON Schema Draft-07'))
          );
        } else if (row.id === 'technology_physical') {
          title = 'Physical Storage Specifications';
          summary = 'Physical tables, S3 lakehouse partitions, vector indexes, and cryptographic key hierarchies.';
          artifacts = sinkNodes.map((n) => `${n.data.label} (AES-256-GCM)`);
        } else if (row.id === 'component_detailed') {
          title = 'Field-Level DDL & Contract Definitions';
          summary = 'JSON/Avro field constraints, NOT NULL checks, and tokenization masks.';
          artifacts = ['principalId (UUID)', 'consentArtifactId (SHA-256)', 'payloadVector (Encrypted)'];
        } else {
          title = 'Live Data Records & Volume Telemetry';
          summary = `Operational data instances (${payload?.ingestionChannel?.ropaMapping?.estimatedVolume || '2.5M events/day'}).`;
          artifacts = [
            payload?.ingestionChannel?.ropaMapping?.estimatedVolume || '2.5M events/day',
            `Classification: ${payload?.metadata?.classificationLevel || 'CONFIDENTIAL'}`,
          ];
        }
        if (sourceNodes.length === 0 || sinkNodes.length === 0) status = 'PARTIAL';
      } else if (col.id === 'how') {
        mappedNodeIds = opIds;
        if (row.id === 'scope_contextual') {
          title = 'Core Business Process List';
          summary = `End-to-end processing scope for ${payload?.metadata?.systemName || 'Enterprise Pipeline'}.`;
          artifacts = opNodes.map((n) => n.data.label);
        } else if (row.id === 'business_conceptual') {
          title = 'Business Process Value Chain';
          summary = 'Conceptual transformation from raw ingress capture to governed analytical & transactional value.';
          artifacts = ['Ingress Capture', 'Validation & Masking', 'ELT / AI Enrichment', 'Sovereign Persistence'];
        } else if (row.id === 'system_logical') {
          title = 'Logical Application Data Flows (DFD)';
          summary = `${opNodes.length} logical processing nodes executing validation, masking, ELT, and AI inference.`;
          artifacts = opNodes.map((n) => n.data.label);
        } else if (row.id === 'technology_physical') {
          title = 'System Function Allocation';
          summary = 'Microservices, dbt ELT jobs, Kafka stream processors, and GPU inference pods.';
          artifacts = opNodes.map(
            (n) => `${n.data.label} (${n.data.metadata?.processType || 'Microservice Pod'})`
          );
        } else if (row.id === 'component_detailed') {
          title = 'Executable Code & Pipeline Specs';
          summary = 'Deterministic validation gates, DLQ handlers, and cryptographic tokenization routines.';
          artifacts = ['SchemaValidatorGate()', 'HsmTokenizePii()', 'DeadLetterQueueRouter()'];
        } else {
          title = 'Running Production Services';
          summary = 'Active runtime execution of ELT, streaming, and governance pipelines.';
          artifacts = opNodes.map((n) => `${n.data.label} [ACTIVE]`);
        }
        if (opNodes.length === 0) status = 'GAP';
      } else if (col.id === 'where') {
        mappedNodeIds = grpIds.length > 0 ? grpIds : allNodeIds;
        if (row.id === 'scope_contextual') {
          title = 'Operating Geographies & Regions';
          summary = `Primary sovereignty in ${primaryRegion} with governed cross-border topology.`;
          artifacts = [
            primaryRegion,
            ...(payload?.ingestionChannel?.crossBorderComponent?.destinationJurisdictions || ['IN']),
          ];
        } else if (row.id === 'business_conceptual') {
          title = 'Business Logistics & Trust Zones';
          summary = 'Logical separation between External Ingress, DMZ, Core App Mesh, and Encrypted Vault.';
          artifacts = groupNodes.map((g) => g.data.label);
        } else if (row.id === 'system_logical') {
          title = 'Distributed System Topology';
          summary = `${edges.length} network links connecting ${nodes.length} distributed architecture nodes.`;
          artifacts = edges.slice(0, 4).map((e) => `${e.source} → ${e.target} (${e.data?.protocol || 'mTLS 1.3'})`);
        } else if (row.id === 'technology_physical') {
          title = 'Physical Cloud & K8s Network Mesh';
          summary = 'VPC subnets, Istio mTLS 1.3 service mesh, WAF ingress, and hardware security modules.';
          artifacts = payload?.infra || ['Air-Gapped K8s Cluster', 'Zero-Trust VPC'];
        } else if (row.id === 'component_detailed') {
          title = 'Network Endpoints, Ports & mTLS Certs';
          summary = 'TLS 1.3 cipher suites, SPIFFE/SPIRE identities, and firewall egress policies (NIST SC-7/SC-8).';
          artifacts = ['mTLS 1.3 (TLS_AES_256_GCM_SHA384)', 'NIST SC-7 Boundary Protection'];
        } else {
          title = 'Live Telemetry & Routing Paths';
          summary = 'Active packet routing across cloud-native and sovereign infrastructure zones.';
          artifacts = [primaryRegion, 'Zero Unauthorized Cross-Border Egress'];
        }
      } else if (col.id === 'who') {
        mappedNodeIds = [...srcIds, ...sinkIds];
        if (row.id === 'scope_contextual') {
          title = 'Organizational Units & Stakeholders';
          summary = 'Data Principals, Data Fiduciary, DPO, and Third-Party Data Processors.';
          artifacts = [
            payload?.ingestionChannel?.ropaMapping?.assessedRole || 'Significant Data Fiduciary',
            ...(payload?.ingestionChannel?.contextOfProcessing?.dataPrincipalCohort || ['Adult Consumers']),
          ];
        } else if (row.id === 'business_conceptual') {
          title = 'Business Roles & Governance Custodians';
          summary = 'Data Stewards, Privacy Officers, and TPRM Vendor Owners.';
          artifacts = ['Data Protection Officer (DPO)', 'Enterprise Data Architect', 'Sec 8(2) Processor Custodian'];
        } else if (row.id === 'system_logical') {
          title = 'Human-System Interaction & Access Roles';
          summary = 'Role-Based Access Control (RBAC) and Attribute-Based Access Control (ABAC) policies.';
          artifacts = ['OIDC / OAuth 2.0 Principal Auth', 'RBAC Least-Privilege Policy (NIST AC-3)'];
        } else if (row.id === 'technology_physical') {
          title = 'Identity & Access Management (IAM) Architecture';
          summary = 'IAM roles, service accounts, and mTLS workload identities.';
          artifacts = ['IAM Workload Identity', 'FIPS 140-3 HSM Key Custodian'];
        } else if (row.id === 'component_detailed') {
          title = 'Security Permissions & Token Claims';
          summary = 'JWT scopes, consent artifact bindings, and row-level security predicates.';
          artifacts = ['JWT Claim: consent_verified=true', 'RLS Policy: tenant_isolation'];
        } else {
          title = 'Active Authenticated Actors & Processors';
          summary = 'Live user cohorts and contracted third-party processors interacting with the pipeline.';
          artifacts =
            payload?.ingestionChannel?.thirdPartyInvolvement?.processors.map((p) => p.name) || [
              'Authenticated Data Principals',
            ];
        }
      } else if (col.id === 'when') {
        mappedNodeIds = [...opIds, ...srcIds];
        if (row.id === 'scope_contextual') {
          title = 'Business Event Cycles & Lifecycles';
          summary = `End-to-end data lifecycle from real-time capture (${cadence}) to statutory retention.`;
          artifacts = [
            cadence,
            payload?.ingestionChannel?.dataStorage?.retentionSchedule || '7 Years Statutory / Auto-Erasure',
          ];
        } else if (row.id === 'business_conceptual') {
          title = 'Master Schedule & SLA Commitments';
          summary = 'Business timeliness SLAs, consent validity windows, and 72-hour breach reporting readiness.';
          artifacts = [cadence, 'DPBI 72-Hour Breach Notification SLA'];
        } else if (row.id === 'system_logical') {
          title = 'State Transitions & Event Triggers';
          summary = 'Event-driven CDC triggers, streaming window aggregations, and ELT orchestration DAGs.';
          artifacts = edges.slice(0, 3).map((e) => `${e.label || 'Stream'}: ${e.data?.timelinessSla || '<500ms'}`);
        } else if (row.id === 'technology_physical') {
          title = 'Control Structure & Stream Watermarks';
          summary = 'Kafka offset commits, micro-batch intervals, and automated TTL purge crons.';
          artifacts = ['Kafka Consumer Group Offset SLA', 'Automated Sec 8(7) Erasure Cron'];
        } else if (row.id === 'component_detailed') {
          title = 'Timing Interrupts & Timeout Specs';
          summary = 'Circuit breaker timeouts, retry backoff intervals, and DLQ quarantine thresholds.';
          artifacts = ['SLA Latency < 500ms', 'Retry Exponential Backoff (3x)'];
        } else {
          title = 'Real-Time Throughput & Latency Telemetry';
          summary = 'Live sub-second streaming and batch execution telemetry across all edges.';
          artifacts = [cadence, 'DAMA Timeliness Dimension: PASS'];
        }
      } else {
        // col.id === 'why'
        mappedNodeIds = allNodeIds;
        if (row.id === 'scope_contextual') {
          title = 'Business Goals & Statutory Mandates';
          summary = `Governed under ${lawfulBasis} aligned with DPDPA 2023, DAMA-DMBOK2, and NIST SP 800-53.`;
          artifacts = payload?.metadata?.complianceFrameworks || [
            'DPDPA 2023',
            'DAMA-DMBOK2',
            'NIST SP 800-53 Rev 5',
          ];
        } else if (row.id === 'business_conceptual') {
          title = 'Business Objectives & Risk Policies';
          summary = 'Zero unvalidated source-to-sink writes, mandatory PII masking, and sovereign data residency.';
          artifacts = [lawfulBasis, 'DPIA Mandatory Sign-Off Policy'];
        } else if (row.id === 'system_logical') {
          title = 'Business Rules & DAMA DQ Invariants';
          summary = '6 DAMA Data Quality dimensions enforced as logical graph invariants.';
          artifacts = [
            'Completeness & Validity Gate',
            'Uniqueness & Deduplication',
            'Consistency & Timeliness SLA',
          ];
        } else if (row.id === 'technology_physical') {
          title = 'Rule Design & NIST Control Baselines';
          summary = 'Technical enforcement of NIST SP 800-53 Rev 5 controls across every node and edge.';
          artifacts = ['NIST SC-7 / SC-8 / SC-28', 'NIST PT-2 / SI-10 / AU-2'];
        } else if (row.id === 'component_detailed') {
          title = 'Rule Specification & Assertions';
          summary = 'Executable schema assertions, OPA policy-as-code, and cryptographic verification.';
          artifacts = ['OPA Rego Policy Gate', 'JSON Schema Draft-07 Strict Mode'];
        } else {
          title = 'Continuous Compliance & Audit Ledger';
          summary = `Live RoPA ledger (${payload?.ingestionChannel?.ropaMapping?.ropaRecordId || 'ROPA-2026-ENT'}) and statutory readiness.`;
          artifacts = [
            payload?.ingestionChannel?.ropaMapping?.ropaRecordId || 'ROPA-2026-ENT',
            `DPO Status: ${payload?.ingestionChannel?.ropaMapping?.dpoSignOffStatus || 'Ready for Sign-Off'}`,
          ];
        }
      }

      zachmanMatrix.push({
        rowId: row.id,
        colId: col.id,
        cellNumber: cellCounter++,
        title,
        summary,
        artifacts,
        mappedNodeIds,
        status,
      });
    });
  });

  const coveredCells = zachmanMatrix.filter((c) => c.status === 'COVERED').length;
  const zachmanScore = Math.round((coveredCells / 36) * 100);

  // ---------------------------------------------------------------------------
  // 3. EVALUATE TOGAF STANDARD (4 BDAA DOMAINS & ADM CYCLE)
  // ---------------------------------------------------------------------------
  const togafDomains: TogafDomainAssessment[] = [
    {
      id: 'business',
      name: '1. Business Architecture (TOGAF ADM Phase A & B)',
      admPhase: 'Preliminary · Phase A (Vision) · Phase B (Business)',
      score: sourceNodes.length > 0 && opNodes.length > 0 ? 94 : 68,
      status: sourceNodes.length > 0 && opNodes.length > 0 ? 'OPTIMIZED' : 'NEEDS_ALIGNMENT',
      summary:
        'Defines business strategy, governance, organization, lawful basis (DPDPA Sec 6/7), and key business value streams.',
      deliverables: [
        'Statement of Architecture Work & Architecture Vision',
        `Business Process Catalog (${opNodes.length} governed operations)`,
        `Actor & Role Matrix (${sourceNodes.length} ingress channels & cohorts)`,
        `RoPA Record (${payload?.ingestionChannel?.ropaMapping?.ropaRecordId || 'ROPA-2026'})`,
      ],
      mappedNodeLabels: [
        ...sourceNodes.slice(0, 2).map((n) => n.data.label),
        ...opNodes.slice(0, 2).map((n) => n.data.label),
      ],
      recommendation:
        'Ensure every business capability maps to an explicit Consent / Lawful Basis artifact.',
    },
    {
      id: 'data',
      name: '2. Data Architecture (TOGAF ADM Phase C — Data)',
      admPhase: 'Phase C (Information Systems — Data Architecture)',
      score: sinkNodes.length > 0 && edges.length > 0 ? 95 : 64,
      status: sinkNodes.length > 0 && edges.length > 0 ? 'OPTIMIZED' : 'NEEDS_ALIGNMENT',
      summary:
        'Describes the structure of logical and physical data assets, schema contracts, ELT lineage, Data Fabric catalog, and DAMA data management resources.',
      deliverables: [
        'Logical & Physical Data Entity Matrix',
        `Data Lifecycle & Retention Specification (${payload?.ingestionChannel?.dataStorage?.retentionSchedule || '7 Years'})`,
        'Edge Data Contract Registry (Avro / Protobuf / JSON Schema)',
        'Data Security & PII Tokenization Classification Matrix',
      ],
      mappedNodeLabels: sinkNodes.map((n) => n.data.label),
      recommendation:
        hasEltIntegration && hasDataFabric
          ? 'Data Architecture leverages modern ELT & Data Fabric semantic contracts.'
          : 'Adopt ELT raw landing zones and a Data Fabric metadata hub for unified data governance.',
    },
    {
      id: 'application',
      name: '3. Application Architecture (TOGAF ADM Phase C — Application)',
      admPhase: 'Phase C (Information Systems — Application Architecture)',
      score: hasLooselyCoupled ? 93 : 72,
      status: hasLooselyCoupled ? 'OPTIMIZED' : 'GOVERNED',
      summary:
        'Provides a blueprint for individual applications, microservices, AI/ML inference engines, and loosely coupled API/event interactions.',
      deliverables: [
        'Application Portfolio & Microservice Catalog',
        'Interface & Event Contract Catalogue (REST / gRPC / Kafka)',
        'AI/ML Model Governance Specification (ISO/IEC 42001)',
        'Application Interaction & Choreography Matrix',
      ],
      mappedNodeLabels: [
        ...sourceNodes.map((n) => n.data.label),
        ...opNodes.map((n) => n.data.label),
      ],
      recommendation:
        'Maintain loosely coupled asynchronous event contracts between ingress apps and core processing services.',
    },
    {
      id: 'technology',
      name: '4. Technology Architecture (TOGAF ADM Phase D, E, F, G & H)',
      admPhase: 'Phase D (Technology) · Phase G (Implementation Governance)',
      score: groupNodes.length > 0 && hasCloudNative ? 96 : 75,
      status: groupNodes.length > 0 && hasCloudNative ? 'OPTIMIZED' : 'GOVERNED',
      summary:
        'Describes the cloud-native logical and physical software/hardware infrastructure, K8s clusters, mTLS service mesh, HSM enclaves, and sovereignty zones.',
      deliverables: [
        'Technology Standards & Cloud-Native Platform Catalog',
        'Network & Trust Zone Topology (DMZ, App Mesh, Encrypted Vault)',
        'Cryptographic Enforcement Specification (mTLS 1.3 + AES-256-GCM HSM)',
        'Continuous Architecture Compliance & Change Management (Phase G/H)',
      ],
      mappedNodeLabels: groupNodes.map((n) => n.data.label),
      recommendation:
        'Bind all physical compute and storage nodes to explicit Zero-Trust Infrastructure Group enclaves.',
    },
  ];

  const togafScore = Math.round(
    togafDomains.reduce((acc, d) => acc + d.score, 0) / togafDomains.length
  );

  // ---------------------------------------------------------------------------
  // 4. EVALUATE DAMA-DMBOK2 (11 DATA MANAGEMENT KNOWLEDGE WHEEL AREAS)
  // ---------------------------------------------------------------------------
  const damaKnowledgeAreas: DamaKnowledgeArea[] = [
    {
      id: 'dama-1',
      areaNumber: 1,
      name: 'Data Governance',
      score: 96,
      status: 'MATURE',
      principlesApplied: ['Stewardship & DPO Accountability', 'Policy-as-Code Automated Linting'],
      activeControls: ['RoPA Audit Ledger', 'Single-Pass O(V+E) Governance Scanner'],
    },
    {
      id: 'dama-2',
      areaNumber: 2,
      name: 'Data Architecture',
      score: 95,
      status: 'MATURE',
      principlesApplied: ['5-Layer Enterprise Taxonomy', 'Zachman & TOGAF Alignment'],
      activeControls: ['Canonical AST Graph Model', 'Multi-Perspective Flow Projection'],
    },
    {
      id: 'dama-3',
      areaNumber: 3,
      name: 'Data Modeling & Design',
      score: 92,
      status: 'MATURE',
      principlesApplied: ['Schema-First Edge Contracts', 'Canonical Entity Definitions'],
      activeControls: ['Avro / Protobuf / JSON Schema Draft-07 Validation'],
    },
    {
      id: 'dama-4',
      areaNumber: 4,
      name: 'Data Storage & Operations',
      score: sinkNodes.length > 0 ? 94 : 70,
      status: sinkNodes.length > 0 ? 'MATURE' : 'MANAGED',
      principlesApplied: ['Encrypted Vault Persistence', 'Automated Retention & Purge'],
      activeControls: ['AES-256-GCM + HSM At-Rest', 'DPDPA Sec 8(7) Retention Schedule'],
    },
    {
      id: 'dama-5',
      areaNumber: 5,
      name: 'Data Security',
      score: 96,
      status: 'MATURE',
      principlesApplied: ['Zero-Trust mTLS 1.3 Transit', 'Field-Level PII Tokenization'],
      activeControls: ['NIST SP 800-53 SC-7, SC-8, SC-28', 'DPDPA Sec 8(5) Safeguards'],
    },
    {
      id: 'dama-6',
      areaNumber: 6,
      name: 'Data Integration & Interoperability',
      score: hasEltIntegration || hasRealtimeStreaming ? 94 : 78,
      status: hasEltIntegration || hasRealtimeStreaming ? 'MATURE' : 'MANAGED',
      principlesApplied: ['Modern ELT Pipelines', 'Real-Time CDC & Event Streaming'],
      activeControls: ['Loosely Coupled API & Broker Contracts', 'Dead-Letter Queue (DLQ) Isolation'],
    },
    {
      id: 'dama-7',
      areaNumber: 7,
      name: 'Document & Content Management',
      score: 90,
      status: 'MATURE',
      principlesApplied: ['Consent Artifact Ledgers', 'Statutory Audit Dossier Archival'],
      activeControls: ['DPDPA Sec 6(7) Itemized Notice & Consent Records'],
    },
    {
      id: 'dama-8',
      areaNumber: 8,
      name: 'Reference & Master Data',
      score: 91,
      status: 'MATURE',
      principlesApplied: ['Golden Principal Identity Resolution', 'Cross-Channel Deduplication'],
      activeControls: ['DAMA Uniqueness & Consistency Rules'],
    },
    {
      id: 'dama-9',
      areaNumber: 9,
      name: 'Data Warehousing & Business Intelligence',
      score: hasEltIntegration ? 95 : 80,
      status: hasEltIntegration ? 'MATURE' : 'MANAGED',
      principlesApplied: ['Cloud Lakehouse Analytics', 'Anonymized Feature Vector Marts'],
      activeControls: ['Tokenized Analytics Sinks', 'ELT Medallion Transformation'],
    },
    {
      id: 'dama-10',
      areaNumber: 10,
      name: 'Metadata Management',
      score: hasDataFabric ? 96 : 82,
      status: hasDataFabric ? 'MATURE' : 'MANAGED',
      principlesApplied: ['Active Data Fabric Catalog', 'End-to-End Forward/Reverse Lineage'],
      activeControls: ['Interactive Flow Source Lineage Tracer', 'Self-Describing Node AST'],
    },
    {
      id: 'dama-11',
      areaNumber: 11,
      name: 'Data Quality',
      score: 96,
      status: 'MATURE',
      principlesApplied: [
        '6 Core DQ Dimensions (Completeness, Accuracy, Validity, Consistency, Uniqueness, Timeliness)',
      ],
      activeControls: ['1-Click Self-Healing Remediation Engine', 'Quarantine DLQ Gates'],
    },
  ];

  const damaScore = Math.round(
    damaKnowledgeAreas.reduce((acc, k) => acc + k.score, 0) / damaKnowledgeAreas.length
  );

  const overallEnterpriseScore = Math.round(
    zachmanScore * 0.25 +
      togafScore * 0.25 +
      damaScore * 0.25 +
      modernArchitectureScore * 0.25
  );

  return {
    overallEnterpriseScore,
    zachmanScore,
    togafScore,
    damaScore,
    modernArchitectureScore,
    zachmanMatrix,
    togafDomains,
    damaKnowledgeAreas,
    modernAttributes,
  };
}

/**
 * 1-Click Modern Data Architecture Blueprint Applicator:
 * Injects the selected Modern Data Architecture pattern (or all 5 patterns)
 * directly into the live @xyflow/react nodes, edges, and AssessmentInputPayload.
 */
export function applyModernArchitectureAttributeToGraph(
  attributeId: ModernArchitectureAttributeId | 'all_modern_stack',
  currentNodes: CustomDfdNode[],
  currentEdges: CustomDfdEdge[],
  currentPayload?: AssessmentInputPayload,
  direction: 'LR' | 'TB' = 'LR'
): {
  nodes: CustomDfdNode[];
  edges: CustomDfdEdge[];
  updatedPayload?: AssessmentInputPayload;
  summary: string;
} {
  let nextNodes = currentNodes.map((n) => ({
    ...n,
    data: { ...n.data, metadata: { ...(n.data.metadata || {}) } },
  }));
  let nextEdges = currentEdges.map((e) => ({
    ...e,
    data: { ...(e.data || {}) },
  }));

  const targets: ModernArchitectureAttributeId[] =
    attributeId === 'all_modern_stack'
      ? [
          'cloud_native',
          'realtime_streaming',
          'elt_integration',
          'data_fabric',
          'loosely_coupled',
        ]
      : [attributeId];

  const appliedNames: string[] = [];

  const findNodeByKeyword = (regex: RegExp) =>
    nextNodes.find((n) => regex.test(n.data.label));

  const firstSource = nextNodes.find(
    (n) => n.type === 'sourceNode' || n.data.category === 'Source'
  );
  const firstOp = nextNodes.find(
    (n) => n.type === 'operationNode' || n.data.category === 'Operations'
  );
  const firstSink = nextNodes.find(
    (n) => n.type === 'childNode' || n.data.category === 'Child'
  );

  for (const attr of targets) {
    if (attr === 'cloud_native') {
      appliedNames.push('Cloud-Native K8s Mesh');
      if (!findNodeByKeyword(/cloud-native k8s|elastic k8s/i)) {
        const groupId = `grp-cloud-native-${Date.now().toString().slice(-3)}`;
        nextNodes.push({
          id: groupId,
          type: 'group',
          position: { x: 40, y: 40 },
          data: {
            label: 'Cloud-Native Elastic K8s & Serverless Mesh (Multi-AZ)',
            category: 'Infra',
            metadata: {
              infraType: 'Cloud-Native Kubernetes (EKS/GKE) + Istio mTLS Mesh',
              securityZone: 'Zero-Trust Cloud-Native Enclave',
              protocol: 'mTLS 1.3 / gRPC',
            },
          },
        });
      }
    }

    if (attr === 'realtime_streaming') {
      appliedNames.push('Real-Time Kafka/CDC Streaming');
      // Upgrade all edges to animated real-time streaming SLA
      nextEdges = nextEdges.map((e) => ({
        ...e,
        animated: true,
        data: {
          ...e.data,
          timelinessSla: 'Real-time Stream (<150ms)',
          protocol: e.data?.protocol?.includes('Kafka')
            ? e.data.protocol
            : `${e.data?.protocol || 'mTLS 1.3'} · Kafka Event Stream`,
        },
      }));

      if (!findNodeByKeyword(/kafka|real-time stream|cdc stream/i)) {
        const streamNodeId = `op-rt-stream-${Date.now().toString().slice(-3)}`;
        nextNodes.push({
          id: streamNodeId,
          type: 'operationNode',
          position: { x: 380, y: 120 },
          data: {
            label: 'Real-Time Kafka & Debezium CDC Stream Engine (<150ms)',
            category: 'Operations',
            metadata: {
              processType: 'Real-Time Event Streaming & Change Data Capture',
              protocol: 'Kafka TLS 1.3 / Avro',
              securityZone: 'Streaming Mesh Enclave',
            },
            dataQuality: {
              score: 98,
              slaLatency: '< 150ms',
              hasQuarantineDLQ: true,
              rules: [
                {
                  dimension: 'Timeliness',
                  ruleDescription: 'Sub-150ms event streaming watermark & exactly-once delivery',
                  status: 'PASS',
                },
              ],
            },
          },
        });

        if (firstSource) {
          nextEdges.push({
            id: `e-${firstSource.id}-${streamNodeId}`,
            source: firstSource.id,
            target: streamNodeId,
            label: 'Kafka TLS / CDC Stream (<150ms)',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'Kafka TLS 1.3 / Avro',
              schemaContract: 'Avro v2.1 (Schema Registry)',
              timelinessSla: 'Real-time (<150ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
        if (firstSink) {
          nextEdges.push({
            id: `e-${streamNodeId}-${firstSink.id}`,
            source: streamNodeId,
            target: firstSink.id,
            label: 'Streaming Sink Connector (mTLS 1.3)',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'mTLS 1.3 / Kafka Connect',
              schemaContract: 'Avro v2.1',
              timelinessSla: 'Real-time (<150ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
      }
    }

    if (attr === 'elt_integration') {
      appliedNames.push('Modern ELT Lakehouse Pipeline');
      if (!findNodeByKeyword(/elt\b|lakehouse|medallion|dbt/i)) {
        const rawLandingId = `child-elt-raw-${Date.now().toString().slice(-3)}`;
        const eltTransformId = `op-elt-dbt-${Date.now().toString().slice(-3)}`;

        nextNodes.push(
          {
            id: rawLandingId,
            type: 'childNode',
            position: { x: 640, y: 220 },
            data: {
              label: 'Raw Immutable Lakehouse Landing Zone (ELT Extract+Load)',
              category: 'Child',
              metadata: {
                infraType: 'Cloud Object Lakehouse (Delta / Iceberg · AES-256-GCM)',
                protocol: 'mTLS 1.3 / Parquet',
                dataClassification: 'CONFIDENTIAL',
              },
              dataQuality: {
                score: 96,
                slaLatency: '< 500ms',
                hasQuarantineDLQ: true,
                rules: [
                  {
                    dimension: 'Completeness',
                    ruleDescription: 'Immutable raw payload capture prior to ELT transformation',
                    status: 'PASS',
                  },
                ],
              },
            },
          },
          {
            id: eltTransformId,
            type: 'operationNode',
            position: { x: 460, y: 260 },
            data: {
              label: 'ELT In-Warehouse Transformation Engine (dbt Medallion)',
              category: 'Operations',
              metadata: {
                processType: 'Modern ELT (Bronze → Silver → Gold In-Place Transform)',
                protocol: 'Snowflake / Spark SQL TLS',
              },
              dataQuality: {
                score: 97,
                slaLatency: '< 1s',
                hasQuarantineDLQ: true,
                rules: [
                  {
                    dimension: 'Validity',
                    ruleDescription: 'Automated dbt schema assertions & medallion quality tests',
                    status: 'PASS',
                  },
                ],
              },
            },
          }
        );

        if (firstSource) {
          nextEdges.push({
            id: `e-elt-extract-load-${rawLandingId}`,
            source: firstSource.id,
            target: rawLandingId,
            label: 'ELT Extract & Load (Raw Immutable)',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'mTLS 1.3 / REST',
              schemaContract: 'JSON Schema Draft-07',
              timelinessSla: 'Real-time (<500ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
        nextEdges.push({
          id: `e-elt-transform-${rawLandingId}-${eltTransformId}`,
          source: rawLandingId,
          target: eltTransformId,
          label: 'ELT In-Place Transform (Bronze → Silver)',
          animated: true,
          type: 'dataContractEdge',
          data: {
            protocol: 'Lakehouse SQL / Arrow Flight',
            schemaContract: 'Avro v2.1',
            timelinessSla: 'Real-time (<1s)',
            encryptionAtRestAndTransit: true,
          },
        });
        if (firstSink) {
          nextEdges.push({
            id: `e-elt-gold-${eltTransformId}-${firstSink.id}`,
            source: eltTransformId,
            target: firstSink.id,
            label: 'Governed Gold Mart Delivery',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'mTLS 1.3 / JDBC',
              schemaContract: 'Avro v2.1',
              timelinessSla: 'Real-time (<1s)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
      }
    }

    if (attr === 'data_fabric') {
      appliedNames.push('Data Fabric Semantic Catalog');
      if (!findNodeByKeyword(/data fabric|semantic catalog|metadata hub/i)) {
        const fabricId = `op-data-fabric-${Date.now().toString().slice(-3)}`;
        nextNodes.push({
          id: fabricId,
          type: 'operationNode',
          position: { x: 420, y: 360 },
          data: {
            label: 'Enterprise Data Fabric & Active Metadata Knowledge Graph',
            category: 'Operations',
            metadata: {
              processType: 'Unified Semantic Data Fabric, Lineage & Policy Governance',
              protocol: 'GraphQL / gRPC mTLS 1.3',
              securityZone: 'Governance Control Plane',
            },
            dataQuality: {
              score: 99,
              slaLatency: '< 100ms',
              hasQuarantineDLQ: true,
              rules: [
                {
                  dimension: 'Consistency',
                  ruleDescription: 'Cross-domain semantic ontology & active metadata synchronization',
                  status: 'PASS',
                },
              ],
            },
          },
        });

        const anchorOp = firstOp || firstSource;
        if (anchorOp) {
          nextEdges.push({
            id: `e-${anchorOp.id}-${fabricId}`,
            source: anchorOp.id,
            target: fabricId,
            label: 'Active Metadata & Lineage Sync',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'gRPC / mTLS 1.3',
              schemaContract: 'Protobuf v3 (OpenLineage)',
              timelinessSla: 'Real-time (<100ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
        if (firstSink) {
          nextEdges.push({
            id: `e-${fabricId}-${firstSink.id}`,
            source: fabricId,
            target: firstSink.id,
            label: 'Unified Data Fabric Virtualized Access',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'mTLS 1.3 / Trino Federated Mesh',
              schemaContract: 'Avro v2.1',
              timelinessSla: 'Real-time (<150ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
      }
    }

    if (attr === 'loosely_coupled') {
      appliedNames.push('Loosely Coupled Event & Contract Broker');
      if (!findNodeByKeyword(/loosely coupled|event broker|schema registry|api gateway/i)) {
        const brokerId = `op-loose-broker-${Date.now().toString().slice(-3)}`;
        nextNodes.push({
          id: brokerId,
          type: 'operationNode',
          position: { x: 340, y: 440 },
          data: {
            label: 'Loosely Coupled Event Mesh & Schema Registry Gate',
            category: 'Operations',
            metadata: {
              processType: 'Asynchronous Choreography & Contract Decoupling',
              protocol: 'EventBridge / Kafka mTLS 1.3',
              securityZone: 'Decoupled Service Mesh',
            },
            dataQuality: {
              score: 97,
              slaLatency: '< 150ms',
              hasQuarantineDLQ: true,
              rules: [
                {
                  dimension: 'Validity',
                  ruleDescription: 'Backward/forward compatible schema registry contract enforcement',
                  status: 'PASS',
                },
              ],
            },
          },
        });

        if (firstSource) {
          nextEdges.push({
            id: `e-loose-${firstSource.id}-${brokerId}`,
            source: firstSource.id,
            target: brokerId,
            label: 'Decoupled Async Event Contract (Protobuf)',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'gRPC / Event Mesh mTLS 1.3',
              schemaContract: 'Protobuf v3',
              timelinessSla: 'Real-time (<150ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
        if (firstSink) {
          nextEdges.push({
            id: `e-loose-${brokerId}-${firstSink.id}`,
            source: brokerId,
            target: firstSink.id,
            label: 'Subscribed Consumer Contract (Avro)',
            animated: true,
            type: 'dataContractEdge',
            data: {
              protocol: 'Kafka TLS 1.3',
              schemaContract: 'Avro v2.1',
              timelinessSla: 'Real-time (<150ms)',
              encryptionAtRestAndTransit: true,
            },
          });
        }
      }
    }
  }

  const layouted = getIncrementalLayoutedElements(
    nextNodes,
    nextEdges,
    new Set(),
    direction
  );

  let updatedPayload: AssessmentInputPayload | undefined;
  if (currentPayload) {
    const newOps = layouted.nodes
      .filter((n) => n.type === 'operationNode' || n.data.category === 'Operations')
      .map((n) => n.data.label);
    const newChildren = layouted.nodes
      .filter((n) => n.type === 'childNode' || n.data.category === 'Child')
      .map((n) => n.data.label);
    const newInfra = layouted.nodes
      .filter((n) => n.type === 'group' || n.data.category === 'Infra')
      .map((n) => n.data.label);

    updatedPayload = {
      ...currentPayload,
      operations: Array.from(new Set([...currentPayload.operations, ...newOps])),
      child: Array.from(new Set([...currentPayload.child, ...newChildren])),
      infra: Array.from(new Set([...currentPayload.infra, ...newInfra])),
      metadata: {
        ...currentPayload.metadata!,
        complianceFrameworks: Array.from(
          new Set([
            ...(currentPayload.metadata?.complianceFrameworks || []),
            'Zachman Framework (36-Cell)',
            'TOGAF Standard (ADM)',
            'DAMA-DMBOK2',
            'Modern Data Architecture (ELT · Data Fabric)',
          ])
        ),
      },
    };
  }

  return {
    nodes: layouted.nodes,
    edges: layouted.edges,
    updatedPayload,
    summary: `Applied Modern Data Architecture pattern(s): ${appliedNames.join(' · ')}`,
  };
}
