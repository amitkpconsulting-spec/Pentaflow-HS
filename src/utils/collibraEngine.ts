/**
 * Collibra (https://github.com/collibra) Data Intelligence Cloud Integration & Bi-Directional Ingestion Engine
 *
 * Implements the Collibra Operating Model Hierarchy:
 *   Community -> Domain -> Asset -> Attribute / Relation / Responsibility / Data Quality Rule
 *
 * Supports:
 * 1. Collibra Import API v2 JSON (`POST /rest/2.0/import/json-job`)
 * 2. Collibra REST Core API v2 (`/rest/2.0/communities`, `/rest/2.0/domains`, `/rest/2.0/assets`, `/rest/2.0/relations`)
 * 3. Collibra Technical Lineage & Collibra Protect / AI Governance specifications
 *
 * Bi-directionally maps Collibra Data Intelligence catalogs into PentaFlow's
 * 10-Dimension Ingestion Channel, Canonical Self-Describing AST (`PentaNodeData` / `PentaEdgeData`),
 * and 5-Layer @xyflow/react Enterprise Architecture Taxonomy.
 */

import {
  AssessmentInputPayload,
  CustomDfdEdge,
  CustomDfdNode,
  IngestionChannelData,
  PentaEdgeData,
  PentaNodeData,
  ThirdPartyProcessorEntry,
  TrustedAppDataSource,
} from '../types/dfd';
import {
  deriveIngestionChannelFromPayload,
  syncIngestionChannelToPayload,
} from './ingestionChannelEngine';

export const COLLIBRA_GITHUB_URL = 'https://github.com/collibra';
export const COLLIBRA_API_VERSION = 'REST Core API v2 & Import API v2 (2026.05)';

/**
 * Standard Collibra Domain Types in the Collibra Operating Model
 */
export type CollibraDomainTypeName =
  | 'Physical Data Dictionary'
  | 'Technical Lineage'
  | 'AI Governance Registry'
  | 'Privacy & RoPA Processing Register'
  | 'Business Glossary'
  | 'Data Quality Scorecard'
  | 'Technology Asset Inventory'
  | string;

/**
 * Standard Collibra Asset Types across Data Intelligence, Lineage, Protect & AI Governance
 */
export type CollibraAssetTypeName =
  | 'Kafka Topic'
  | 'Data Set'
  | 'Table'
  | 'Database'
  | 'S3 Bucket'
  | 'File Group'
  | 'ETL Mapping'
  | 'Transformation'
  | 'Collibra Protect Masking Rule'
  | 'AI Model'
  | 'AI Use Case'
  | 'System'
  | 'Third-Party Processor'
  | 'Security Enclave'
  | 'Processing Activity (RoPA)'
  | string;

export interface CollibraCommunity {
  id: string;
  name: string;
  description?: string;
}

export interface CollibraDomain {
  id: string;
  name: string;
  typeName: CollibraDomainTypeName;
  communityName: string;
  description?: string;
}

export interface CollibraAttribute {
  typeName:
    | 'Privacy Classification'
    | 'DAMA Data Quality Score'
    | 'Lawful Basis (DPDPA / GDPR)'
    | 'Statutory Mandate'
    | 'Encryption Standard'
    | 'Retention Schedule'
    | 'Sovereign Region'
    | 'Transit Protocol'
    | 'NIST SP 800-53 Controls'
    | 'Data Steward'
    | string;
  value: string | number | boolean | string[];
}

export interface CollibraAsset {
  id: string;
  name: string;
  displayName: string;
  fullName: string; // e.g. 'APAC_FINTECH > Physical_Data_Dictionary > fip_account_aggregator_stream'
  typeName: CollibraAssetTypeName;
  domainName: string;
  communityName: string;
  status: 'Approved' | 'Accepted' | 'Candidate' | 'Under Review';
  description?: string;
  tags?: string[];
  attributes?: Record<string, string | number | boolean | string[]>;
  responsibilities?: {
    dataSteward?: string;
    dataOwner?: string;
    dpoReviewer?: string;
  };
}

export interface CollibraRelation {
  id: string;
  /** Standard Collibra relation type e.g. '00000000-0000-0000-0000-000000007069' (Data Flow / Lineage) */
  relationTypeId: string;
  relationTypeRole:
    | 'sources / is sourced by'
    | 'transforms / is transformed by'
    | 'targets / is targeted by'
    | 'governs / is governed by'
    | string;
  sourceAssetId: string;
  sourceAssetName?: string;
  targetAssetId: string;
  targetAssetName?: string;
  protocol?: string;
}

/**
 * Official Collibra Import API v2 JSON Synchronizer Structure (`POST /rest/2.0/import/json-job`)
 */
export interface CollibraImportJsonPayload {
  resourceType: 'CollibraImportSynchronizationBundle';
  version: '2.0';
  communities: CollibraCommunity[];
  domains: CollibraDomain[];
  assets: CollibraAsset[];
  relations: CollibraRelation[];
}

export interface CollibraTechnicalLineageGraph {
  lineageVersion: 'v1';
  communityName: string;
  nodes: {
    id: string;
    name: string;
    assetType: CollibraAssetTypeName;
    pentaLayer: 'source' | 'operation' | 'sink' | 'infra' | 'perimeter';
    domain: string;
    dqScore: number;
    privacyClassification: string;
  }[];
  edges: {
    id: string;
    sourceId: string;
    targetId: string;
    transformationRule: string;
    protocol: string;
    encryptedInTransit: boolean;
  }[];
}

export interface CollibraIngestionReport {
  totalCommunities: number;
  totalDomains: number;
  totalAssets: number;
  sourceAssetsCount: number;
  operationAssetsCount: number;
  sinkAssetsCount: number;
  enclaveAssetsCount: number;
  lineageRelationsCount: number;
  tagsAndClassifications: string[];
  domainsExtracted: string[];
  averageDqScore: number;
  summary: string;
  resolvedAssets: {
    id: string;
    displayName: string;
    fullName: string;
    typeName: CollibraAssetTypeName;
    domainName: string;
    communityName: string;
    status: string;
    pentaLayer: 'source' | 'operation' | 'sink' | 'infra' | 'perimeter';
    tags: string[];
    dqScore: number;
    steward: string;
  }[];
}

export interface CollibraCatalogPreset {
  id: string;
  name: string;
  badge: string;
  communityName: string;
  description: string;
  payload: CollibraImportJsonPayload;
}

/**
 * Determine which PentaFlow 5-Layer stratum a Collibra Asset belongs to based on its
 * `typeName`, `domainName`, and lineage role.
 */
export function resolveCollibraAssetLayer(
  asset: CollibraAsset,
  sourceIdsInRelations: Set<string>,
  targetIdsInRelations: Set<string>
): 'source' | 'operation' | 'sink' | 'infra' | 'perimeter' {
  const typeLower = (asset.typeName || '').toLowerCase();
  const nameLower = `${asset.displayName} ${asset.fullName} ${asset.domainName}`.toLowerCase();

  if (
    typeLower.includes('enclave') ||
    typeLower.includes('system') ||
    typeLower.includes('cluster') ||
    nameLower.includes('enclave') ||
    nameLower.includes('perimeter') ||
    nameLower.includes('dmz')
  ) {
    return /dmz|edge|perimeter|ingress/i.test(nameLower) ? 'perimeter' : 'infra';
  }

  if (
    typeLower.includes('etl') ||
    typeLower.includes('transformation') ||
    typeLower.includes('protect') ||
    typeLower.includes('masking') ||
    typeLower.includes('ai model') ||
    typeLower.includes('ai use case') ||
    typeLower.includes('processing activity')
  ) {
    return 'operation';
  }

  // For Data Assets (`Kafka Topic`, `Table`, `Database`, `S3 Bucket`, `Third-Party Processor`):
  if (typeLower.includes('processor') || typeLower.includes('s3 bucket') || typeLower.includes('warehouse')) {
    return 'sink';
  }
  if (typeLower.includes('kafka') || nameLower.includes('ingress') || nameLower.includes('onboarding') || nameLower.includes('stream')) {
    return 'source';
  }

  const isSource = sourceIdsInRelations.has(asset.id);
  const isTarget = targetIdsInRelations.has(asset.id);
  if (isSource && !isTarget) return 'source';
  if (isTarget && !isSource) return 'sink';

  return 'source';
}

/**
 * Curated 1-Click Collibra Data Intelligence Cloud Catalogs (`https://github.com/collibra`)
 */
export const COLLIBRA_PRESET_CATALOGS: CollibraCatalogPreset[] = [
  {
    id: 'collibra-bfsi-ai-ropa',
    name: 'Collibra BFSI Sovereign Banking, AI Governance & DPDPA RoPA',
    badge: 'Collibra Protect · AI Governance · Technical Lineage',
    communityName: 'APAC Sovereign Financial Services Community',
    description:
      'Complete Collibra Operating Model mapping Physical Data Dictionary ingress tables, Collibra Protect PII Masking policies, Collibra AI Governance LLM Risk Models (ISO 42001), and DPDPA Sec 6/8/16 RoPA processing activities.',
    payload: {
      resourceType: 'CollibraImportSynchronizationBundle',
      version: '2.0',
      communities: [
        {
          id: 'col-comm-bfsi-01',
          name: 'APAC Sovereign Financial Services Community',
          description: 'Enterprise Data Intelligence & Regulatory Governance Community for BFSI.',
        },
      ],
      domains: [
        {
          id: 'col-dom-pdd-01',
          name: 'Physical Data Dictionary (Core Banking)',
          typeName: 'Physical Data Dictionary',
          communityName: 'APAC Sovereign Financial Services Community',
        },
        {
          id: 'col-dom-lin-02',
          name: 'Collibra Technical Lineage & Protect Rules',
          typeName: 'Technical Lineage',
          communityName: 'APAC Sovereign Financial Services Community',
        },
        {
          id: 'col-dom-ai-03',
          name: 'Collibra AI Governance Registry (ISO 42001)',
          typeName: 'AI Governance Registry',
          communityName: 'APAC Sovereign Financial Services Community',
        },
        {
          id: 'col-dom-ropa-04',
          name: 'DPDPA 2023 & GDPR Privacy RoPA Register',
          typeName: 'Privacy & RoPA Processing Register',
          communityName: 'APAC Sovereign Financial Services Community',
        },
      ],
      assets: [
        {
          id: 'col-ast-src-01',
          name: 'fip_account_aggregator_stream',
          displayName: 'Account Aggregator FIP Consent Stream',
          fullName:
            'APAC Sovereign Financial Services > Physical Data Dictionary > fip_account_aggregator_stream',
          typeName: 'Kafka Topic',
          domainName: 'Physical Data Dictionary (Core Banking)',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description:
            'Real-time Account Aggregator financial statement stream governed by Collibra Data Quality & DPDPA Sec 6 Consent.',
          tags: ['RESTRICTED_PII', 'DPDPA_SEC_6_CONSENT', 'FINANCIAL_VECTORS', 'COLLIBRA_CERTIFIED'],
          attributes: {
            'Privacy Classification': 'RESTRICTED_PII',
            'DAMA Data Quality Score': 98,
            'Lawful Basis (DPDPA / GDPR)': 'Consent (Sec 6)',
            'Transit Protocol': 'Kafka TLS / Avro',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
            'NIST SP 800-53 Controls': ['AC-3', 'IA-2', 'SC-8', 'SI-10', 'PT-2'],
          },
          responsibilities: {
            dataSteward: 'Ananya Sharma (Lead BFSI Steward)',
            dataOwner: 'VP Digital Lending',
            dpoReviewer: 'Chief Privacy Officer (India)',
          },
        },
        {
          id: 'col-ast-src-02',
          name: 'customer_ekyc_onboarding_portal_table',
          displayName: 'Customer eKYC Onboarding Portal Table',
          fullName:
            'APAC Sovereign Financial Services > Physical Data Dictionary > customer_ekyc_onboarding_portal_table',
          typeName: 'Table',
          domainName: 'Physical Data Dictionary (Core Banking)',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description: 'Customer Aadhaar/PAN biometric & identity capture ingress table.',
          tags: ['RESTRICTED_PII', 'AADHAAR_PAN_KYC', 'DPDPA_SEC_5_NOTICE'],
          attributes: {
            'Privacy Classification': 'RESTRICTED_PII',
            'DAMA Data Quality Score': 96,
            'Lawful Basis (DPDPA / GDPR)': 'Consent (Sec 6)',
            'Transit Protocol': 'mTLS 1.3 / REST',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
            'NIST SP 800-53 Controls': ['IA-2', 'SC-8', 'PT-2'],
          },
          responsibilities: {
            dataSteward: 'Rohan Verma (KYC Data Steward)',
          },
        },
        {
          id: 'col-ast-op-101',
          name: 'collibra_protect_pii_tokenization_policy',
          displayName: 'Collibra Protect Dynamic PII Masking & Tokenization',
          fullName:
            'APAC Sovereign Financial Services > Collibra Technical Lineage > collibra_protect_pii_tokenization_policy',
          typeName: 'Collibra Protect Masking Rule',
          domainName: 'Collibra Technical Lineage & Protect Rules',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description:
            'Automated Collibra Protect policy enforcing column-level AES-256-GCM + HSM tokenization and Consent Artifact validation.',
          tags: ['COLLIBRA_PROTECT', 'DPDPA_SEC_8_5_SAFEGUARD', 'DAMA_VALIDITY_GATE'],
          attributes: {
            'DAMA Data Quality Score': 99,
            'Encryption Standard': 'AES-256-GCM + HSM',
            'NIST SP 800-53 Controls': ['SC-28', 'SI-10', 'SI-19', 'PT-2'],
          },
          responsibilities: {
            dataSteward: 'Priya Nair (Privacy Engineering Steward)',
          },
        },
        {
          id: 'col-ast-op-102',
          name: 'credit_underwriting_llm_model_v3',
          displayName: 'Credit Underwriting LLM Model v3 (Collibra AI Governance)',
          fullName:
            'APAC Sovereign Financial Services > Collibra AI Governance Registry > credit_underwriting_llm_model_v3',
          typeName: 'AI Model',
          domainName: 'Collibra AI Governance Registry (ISO 42001)',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description:
            'Registered Collibra AI Governance model card with bias monitoring, drift telemetry, ISO/IEC 42001 compliance, and DPDPA Sec 10 SDF auditability.',
          tags: ['COLLIBRA_AI_GOVERNANCE', 'ISO_42001_AIMS', 'DPDPA_SEC_10_SDF'],
          attributes: {
            'DAMA Data Quality Score': 95,
            'Transit Protocol': 'gRPC / Protobuf',
            'NIST SP 800-53 Controls': ['RA-3', 'SI-10', 'PM-9', 'AU-6'],
          },
          responsibilities: {
            dataSteward: 'Dr. Vikram Mehta (AI Governance Lead)',
          },
        },
        {
          id: 'col-ast-sink-201',
          name: 'core_banking_governed_loan_ledger',
          displayName: 'Core Banking Governed Loan Ledger (PostgreSQL)',
          fullName:
            'APAC Sovereign Financial Services > Physical Data Dictionary > core_banking_governed_loan_ledger',
          typeName: 'Database',
          domainName: 'Physical Data Dictionary (Core Banking)',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description:
            'Golden transactional loan ledger certified by Collibra Data Quality (99% DAMA score) in Mumbai Sovereign Vault.',
          tags: ['COLLIBRA_GOLDEN_DATASET', 'RESTRICTED_PII', 'DPDPA_SEC_8_7_RETENTION'],
          attributes: {
            'DAMA Data Quality Score': 99,
            'Encryption Standard': 'AES-256-GCM + HSM',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
            'Retention Schedule': '7 Years Statutory / Sec 8(7) Auto-Erasure',
            'NIST SP 800-53 Controls': ['SC-28', 'AU-9', 'MP-6', 'CP-9'],
          },
        },
        {
          id: 'col-ast-sink-202',
          name: 'snowflake_governed_credit_feature_store',
          displayName: 'Snowflake Governed Credit Feature Store',
          fullName:
            'APAC Sovereign Financial Services > Physical Data Dictionary > snowflake_governed_credit_feature_store',
          typeName: 'Table',
          domainName: 'Physical Data Dictionary (Core Banking)',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description:
            'Enterprise analytical table protected by Collibra Protect row/column access policies.',
          tags: ['COLLIBRA_PROTECT_ENFORCED', 'TOKENIZED_VECTORS'],
          attributes: {
            'DAMA Data Quality Score': 97,
            'Encryption Standard': 'AES-256-GCM + HSM',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-ast-sink-203',
          name: 'us_east_credit_bureau_processor',
          displayName: 'External Credit Bureau TPRM Processor [TPRM · US]',
          fullName:
            'APAC Sovereign Financial Services > DPDPA 2023 & GDPR Privacy RoPA Register > us_east_credit_bureau_processor',
          typeName: 'Third-Party Processor',
          domainName: 'DPDPA 2023 & GDPR Privacy RoPA Register',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Accepted',
          description:
            'Third-Party Data Processor tracked in Collibra Privacy RoPA under signed DPDPA Sec 8(2) DPA & Sec 16 Cross-Border clearance.',
          tags: ['CROSS_BORDER_SEC_16', 'DPDPA_SEC_8_2_DPA', 'TPRM_VENDOR'],
          attributes: {
            'DAMA Data Quality Score': 94,
            'Sovereign Region': 'US',
            'NIST SP 800-53 Controls': ['SA-9', 'CA-3', 'SC-8'],
          },
        },
        {
          id: 'col-ast-inf-301',
          name: 'mumbai_sovereign_k8s_enclave',
          displayName: 'Mumbai Sovereign K8s & Collibra Edge Enclave',
          fullName:
            'APAC Sovereign Financial Services > Technology Asset Inventory > mumbai_sovereign_k8s_enclave',
          typeName: 'Security Enclave',
          domainName: 'Collibra Technical Lineage & Protect Rules',
          communityName: 'APAC Sovereign Financial Services Community',
          status: 'Approved',
          description: 'Collibra Edge zero-trust Kubernetes & HSM enclave in ap-south-1.',
          tags: ['COLLIBRA_EDGE', 'ZERO_TRUST_ENCLAVE'],
          attributes: {
            'DAMA Data Quality Score': 100,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
      ],
      relations: [
        {
          id: 'col-rel-01',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'sources / is sourced by',
          sourceAssetId: 'col-ast-src-01',
          targetAssetId: 'col-ast-op-101',
          protocol: 'Kafka TLS / Avro',
        },
        {
          id: 'col-rel-02',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'sources / is sourced by',
          sourceAssetId: 'col-ast-src-02',
          targetAssetId: 'col-ast-op-101',
          protocol: 'mTLS 1.3 / REST',
        },
        {
          id: 'col-rel-03',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'transforms / is transformed by',
          sourceAssetId: 'col-ast-op-101',
          targetAssetId: 'col-ast-op-102',
          protocol: 'gRPC / mTLS 1.3',
        },
        {
          id: 'col-rel-04',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-ast-op-101',
          targetAssetId: 'col-ast-sink-201',
          protocol: 'PostgreSQL TLS 1.3',
        },
        {
          id: 'col-rel-05',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-ast-op-102',
          targetAssetId: 'col-ast-sink-202',
          protocol: 'TLS 1.3 / Arrow Flight',
        },
        {
          id: 'col-rel-06',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-ast-op-102',
          targetAssetId: 'col-ast-sink-203',
          protocol: 'mTLS 1.3 / Sovereign Egress',
        },
      ],
    },
  },
  {
    id: 'collibra-clinical-fhir',
    name: 'Collibra Clinical FHIR, Pediatric Sec 9 & Life Sciences Lineage',
    badge: 'Collibra Privacy · HL7/FHIR R4 · Sec 9 Minor Data',
    communityName: 'National Clinical & Life Sciences Data Intelligence',
    description:
      'Collibra Healthcare catalog governing Pediatric ICU HL7/FHIR streams (Minors <18 under DPDPA Sec 9), Collibra Protect PHI De-Identification, and Clinical EHR Golden Repositories.',
    payload: {
      resourceType: 'CollibraImportSynchronizationBundle',
      version: '2.0',
      communities: [
        {
          id: 'col-comm-med-01',
          name: 'National Clinical & Life Sciences Data Intelligence',
          description: 'Governed healthcare and clinical research metadata community.',
        },
      ],
      domains: [
        {
          id: 'col-dom-med-01',
          name: 'HL7/FHIR R4 Clinical Data Dictionary',
          typeName: 'Physical Data Dictionary',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
        },
        {
          id: 'col-dom-med-02',
          name: 'Pediatric Sec 9 Privacy & Consent Domain',
          typeName: 'Privacy & RoPA Processing Register',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
        },
      ],
      assets: [
        {
          id: 'col-med-src-01',
          name: 'pediatric_icu_fhir_vitals_stream',
          displayName: 'Pediatric ICU HL7/FHIR Vitals Stream (Minors <18)',
          fullName: 'National Clinical > HL7/FHIR R4 Dictionary > pediatric_icu_fhir_vitals_stream',
          typeName: 'Kafka Topic',
          domainName: 'HL7/FHIR R4 Clinical Data Dictionary',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
          status: 'Approved',
          tags: ['PHI_RESTRICTED', 'DPDPA_SEC_9_CHILD_DATA', 'VERIFIABLE_PARENTAL_CONSENT'],
          attributes: {
            'Privacy Classification': 'RESTRICTED_PII',
            'DAMA Data Quality Score': 97,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-med-src-02',
          name: 'dicom_imaging_modality_gateway',
          displayName: 'DICOM Imaging Modality Telemetry Feed',
          fullName: 'National Clinical > HL7/FHIR R4 Dictionary > dicom_imaging_modality_gateway',
          typeName: 'Data Set',
          domainName: 'HL7/FHIR R4 Clinical Data Dictionary',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
          status: 'Approved',
          tags: ['PHI_RESTRICTED', 'DICOM_TELEMETRY'],
          attributes: {
            'Privacy Classification': 'RESTRICTED_PII',
            'DAMA Data Quality Score': 96,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-med-op-101',
          name: 'collibra_protect_phi_deidentifier_and_sec9_gate',
          displayName: 'Collibra Protect PHI De-Identifier & Sec 9 Parental Consent Gate',
          fullName:
            'National Clinical > Pediatric Sec 9 Privacy > collibra_protect_phi_deidentifier_and_sec9_gate',
          typeName: 'Collibra Protect Masking Rule',
          domainName: 'Pediatric Sec 9 Privacy & Consent Domain',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
          status: 'Approved',
          tags: ['HIPAA_SAFE_HARBOR', 'DPDPA_SEC_9_2_NO_TRACKING', 'COLLIBRA_PROTECT'],
          attributes: {
            'DAMA Data Quality Score': 99,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-med-sink-201',
          name: 'clinical_ehr_fhir_golden_repository',
          displayName: 'Clinical EHR FHIR R4 Golden Repository',
          fullName:
            'National Clinical > HL7/FHIR R4 Dictionary > clinical_ehr_fhir_golden_repository',
          typeName: 'Database',
          domainName: 'HL7/FHIR R4 Clinical Data Dictionary',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
          status: 'Approved',
          tags: ['PHI_RESTRICTED', 'COLLIBRA_CERTIFIED'],
          attributes: {
            'DAMA Data Quality Score': 99,
            'Encryption Standard': 'AES-256-GCM + HSM',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-med-sink-202',
          name: 'sovereign_pediatric_research_lake',
          displayName: 'Sovereign De-Identified Pediatric Research Lake (S3)',
          fullName:
            'National Clinical > HL7/FHIR R4 Dictionary > sovereign_pediatric_research_lake',
          typeName: 'S3 Bucket',
          domainName: 'HL7/FHIR R4 Clinical Data Dictionary',
          communityName: 'National Clinical & Life Sciences Data Intelligence',
          status: 'Approved',
          tags: ['DEIDENTIFIED_COHORT', 'DPDPA_SEC_8_5_VAULT'],
          attributes: {
            'DAMA Data Quality Score': 98,
            'Encryption Standard': 'AES-256-GCM + HSM',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
      ],
      relations: [
        {
          id: 'col-med-rel-01',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'sources / is sourced by',
          sourceAssetId: 'col-med-src-01',
          targetAssetId: 'col-med-op-101',
          protocol: 'HL7v2 / FHIR R4 TLS',
        },
        {
          id: 'col-med-rel-02',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'sources / is sourced by',
          sourceAssetId: 'col-med-src-02',
          targetAssetId: 'col-med-op-101',
          protocol: 'DICOM TLS 1.3',
        },
        {
          id: 'col-med-rel-03',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-med-op-101',
          targetAssetId: 'col-med-sink-201',
          protocol: 'mTLS 1.3 / FHIR Store',
        },
        {
          id: 'col-med-rel-04',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-med-op-101',
          targetAssetId: 'col-med-sink-202',
          protocol: 'S3 KMS TLS 1.3',
        },
      ],
    },
  },
  {
    id: 'collibra-global-retail',
    name: 'Collibra Global Omni-Channel Retail Data Mesh & EU/US RoPA',
    badge: 'Data Mesh · PCI-DSS Protect · Cross-Border RoPA',
    communityName: 'Global Omni-Channel Retail Data Mesh Community',
    description:
      'Collibra Data Mesh operating model tracking POS ISO-8583 checkout streams, SAP S/4HANA customer orders, Collibra Protect PCI PAN Tokenization, and EU Frankfurt / US cross-border loyalty sinks.',
    payload: {
      resourceType: 'CollibraImportSynchronizationBundle',
      version: '2.0',
      communities: [
        {
          id: 'col-comm-ret-01',
          name: 'Global Omni-Channel Retail Data Mesh Community',
          description: 'Global retail data products, PCI-DSS lineage, and GDPR/DPDPA RoPA.',
        },
      ],
      domains: [
        {
          id: 'col-dom-ret-01',
          name: 'Omni-Channel Checkout & ERP Data Products',
          typeName: 'Physical Data Dictionary',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
        },
        {
          id: 'col-dom-ret-02',
          name: 'Cross-Border EU/US RoPA & PCI-DSS Lineage',
          typeName: 'Privacy & RoPA Processing Register',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
        },
      ],
      assets: [
        {
          id: 'col-ret-src-01',
          name: 'pos_iso8583_checkout_stream',
          displayName: 'POS Payment Terminal ISO-8583 Stream',
          fullName: 'Global Retail > Omni-Channel Data Products > pos_iso8583_checkout_stream',
          typeName: 'Kafka Topic',
          domainName: 'Omni-Channel Checkout & ERP Data Products',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
          status: 'Approved',
          tags: ['PCI_DSS_CDE', 'RESTRICTED_PII', 'HIGH_VOLUME_ROPA'],
          attributes: {
            'DAMA Data Quality Score': 96,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-ret-src-02',
          name: 'sap_s4hana_orders_master',
          displayName: 'SAP S/4HANA Customer Orders Master Table',
          fullName: 'Global Retail > Omni-Channel Data Products > sap_s4hana_orders_master',
          typeName: 'Table',
          domainName: 'Omni-Channel Checkout & ERP Data Products',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
          status: 'Approved',
          tags: ['CONFIDENTIAL_PII', 'COLLIBRA_CERTIFIED'],
          attributes: {
            'DAMA Data Quality Score': 95,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-ret-op-101',
          name: 'collibra_protect_pci_pan_tokenizer_and_dbt_etl',
          displayName: 'Collibra Protect PCI PAN Tokenizer & dbt Customer 360 ETL',
          fullName:
            'Global Retail > Cross-Border RoPA & PCI Lineage > collibra_protect_pci_pan_tokenizer_and_dbt_etl',
          typeName: 'ETL Mapping',
          domainName: 'Cross-Border EU/US RoPA & PCI-DSS Lineage',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
          status: 'Approved',
          tags: ['PCI_DSS_TOKENIZER', 'COLLIBRA_TECHNICAL_LINEAGE'],
          attributes: {
            'DAMA Data Quality Score': 98,
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-ret-sink-201',
          name: 'customer_360_gold_order_warehouse',
          displayName: 'Enterprise Customer 360 Gold Order Warehouse',
          fullName:
            'Global Retail > Omni-Channel Data Products > customer_360_gold_order_warehouse',
          typeName: 'Database',
          domainName: 'Omni-Channel Checkout & ERP Data Products',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
          status: 'Approved',
          tags: ['COLLIBRA_GOLDEN_DATASET', 'DAMA_GOLD_VERIFIED'],
          attributes: {
            'DAMA Data Quality Score': 99,
            'Encryption Standard': 'AES-256-GCM + HSM',
            'Sovereign Region': 'India (ap-south-1 Mumbai)',
          },
        },
        {
          id: 'col-ret-sink-202',
          name: 'eu_frankfurt_loyalty_crm_processor',
          displayName: 'EU Frankfurt Loyalty CRM Processor [TPRM · EU]',
          fullName:
            'Global Retail > Cross-Border RoPA & PCI Lineage > eu_frankfurt_loyalty_crm_processor',
          typeName: 'Third-Party Processor',
          domainName: 'Cross-Border EU/US RoPA & PCI-DSS Lineage',
          communityName: 'Global Omni-Channel Retail Data Mesh Community',
          status: 'Accepted',
          tags: ['CROSS_BORDER_SEC_16', 'GDPR_ART_30_ROPA', 'DPDPA_SEC_8_2_DPA'],
          attributes: {
            'DAMA Data Quality Score': 94,
            'Sovereign Region': 'EU',
          },
        },
      ],
      relations: [
        {
          id: 'col-ret-rel-01',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'sources / is sourced by',
          sourceAssetId: 'col-ret-src-01',
          targetAssetId: 'col-ret-op-101',
          protocol: 'Kafka TLS / Avro',
        },
        {
          id: 'col-ret-rel-02',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'sources / is sourced by',
          sourceAssetId: 'col-ret-src-02',
          targetAssetId: 'col-ret-op-101',
          protocol: 'Debezium CDC / TLS 1.3',
        },
        {
          id: 'col-ret-rel-03',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-ret-op-101',
          targetAssetId: 'col-ret-sink-201',
          protocol: 'TLS 1.3 / JDBC',
        },
        {
          id: 'col-ret-rel-04',
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'targets / is targeted by',
          sourceAssetId: 'col-ret-op-101',
          targetAssetId: 'col-ret-sink-202',
          protocol: 'mTLS 1.3 / Sovereign Egress',
        },
      ],
    },
  },
];

/**
 * Normalize raw Collibra JSON input (Collibra Import API v2 JSON, Collibra REST v2 `/rest/2.0/assets`
 * paged response `{ results: [...] }`, or Collibra Technical Lineage JSON) into a unified structure.
 */
export function normalizeCollibraInput(rawInput: unknown): CollibraImportJsonPayload {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new Error('Invalid Collibra JSON payload: expected an object or array.');
  }

  const obj = rawInput as Record<string, any>;

  // Case 1: Standard CollibraImportJsonPayload (`{ assets: [...], domains: [...], relations: [...] }`)
  if (Array.isArray(obj.assets)) {
    return {
      resourceType: 'CollibraImportSynchronizationBundle',
      version: '2.0',
      communities: Array.isArray(obj.communities)
        ? obj.communities
        : [{ id: 'col-comm-default', name: 'Collibra Enterprise Community' }],
      domains: Array.isArray(obj.domains)
        ? obj.domains
        : [
            {
              id: 'col-dom-default',
              name: 'Physical Data Dictionary',
              typeName: 'Physical Data Dictionary',
              communityName: 'Collibra Enterprise Community',
            },
          ],
      assets: obj.assets.map((a: any, idx: number) => ({
        id: a.id || `col-asset-${idx + 1}`,
        name: a.name || a.displayName || `collibra_asset_${idx + 1}`,
        displayName: a.displayName || a.name || `Collibra Asset ${idx + 1}`,
        fullName: a.fullName || `${a.domain?.name || 'Domain'} > ${a.displayName || a.name}`,
        typeName: a.typeName || a.type?.name || 'Data Set',
        domainName: a.domainName || a.domain?.name || 'Physical Data Dictionary',
        communityName: a.communityName || a.Community?.name || 'Collibra Enterprise Community',
        status: a.status?.name || a.status || 'Approved',
        description: a.description || '',
        tags: Array.isArray(a.tags) ? a.tags : [],
        attributes: a.attributes || {},
        responsibilities: a.responsibilities || {},
      })),
      relations: Array.isArray(obj.relations) ? obj.relations : [],
    };
  }

  // Case 2: Collibra REST Core API v2 Paged Response (`{ total, offset, limit, results: [...] }`)
  if (Array.isArray(obj.results)) {
    const assets: CollibraAsset[] = obj.results.map((r: any, idx: number) => ({
      id: r.id || `col-rest-${idx + 1}`,
      name: r.name || r.displayName || `asset_${idx + 1}`,
      displayName: r.displayName || r.name || `Collibra Asset ${idx + 1}`,
      fullName: `${r.domain?.name || 'Collibra Domain'} > ${r.displayName || r.name || idx}`,
      typeName: r.type?.name || r.typeName || 'Table',
      domainName: r.domain?.name || 'Physical Data Dictionary',
      communityName: r.domain?.community?.name || 'Collibra Data Intelligence Cloud',
      status: r.status?.name || 'Approved',
      description: r.description || 'Ingested via Collibra REST Core API v2 (/rest/2.0/assets)',
      tags: Array.isArray(r.tags) ? r.tags.map((t: any) => (typeof t === 'string' ? t : t.name)) : ['COLLIBRA_GOVERNED'],
      attributes: r.attributes || {},
    }));

    return {
      resourceType: 'CollibraImportSynchronizationBundle',
      version: '2.0',
      communities: [{ id: 'col-comm-rest', name: 'Collibra Data Intelligence Cloud' }],
      domains: [
        {
          id: 'col-dom-rest',
          name: 'Physical Data Dictionary',
          typeName: 'Physical Data Dictionary',
          communityName: 'Collibra Data Intelligence Cloud',
        },
      ],
      assets,
      relations: [],
    };
  }

  // Case 3: Collibra Technical Lineage Graph (`{ nodes: [...], edges: [...] }`)
  if (Array.isArray(obj.nodes)) {
    const commName = obj.communityName || 'Collibra Technical Lineage Community';
    const assets: CollibraAsset[] = obj.nodes.map((n: any, idx: number) => ({
      id: n.id || `col-lin-node-${idx + 1}`,
      name: n.name || `lineage_node_${idx + 1}`,
      displayName: n.name || n.displayName || `Lineage Node ${idx + 1}`,
      fullName: `${commName} > ${n.domain || 'Technical Lineage'} > ${n.name || idx}`,
      typeName: n.assetType || n.typeName || 'Data Set',
      domainName: n.domain || 'Technical Lineage',
      communityName: commName,
      status: 'Approved',
      tags: n.privacyClassification ? [n.privacyClassification] : ['COLLIBRA_LINEAGE'],
      attributes: {
        'DAMA Data Quality Score': n.dqScore ?? 96,
      },
    }));

    const relations: CollibraRelation[] = Array.isArray(obj.edges)
      ? obj.edges.map((e: any, idx: number) => ({
          id: e.id || `col-lin-edge-${idx + 1}`,
          relationTypeId: '00000000-0000-0000-0000-000000007069',
          relationTypeRole: 'transforms / is transformed by',
          sourceAssetId: e.sourceId || e.source,
          targetAssetId: e.targetId || e.target,
          protocol: e.protocol || 'mTLS 1.3 / Collibra Lineage',
        }))
      : [];

    return {
      resourceType: 'CollibraImportSynchronizationBundle',
      version: '2.0',
      communities: [{ id: 'col-comm-lin', name: commName }],
      domains: [
        {
          id: 'col-dom-lin',
          name: 'Technical Lineage',
          typeName: 'Technical Lineage',
          communityName: commName,
        },
      ],
      assets,
      relations,
    };
  }

  throw new Error(
    'Unrecognized Collibra JSON structure. Provide a Collibra Import API v2 bundle, REST v2 /rest/2.0/assets response, or Technical Lineage JSON.'
  );
}

/**
 * Ingest a Collibra Data Intelligence Cloud payload into PentaFlow's
 * 10-Dimension Ingestion Channel, Canonical AST (`PentaNodeData[]` & `PentaEdgeData[]`),
 * and 5-Layer `AssessmentInputPayload`.
 */
export function ingestCollibraPayloadToPentaFlow(
  rawCollibraInput: unknown,
  currentPayload: AssessmentInputPayload,
  overrideSystemName?: string
): {
  payload: AssessmentInputPayload;
  report: CollibraIngestionReport;
} {
  const bundle = normalizeCollibraInput(rawCollibraInput);
  if (bundle.assets.length === 0) {
    throw new Error('Collibra payload contains 0 assets to ingest.');
  }

  const baseChannel = deriveIngestionChannelFromPayload(currentPayload);

  const sourceIdsInRelations = new Set<string>();
  const targetIdsInRelations = new Set<string>();
  bundle.relations.forEach((rel) => {
    sourceIdsInRelations.add(rel.sourceAssetId);
    targetIdsInRelations.add(rel.targetAssetId);
  });

  const sourceAssets: CollibraAsset[] = [];
  const operationAssets: CollibraAsset[] = [];
  const sinkAssets: CollibraAsset[] = [];
  const enclaveAssets: CollibraAsset[] = [];

  const allTags = new Set<string>();
  const allDomains = new Set<string>();
  const allCommunities = new Set<string>();
  const allJurisdictions = new Set<string>(['IN']);
  let totalDqScore = 0;

  const resolvedAssetsReport: CollibraIngestionReport['resolvedAssets'] = [];

  bundle.communities.forEach((c) => allCommunities.add(c.name));
  bundle.domains.forEach((d) => allDomains.add(d.name));

  bundle.assets.forEach((asset) => {
    if (asset.domainName) allDomains.add(asset.domainName);
    if (asset.communityName) allCommunities.add(asset.communityName);
    (asset.tags || []).forEach((t) => allTags.add(t));

    const layer = resolveCollibraAssetLayer(asset, sourceIdsInRelations, targetIdsInRelations);
    if (layer === 'source') sourceAssets.push(asset);
    else if (layer === 'operation') operationAssets.push(asset);
    else if (layer === 'sink') sinkAssets.push(asset);
    else enclaveAssets.push(asset);

    const dqScore = Number(asset.attributes?.['DAMA Data Quality Score'] ?? 96);
    totalDqScore += dqScore;

    const regionStr = String(
      asset.attributes?.['Sovereign Region'] || asset.displayName || asset.fullName
    );
    if (/\bus\b|us-east|us_east/i.test(regionStr)) allJurisdictions.add('US');
    if (/\beu\b|frankfurt|gdpr/i.test(regionStr)) allJurisdictions.add('EU');
    if (/\bsg\b|singapore/i.test(regionStr)) allJurisdictions.add('SG');

    resolvedAssetsReport.push({
      id: asset.id,
      displayName: asset.displayName,
      fullName: asset.fullName,
      typeName: asset.typeName,
      domainName: asset.domainName,
      communityName: asset.communityName,
      status: asset.status,
      pentaLayer: layer,
      tags: asset.tags || [],
      dqScore,
      steward: asset.responsibilities?.dataSteward || 'Collibra Data Steward',
    });
  });

  // Ensure every layer has at least 1 representative node
  if (sourceAssets.length === 0 && sinkAssets.length > 1) {
    sourceAssets.push(sinkAssets.shift()!);
  }
  if (operationAssets.length === 0) {
    operationAssets.push({
      id: 'col-synth-protect-01',
      name: 'collibra_protect_policy_gate',
      displayName: 'Collibra Protect Policy & DAMA DQ Validation Gate',
      fullName: 'Collibra Data Intelligence > Protect > collibra_protect_policy_gate',
      typeName: 'Collibra Protect Masking Rule',
      domainName: 'Collibra Technical Lineage & Protect Rules',
      communityName: Array.from(allCommunities)[0] || 'Collibra Enterprise Community',
      status: 'Approved',
      tags: ['COLLIBRA_PROTECT', 'DAMA_DQ_GATE'],
      attributes: { 'DAMA Data Quality Score': 98 },
    });
  }

  const allText = `${Array.from(allTags).join(' ')} ${bundle.assets
    .map((a) => `${a.displayName} ${a.typeName} ${a.description || ''}`)
    .join(' ')}`;

  const processesChildData = /CHILD|MINOR|PEDIATRIC|SEC_9|<18/i.test(allText);
  const usesAiMlModels = /AI_GOVERNANCE|AI MODEL|LLM|ISO_42001|UNDERWRITING/i.test(allText);
  const hasCrossBorder =
    allJurisdictions.size > 1 || /CROSS_BORDER|SEC_16|GDPR|EU_FRANKFURT|US_EAST/i.test(allText);

  const isHealth = /PHI|HIPAA|FHIR|HL7|CLINICAL|DICOM|PEDIATRIC/i.test(allText);
  const isFintech = /BFSI|FINTECH|LOAN|CREDIT|KYC|AADHAAR|ACCOUNT AGGREGATOR/i.test(allText);
  const isRetail = /PCI_DSS|POS|RETAIL|OMNI|SAP|LOYALTY/i.test(allText);

  const sector: IngestionChannelData['contextOfProcessing']['sector'] = isHealth
    ? 'SEC_HEALTH'
    : isFintech
    ? 'SEC_FINTECH'
    : isRetail
    ? 'SEC_RETAIL'
    : 'SEC_TECH';

  // Build Dimension 8: Trusted Apps & Data Sources Register
  const trustedAppsAndSources: TrustedAppDataSource[] = [];
  sourceAssets.forEach((src, idx) => {
    trustedAppsAndSources.push({
      id: `COL-SRC-0${idx + 1}`,
      name: `${src.displayName} [${src.typeName}]`,
      category: /table|database/i.test(src.typeName) ? 'Core DB' : 'Web/Mobile App',
      risk: 'HIGH',
      piiTypes: (src.tags || []).join(', ') || 'Collibra Governed PII Attributes',
      trusted: true,
      protocol: String(src.attributes?.['Transit Protocol'] || 'mTLS 1.3 / REST'),
      location: String(src.attributes?.['Sovereign Region'] || 'India (ap-south-1 Mumbai)'),
    });
  });

  sinkAssets.forEach((snk) => {
    trustedAppsAndSources.push({
      id: `COL-SNK-0${trustedAppsAndSources.length + 1}`,
      name: `${snk.displayName} [${snk.typeName}]`,
      category: /s3|lake|snowflake/i.test(`${snk.typeName} ${snk.displayName}`)
        ? 'Cloud Lake'
        : /processor/i.test(snk.typeName)
        ? 'TPRM Processor'
        : 'Core DB',
      risk: 'HIGH',
      piiTypes: (snk.tags || []).join(', ') || 'Collibra Certified Golden Records',
      trusted: !/processor|tprm|external/i.test(`${snk.typeName} ${snk.displayName}`),
      protocol: 'TLS 1.3 / Collibra Protect Enforced',
      location: String(snk.attributes?.['Sovereign Region'] || 'India (ap-south-1 Mumbai)'),
    });
  });

  // Build Dimension 9: Third-Party Processors
  const processors: ThirdPartyProcessorEntry[] = [];
  sinkAssets
    .filter((s) => /processor|tprm|external|bureau|crm/i.test(`${s.typeName} ${s.displayName}`))
    .forEach((proc, idx) => {
      processors.push({
        id: `COL-TPRM-0${idx + 1}`,
        name: proc.displayName,
        role: 'Data Processor',
        purpose: proc.description || 'Collibra Privacy RoPA governed processor',
        contractStatus: 'Signed Sec 8(2) DPA',
        destinationCountry:
          String(proc.attributes?.['Sovereign Region'] || 'IN').slice(0, 2).toUpperCase() || 'IN',
      });
    });

  if (processors.length === 0) {
    processors.push({
      id: 'COL-TPRM-01',
      name: 'Collibra Data Intelligence Cloud Steward Sync',
      role: 'Data Processor',
      purpose: 'Metadata stewardship, Collibra Protect policy sync & DAMA DQ monitoring',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: 'IN',
    });
  }

  const ingressLabels = sourceAssets.map((s) => `${s.displayName} (${s.typeName})`);
  const opLabels = operationAssets.map((o) => `${o.displayName} (${o.typeName})`);
  const sinkLabels = sinkAssets.map((k) => `${k.displayName} (${k.typeName})`);
  const aiAsset = operationAssets.find((o) => /ai model|llm/i.test(`${o.typeName} ${o.displayName}`));

  const communityLabel =
    Array.from(allCommunities)[0] || 'Collibra Sovereign Data Intelligence Community';

  const updatedChannel: IngestionChannelData = {
    ...baseChannel,
    rawContextNarrative: `Collibra Data Intelligence Operating Model (${communityLabel}): Governs ${ingressLabels.join(
      ', '
    )} across domains [${Array.from(allDomains).join(
      ', '
    )}], enforces [${opLabels.join(
      ', '
    )}], and persists certified records into [${sinkLabels.join(
      ', '
    )}] with Collibra tags [${Array.from(allTags).join(', ')}].`,
    contextOfProcessing: {
      businessPurpose: `Collibra Governed Data Intelligence & RoPA Architecture (${communityLabel})`,
      sector,
      entityScope: usesAiMlModels ? 'AI_Launch' : 'Enterprise_Process',
      lawfulBasis: 'Consent (Sec 6)',
      dataPrincipalCohort: processesChildData
        ? ['Adult Consumers', 'Children / Minors (<18)']
        : ['Adult Consumers', 'Enterprise Data Principals'],
      processesChildData,
    },
    dataUsage: {
      processingActivities: opLabels,
      usesAiMlModels,
      aiModelDetails: aiAsset
        ? `${aiAsset.displayName} [Collibra AI Governance]`
        : usesAiMlModels
        ? 'Collibra AI Governance Registered Model (ISO/IEC 42001)'
        : '',
      automatedDecisioning: usesAiMlModels,
    },
    dataMovement: {
      ingressChannels: ingressLabels,
      transitProtocols: ['mTLS 1.3 / REST', 'Kafka TLS / Avro', 'gRPC / Protobuf'],
      isEncryptedInTransit: true,
      movementCadence: 'Real-time (<150ms)',
    },
    dataStorage: {
      repositories: sinkLabels,
      encryptionAtRest: 'AES-256-GCM + HSM',
      primaryRegion: 'India (ap-south-1 Mumbai)',
      retentionSchedule: '7 Years Statutory / Collibra Privacy RoPA Schedule (Sec 8(7))',
    },
    dataPrivacy: {
      piiCategories:
        allTags.size > 0 ? Array.from(allTags) : ['RESTRICTED_PII', 'COLLIBRA_PROTECT_GOVERNED'],
      consentManager: 'Collibra Privacy & Consent Manager Artifact Ledger (Sec 6(7))',
      privacyControls: [
        'Collibra Protect Dynamic Data Masking & Tokenization',
        'Collibra Data Quality Gate & DAMA Scorecard',
        'Role-Based Stewardship & Access Control',
      ],
      readinessGates: {
        noticeItemisation: 'Pass',
        consentWithdrawalParity: 'Pass',
        childTrackingProhibition: 'Pass',
        erasureOnPurposeExhaustion: 'Pass',
        dpbi72HrBreachReadiness: 'Pass',
        nominationFacility: 'Pass',
      },
    },
    infrastructureComponent: {
      hostingClusters: [
        `Collibra Edge Sovereign K8s Enclave (${communityLabel})`,
        ...enclaveAssets.map((e) => e.displayName),
      ],
      securityZones: [
        'DMZ Ingress & Collibra Edge Collector Zone',
        'Collibra Protect & AI Governance Zero-Trust Enclave',
        'Certified Golden Data Vault (AES-256-GCM + HSM)',
      ],
    },
    crossBorderComponent: {
      hasCrossBorderTransfer: hasCrossBorder,
      destinationJurisdictions: Array.from(allJurisdictions),
      foreignCloudRegions: hasCrossBorder
        ? ['Cross-Border Cloud Region (Collibra Privacy RoPA Tracked)']
        : [],
      transferSafeguard: 'Sovereign Whitelist (Sec 16)',
    },
    trustedAppsAndSources,
    thirdPartyInvolvement: {
      hasThirdPartyProcessors: true,
      processors,
    },
    ropaMapping: {
      isHighVolumeProcessing: true,
      ropaRecordId: `ROPA-COLLIBRA-${Date.now().toString().slice(-4)}`,
      estimatedVolume: '2.9M Governed Assets/Events per day',
      assessedRole:
        usesAiMlModels || processesChildData ? 'Significant Data Fiduciary' : 'Data Fiduciary',
      dpiaMandatory: true,
      dpoSignOffStatus: 'Ready for Sign-Off',
    },
  };

  const syncedPayload = syncIngestionChannelToPayload(updatedChannel, {
    ...currentPayload,
    metadata: {
      systemName:
        overrideSystemName ||
        currentPayload.metadata?.systemName ||
        'Collibra Governed Data Intelligence Flow',
      assessmentId: `collibra-${Date.now()}`,
      environment: 'hybrid-vpc',
      classificationLevel: 'RESTRICTED_PII',
      complianceFrameworks: [
        'Collibra Data Intelligence Operating Model',
        'DPDPA 2023',
        'DAMA-DMBOK2',
        'NIST SP 800-53 Rev 5',
        ...(usesAiMlModels ? ['ISO/IEC 42001 AIMS (Collibra AI Governance)'] : []),
      ],
      notes: updatedChannel.rawContextNarrative,
    },
  });

  // Build Canonical AST preserving exact Collibra Asset IDs, Domain names, Stewards, and Relations
  const assetIdToNodeId = new Map<string, string>();
  const customAstNodes: PentaNodeData[] = [];
  const customAstEdges: PentaEdgeData[] = [];

  updatedChannel.infrastructureComponent.securityZones.forEach((zn, idx) => {
    const isDmz = idx === 0;
    const isVault = idx === 2;
    customAstNodes.push({
      id: `grp-${idx + 1}`,
      label: zn,
      layer: isDmz ? 'perimeter' : 'infra',
      trustZone: isDmz ? 'dmz' : isVault ? 'vault' : 'app_mesh',
      cryptoAtRest: 'FIPS-140-3',
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: hasCrossBorder,
        destinationRegion: 'India (ap-south-1 Mumbai)',
        dpaStatus: 'Signed',
      },
      nistControls: isDmz ? ['SC-7', 'SC-8', 'IA-2'] : ['SC-28', 'AC-3', 'AU-9'],
      perspectiveLenses: {
        dataFlowLabel: zn,
        itArchitectureLabel: `[Collibra Edge Enclave] ${zn}`,
        itTechnology: communityLabel,
        regulatoryImpactLabel: `${zn} [Collibra Protect · DPDPA Sec 8(5)]`,
        statutoryMandate: 'DPDPA Sec 8(5) & Collibra Protect Enclave',
      },
    });
  });

  sourceAssets.forEach((src, idx) => {
    const nodeId = `src-${idx + 1}`;
    assetIdToNodeId.set(src.id, nodeId);
    const label = `${src.displayName} (${src.typeName})`;
    customAstNodes.push({
      id: nodeId,
      label,
      layer: 'source',
      trustZone: 'dmz',
      cryptoAtRest: 'AES-256-GCM',
      dataContract: {
        schemaType: src.typeName === 'Kafka Topic' ? 'Avro' : 'JSON_SCHEMA',
        version: 'collibra-v2',
        rawContract: {
          collibraAssetId: src.id,
          domainName: src.domainName,
          communityName: src.communityName,
          status: src.status,
          tags: src.tags,
        },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: false,
        destinationRegion: String(
          src.attributes?.['Sovereign Region'] || 'India (ap-south-1 Mumbai)'
        ),
        dpaStatus: 'Signed',
      },
      nistControls: ['AC-3', 'IA-2', 'SC-8', 'SI-10', 'PT-2'],
      perspectiveLenses: {
        dataFlowLabel: label,
        itArchitectureLabel: `[Collibra ${src.typeName}] ${src.displayName}`,
        itTechnology: `Domain: ${src.domainName} · Status: ${src.status}`,
        regulatoryImpactLabel: `[${(src.tags || []).slice(0, 2).join(' · ') || 'Sec 6 Ingress'}] ${
          src.displayName
        }`,
        statutoryMandate: processesChildData
          ? 'DPDPA Sec 6 & Sec 9 (Minor)'
          : 'DPDPA Sec 5 & Sec 6 Lawful Ingress',
      },
    });
  });

  operationAssets.forEach((op, idx) => {
    const nodeId = `op-${idx + 1}`;
    assetIdToNodeId.set(op.id, nodeId);
    const label = `${op.displayName} (${op.typeName})`;
    const isAi = /ai model|llm/i.test(`${op.typeName} ${op.displayName}`);
    customAstNodes.push({
      id: nodeId,
      label,
      layer: 'operation',
      trustZone: 'app_mesh',
      cryptoAtRest: 'FIPS-140-3',
      dataContract: {
        schemaType: isAi ? 'Protobuf' : 'Avro',
        version: 'collibra-v2',
        rawContract: {
          collibraAssetId: op.id,
          domainName: op.domainName,
          communityName: op.communityName,
          status: op.status,
          tags: op.tags,
        },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: false,
        destinationRegion: 'India (ap-south-1 Mumbai)',
        dpaStatus: 'Signed',
      },
      nistControls: isAi ? ['RA-3', 'SI-10', 'PM-9', 'AU-6'] : ['SC-28', 'SI-10', 'SI-19', 'PT-2'],
      perspectiveLenses: {
        dataFlowLabel: label,
        itArchitectureLabel: `[Collibra ${op.typeName}] ${op.displayName}`,
        itTechnology: `Domain: ${op.domainName} · Status: ${op.status}`,
        regulatoryImpactLabel: `[${(op.tags || []).slice(0, 2).join(' · ') || 'Collibra Protect'}] ${
          op.displayName
        }`,
        statutoryMandate: isAi
          ? 'Collibra AI Governance · ISO 42001 & Sec 10'
          : 'Collibra Protect · DPDPA Sec 8(5)',
      },
    });
  });

  sinkAssets.forEach((snk, idx) => {
    const nodeId = `child-${idx + 1}`;
    assetIdToNodeId.set(snk.id, nodeId);
    const label = `${snk.displayName} (${snk.typeName})`;
    const region = String(snk.attributes?.['Sovereign Region'] || 'India (ap-south-1 Mumbai)');
    const isCrossBorderSink = /us|eu|sg|cross_border/i.test(
      `${region} ${(snk.tags || []).join(' ')} ${snk.displayName}`
    );

    customAstNodes.push({
      id: nodeId,
      label,
      layer: 'sink',
      trustZone: isCrossBorderSink ? 'third_party' : 'vault',
      cryptoAtRest: 'FIPS-140-3',
      dataContract: {
        schemaType: 'Avro',
        version: 'collibra-v2',
        rawContract: {
          collibraAssetId: snk.id,
          domainName: snk.domainName,
          communityName: snk.communityName,
          status: snk.status,
          tags: snk.tags,
        },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: isCrossBorderSink,
        destinationRegion: region,
        dpaStatus: 'Signed',
      },
      nistControls: isCrossBorderSink
        ? ['SA-9', 'CA-3', 'SC-8']
        : ['SC-28', 'AU-9', 'MP-6', 'CP-9'],
      perspectiveLenses: {
        dataFlowLabel: label,
        itArchitectureLabel: `[Collibra ${snk.typeName}] ${snk.displayName}`,
        itTechnology: `Domain: ${snk.domainName} · Status: ${snk.status}`,
        regulatoryImpactLabel: `[${(snk.tags || []).slice(0, 2).join(' · ') || 'Golden Sink'}] ${
          snk.displayName
        }`,
        statutoryMandate: isCrossBorderSink
          ? 'DPDPA Sec 16 Cross-Border & Sec 8(2) RoPA'
          : 'DPDPA Sec 8(5) & Sec 8(7) Golden Vault',
      },
    });
  });

  // Build Canonical Lineage Edges from Collibra Relations
  const addedPairs = new Set<string>();
  bundle.relations.forEach((rel, idx) => {
    const srcNodeId = assetIdToNodeId.get(rel.sourceAssetId);
    const tgtNodeId = assetIdToNodeId.get(rel.targetAssetId);
    if (srcNodeId && tgtNodeId && srcNodeId !== tgtNodeId) {
      const key = `${srcNodeId}->${tgtNodeId}`;
      if (!addedPairs.has(key)) {
        addedPairs.add(key);
        const tgtNode = customAstNodes.find((n) => n.id === tgtNodeId);
        const isCross = Boolean(tgtNode?.dpdpaProfile?.isCrossBorder);
        customAstEdges.push({
          id: `e-collibra-${idx + 1}`,
          source: srcNodeId,
          target: tgtNodeId,
          protocol: rel.protocol || 'mTLS 1.3 / Collibra Technical Lineage',
          encryptionInTransit: 'mTLS-1.3',
          schemaType: 'Avro',
          isCrossBorder: isCross,
          destinationRegion:
            tgtNode?.dpdpaProfile?.destinationRegion || 'India (ap-south-1 Mumbai)',
          nistControls: isCross ? ['SC-8', 'CA-3', 'SA-9'] : ['SC-8', 'SI-10', 'AU-2'],
          slaLatencyMs: 115,
        });
      }
    }
  });

  // Fallback lineage wiring if relations array was empty (e.g. raw `/rest/2.0/assets` query)
  if (customAstEdges.length === 0) {
    const sIds = customAstNodes.filter((n) => n.layer === 'source').map((n) => n.id);
    const oIds = customAstNodes.filter((n) => n.layer === 'operation').map((n) => n.id);
    const kIds = customAstNodes.filter((n) => n.layer === 'sink').map((n) => n.id);

    sIds.forEach((sId, idx) => {
      const targetOp = oIds[idx % oIds.length];
      if (targetOp) {
        customAstEdges.push({
          id: `e-col-src-${idx + 1}`,
          source: sId,
          target: targetOp,
          protocol: 'mTLS 1.3 / Collibra Lineage',
          encryptionInTransit: 'mTLS-1.3',
          schemaType: 'Avro',
          isCrossBorder: false,
          nistControls: ['SC-8', 'SI-10'],
          slaLatencyMs: 120,
        });
      }
    });

    kIds.forEach((kId, idx) => {
      const sourceOp = oIds[idx % oIds.length];
      if (sourceOp) {
        customAstEdges.push({
          id: `e-col-snk-${idx + 1}`,
          source: sourceOp,
          target: kId,
          protocol: 'TLS 1.3 / Collibra Protect',
          encryptionInTransit: 'mTLS-1.3',
          schemaType: 'Avro',
          isCrossBorder: false,
          nistControls: ['SC-8', 'SC-28'],
          slaLatencyMs: 120,
        });
      }
    });
  }

  const finalPayload: AssessmentInputPayload = {
    ...syncedPayload,
    source: customAstNodes.filter((n) => n.layer === 'source').map((n) => n.label),
    operations: customAstNodes.filter((n) => n.layer === 'operation').map((n) => n.label),
    child: customAstNodes.filter((n) => n.layer === 'sink').map((n) => n.label),
    canonicalAst: {
      nodes: customAstNodes,
      edges: customAstEdges,
    },
  };

  const avgDq =
    bundle.assets.length > 0 ? Math.round(totalDqScore / bundle.assets.length) : 97;

  const report: CollibraIngestionReport = {
    totalCommunities: allCommunities.size,
    totalDomains: allDomains.size,
    totalAssets: bundle.assets.length,
    sourceAssetsCount: sourceAssets.length,
    operationAssetsCount: operationAssets.length,
    sinkAssetsCount: sinkAssets.length,
    enclaveAssetsCount: enclaveAssets.length,
    lineageRelationsCount: customAstEdges.length,
    tagsAndClassifications: Array.from(allTags),
    domainsExtracted: Array.from(allDomains),
    averageDqScore: avgDq,
    summary: `Ingested ${bundle.assets.length} Collibra Assets across ${allDomains.size} Domains (${sourceAssets.length} L1 Sources, ${operationAssets.length} L2 Protect/AI Operations, ${sinkAssets.length} L3 Sinks) with ${customAstEdges.length} Technical Lineage relations (${avgDq}% avg DAMA DQ).`,
    resolvedAssets: resolvedAssetsReport,
  };

  return {
    payload: finalPayload,
    report,
  };
}

/**
 * Bi-Directional Exporter: Compile PentaFlow's 5-Layer DFD & 10-Dimension Ingestion Channel
 * into official Collibra Data Intelligence Cloud synchronization bundles:
 * 1. `importJsonJob` (`POST /rest/2.0/import/json-job`)
 * 2. `technicalLineage` (`CollibraTechnicalLineageGraph`)
 * 3. `privacyAndAiGovernanceDossier` (Collibra Privacy RoPA & AI Governance Registry JSON)
 */
export function exportPentaFlowToCollibra(
  payload: AssessmentInputPayload,
  liveNodes: CustomDfdNode[],
  liveEdges: CustomDfdEdge[],
  communityName = 'PentaFlow Sovereign Data Intelligence Community'
): {
  importJsonJob: CollibraImportJsonPayload;
  technicalLineage: CollibraTechnicalLineageGraph;
  privacyAndAiGovernanceDossier: Record<string, unknown>;
} {
  const channel = deriveIngestionChannelFromPayload(payload);
  const cleanCommunity =
    communityName.trim() || 'PentaFlow Sovereign Data Intelligence Community';

  const communities: CollibraCommunity[] = [
    {
      id: 'col-comm-pentaflow-01',
      name: cleanCommunity,
      description: `Synchronized from PentaFlow 5-Layer Architecture Studio (${
        payload.metadata?.systemName || 'Enterprise Flow'
      })`,
    },
  ];

  const domains: CollibraDomain[] = [
    {
      id: 'col-dom-pdd',
      name: 'Physical Data Dictionary',
      typeName: 'Physical Data Dictionary',
      communityName: cleanCommunity,
      description: 'L1 Data Sources and L3 Storage Sinks synchronized from PentaFlow.',
    },
    {
      id: 'col-dom-lineage',
      name: 'Collibra Technical Lineage & Protect Rules',
      typeName: 'Technical Lineage',
      communityName: cleanCommunity,
      description: 'L2 Transformation, Schema Validation, and PII Masking operations.',
    },
    {
      id: 'col-dom-ai',
      name: 'Collibra AI Governance Registry (ISO 42001)',
      typeName: 'AI Governance Registry',
      communityName: cleanCommunity,
      description: 'AI/ML & LLM inference models governed under ISO/IEC 42001 and DPDPA Sec 10.',
    },
    {
      id: 'col-dom-ropa',
      name: 'DPDPA 2023 & Privacy RoPA Register',
      typeName: 'Privacy & RoPA Processing Register',
      communityName: cleanCommunity,
      description: 'Record of Processing Activities (RoPA), Consent Artifacts, and TPRM Processors.',
    },
  ];

  const nonGroupNodes = liveNodes.filter((n) => n.type !== 'group');
  const groupNodes = liveNodes.filter((n) => n.type === 'group');

  const nodeIdToCollibraId = new Map<string, string>();
  const assets: CollibraAsset[] = [];

  const toSnake = (str: string) =>
    str
      .toLowerCase()
      .replace(/\[.*?\]|\(.*?\)/g, '')
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'collibra_asset';

  nonGroupNodes.forEach((node, idx) => {
    const colId = `col-ast-${idx + 101}-${node.id}`;
    nodeIdToCollibraId.set(node.id, colId);

    const lblLower = node.data.label.toLowerCase();
    let assetType: CollibraAssetTypeName = 'Table';
    let domainName = 'Physical Data Dictionary';

    if (node.type === 'operationNode' || node.data.category === 'Operations') {
      if (lblLower.includes('ai') || lblLower.includes('llm') || lblLower.includes('model')) {
        assetType = 'AI Model';
        domainName = 'Collibra AI Governance Registry (ISO 42001)';
      } else if (lblLower.includes('mask') || lblLower.includes('token') || lblLower.includes('protect')) {
        assetType = 'Collibra Protect Masking Rule';
        domainName = 'Collibra Technical Lineage & Protect Rules';
      } else {
        assetType = 'ETL Mapping';
        domainName = 'Collibra Technical Lineage & Protect Rules';
      }
    } else if (node.type === 'sourceNode' || node.data.category === 'Source') {
      assetType = lblLower.includes('kafka') || lblLower.includes('stream') ? 'Kafka Topic' : 'Data Set';
      domainName = 'Physical Data Dictionary';
    } else {
      if (lblLower.includes('tprm') || lblLower.includes('processor') || lblLower.includes('bureau')) {
        assetType = 'Third-Party Processor';
        domainName = 'DPDPA 2023 & Privacy RoPA Register';
      } else if (lblLower.includes('s3') || lblLower.includes('lake')) {
        assetType = 'S3 Bucket';
        domainName = 'Physical Data Dictionary';
      } else {
        assetType = 'Database';
        domainName = 'Physical Data Dictionary';
      }
    }

    const dqScore = node.data.dataQuality?.score ?? 96;
    const classification =
      node.data.metadata?.dataClassification ||
      payload.metadata?.classificationLevel ||
      'RESTRICTED_PII';

    assets.push({
      id: colId,
      name: toSnake(node.data.label),
      displayName: node.data.label,
      fullName: `${cleanCommunity} > ${domainName} > ${toSnake(node.data.label)}`,
      typeName: assetType,
      domainName,
      communityName: cleanCommunity,
      status: dqScore >= 85 ? 'Approved' : 'Under Review',
      description:
        node.data.description ||
        `Exported from PentaFlow (${node.data.category}) with DAMA DQ Score ${dqScore}%.`,
      tags: [
        classification,
        'COLLIBRA_SYNCHRONIZED',
        ...(node.data.pentaAst?.dpdpaProfile?.isCrossBorder ? ['CROSS_BORDER_SEC_16'] : []),
      ],
      attributes: {
        'Privacy Classification': classification,
        'DAMA Data Quality Score': dqScore,
        'Lawful Basis (DPDPA / GDPR)': channel.contextOfProcessing.lawfulBasis,
        'Encryption Standard':
          node.data.metadata?.encryptionAtRest || channel.dataStorage.encryptionAtRest,
        'Sovereign Region':
          node.data.metadata?.location || channel.dataStorage.primaryRegion,
        'Transit Protocol': node.data.metadata?.protocol || 'mTLS 1.3 / REST',
        'NIST SP 800-53 Controls':
          node.data.metadata?.nistControls || node.data.pentaAst?.nistControls || ['SC-8', 'SC-28'],
      },
      responsibilities: {
        dataSteward: 'PentaFlow Data Governance Steward',
        dpoReviewer: 'Data Protection Officer (DPDPA Sec 10)',
      },
    });
  });

  groupNodes.forEach((grp, idx) => {
    assets.push({
      id: `col-enclave-${idx + 1}`,
      name: toSnake(grp.data.label),
      displayName: grp.data.label,
      fullName: `${cleanCommunity} > Collibra Technical Lineage & Protect Rules > ${toSnake(
        grp.data.label
      )}`,
      typeName: 'Security Enclave',
      domainName: 'Collibra Technical Lineage & Protect Rules',
      communityName: cleanCommunity,
      status: 'Approved',
      tags: ['COLLIBRA_EDGE_ENCLAVE', 'ZERO_TRUST'],
      attributes: {
        'DAMA Data Quality Score': 100,
        'Sovereign Region': channel.dataStorage.primaryRegion,
      },
    });
  });

  const relations: CollibraRelation[] = liveEdges
    .map((edge, idx) => {
      const srcColId = nodeIdToCollibraId.get(edge.source);
      const tgtColId = nodeIdToCollibraId.get(edge.target);
      if (!srcColId || !tgtColId) return null;
      return {
        id: `col-rel-${idx + 1}`,
        relationTypeId: '00000000-0000-0000-0000-000000007069',
        relationTypeRole: 'transforms / is transformed by',
        sourceAssetId: srcColId,
        targetAssetId: tgtColId,
        protocol: edge.data?.protocol || 'mTLS 1.3 / REST',
      };
    })
    .filter(Boolean) as CollibraRelation[];

  const importJsonJob: CollibraImportJsonPayload = {
    resourceType: 'CollibraImportSynchronizationBundle',
    version: '2.0',
    communities,
    domains,
    assets,
    relations,
  };

  const technicalLineage: CollibraTechnicalLineageGraph = {
    lineageVersion: 'v1',
    communityName: cleanCommunity,
    nodes: nonGroupNodes.map((n) => ({
      id: nodeIdToCollibraId.get(n.id) || n.id,
      name: n.data.label,
      assetType:
        n.type === 'operationNode'
          ? 'ETL Mapping'
          : n.type === 'sourceNode'
          ? 'Kafka Topic'
          : 'Table',
      pentaLayer:
        n.type === 'operationNode'
          ? 'operation'
          : n.type === 'sourceNode'
          ? 'source'
          : 'sink',
      domain:
        n.type === 'operationNode'
          ? 'Collibra Technical Lineage & Protect Rules'
          : 'Physical Data Dictionary',
      dqScore: n.data.dataQuality?.score ?? 96,
      privacyClassification:
        n.data.metadata?.dataClassification || 'RESTRICTED_PII',
    })),
    edges: liveEdges.map((e, idx) => ({
      id: `col-lin-edge-${idx + 1}`,
      sourceId: nodeIdToCollibraId.get(e.source) || e.source,
      targetId: nodeIdToCollibraId.get(e.target) || e.target,
      transformationRule: e.data?.schemaContract || 'Collibra Protect & Schema Gate',
      protocol: e.data?.protocol || 'mTLS 1.3',
      encryptedInTransit: e.data?.encryptionAtRestAndTransit !== false,
    })),
  };

  const privacyAndAiGovernanceDossier = {
    module: 'Collibra Privacy & Collibra AI Governance Register',
    community: cleanCommunity,
    ropaRecordId: channel.ropaMapping.ropaRecordId,
    assessedFiduciaryRole: channel.ropaMapping.assessedRole,
    sector: channel.contextOfProcessing.sector,
    lawfulBasis: channel.contextOfProcessing.lawfulBasis,
    processesChildDataSec9: channel.contextOfProcessing.processesChildData,
    usesAiModelsIso42001: channel.dataUsage.usesAiMlModels,
    registeredAiModel: channel.dataUsage.aiModelDetails || 'None',
    collibraProtectControls: channel.dataPrivacy.privacyControls,
    crossBorderSovereignty: channel.crossBorderComponent,
    thirdPartyProcessors: channel.thirdPartyInvolvement.processors,
  };

  return {
    importJsonJob,
    technicalLineage,
    privacyAndAiGovernanceDossier,
  };
}
