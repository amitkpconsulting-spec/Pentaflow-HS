/**
 * Apache Atlas (https://github.com/apache/atlas) Integration & Bi-Directional Ingestion Engine
 *
 * Implements the Apache Atlas v2 Type System (`DataSet`, `Process`, `Infrastructure`, `Referenceable`),
 * REST API v2 payloads (`/api/atlas/v2/entity/bulk`, `/api/atlas/v2/lineage/{guid}`, `/api/atlas/v2/types/typedefs`),
 * Propagated Classifications (`AtlasClassification`), Glossary Terms (`AtlasGlossaryTerm`),
 * and Kafka `ATLAS_HOOK` notification messages.
 *
 * Bi-directionally maps Apache Atlas metadata & lineage graphs into PentaFlow's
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

export const APACHE_ATLAS_GITHUB_URL = 'https://github.com/apache/atlas';
export const APACHE_ATLAS_API_VERSION = 'v2 (Apache Atlas 2.3.0 / 3.0-SNAPSHOT)';

/**
 * Core Apache Atlas Super-Types in the Open Metadata Type System
 */
export type AtlasSuperType = 'DataSet' | 'Process' | 'Infrastructure' | 'Asset' | 'Referenceable';

/**
 * Standard Apache Atlas Entity Type Names across Hadoop, Cloud Lakehouse, Streaming & Enterprise RDBMS
 */
export type AtlasEntityTypeName =
  | 'kafka_topic'
  | 'jms_queue'
  | 'rdbms_table'
  | 'rdbms_instance'
  | 'hive_table'
  | 'hive_db'
  | 'hive_process'
  | 'iceberg_table'
  | 'hbase_table'
  | 'aws_s3_v2_directory'
  | 'aws_s3_bucket'
  | 'fs_path'
  | 'spark_process'
  | 'flink_process'
  | 'sqoop_process'
  | 'storm_topology'
  | 'dbt_model'
  | 'airflow_dag'
  | 'triton_ai_inference_process'
  | 'pentaflow_security_enclave'
  | 'k8s_cluster'
  | string;

export interface AtlasClassification {
  typeName: string; // e.g. 'RESTRICTED_PII', 'DPDPA_SEC_6_CONSENT', 'PHI', 'PCI_DSS_CDE', 'CROSS_BORDER_SEC_16'
  entityGuid?: string;
  entityStatus?: 'ACTIVE' | 'DELETED';
  propagate?: boolean;
  removePropagationsOnEntityDelete?: boolean;
  attributes?: Record<string, unknown>;
}

export interface AtlasObjectId {
  guid?: string;
  typeName: string;
  uniqueAttributes?: {
    qualifiedName: string;
    [key: string]: unknown;
  };
}

export interface AtlasTermAssignmentHeader {
  termGuid: string;
  qualifiedName: string; // e.g. 'DPDPA_Sec6_Consent_Artifact@PentaFlowGovernanceGlossary'
  displayText: string;
  confidence?: number;
  steward?: string;
  source?: string;
}

export interface AtlasEntity {
  guid: string;
  typeName: AtlasEntityTypeName;
  status?: 'ACTIVE' | 'DELETED' | 'PURGED';
  version?: number;
  createdBy?: string;
  updatedBy?: string;
  createTime?: number;
  updateTime?: number;
  attributes: {
    qualifiedName: string;
    name: string;
    description?: string;
    owner?: string;
    clusterName?: string;
    region?: string;
    protocol?: string;
    encryptionAtRest?: string;
    retentionPeriod?: string;
    slaLatency?: string;
    lawfulBasis?: string;
    statutoryMandate?: string;
    nistControls?: string[];
    /** Lineage inputs & outputs for Process entities (`spark_process`, `hive_process`, `flink_process`, etc.) */
    inputs?: AtlasObjectId[];
    outputs?: AtlasObjectId[];
    [key: string]: unknown;
  };
  relationshipAttributes?: {
    inputs?: AtlasObjectId[];
    outputs?: AtlasObjectId[];
    meanings?: AtlasTermAssignmentHeader[];
    db?: AtlasObjectId;
    cluster?: AtlasObjectId;
    [key: string]: unknown;
  };
  classifications?: AtlasClassification[];
  meanings?: AtlasTermAssignmentHeader[];
  labels?: string[];
}

export interface AtlasEntitiesWithExtInfo {
  entities: AtlasEntity[];
  referredEntities?: Record<string, AtlasEntity>;
}

export interface AtlasLineageRelation {
  fromEntityId: string;
  toEntityId: string;
  relationshipId?: string;
  relationshipType?: 'process_dataset_outputs' | 'dataset_process_inputs' | string;
}

export interface AtlasLineageInfo {
  baseEntityGuid: string;
  lineageDirection: 'INPUT' | 'OUTPUT' | 'BOTH';
  lineageDepth: number;
  guidEntityMap: Record<
    string,
    {
      guid: string;
      typeName: string;
      status?: 'ACTIVE' | 'DELETED';
      displayText: string;
      qualifiedName?: string;
      classificationNames?: string[];
      superTypes?: AtlasSuperType[];
      attributes?: Record<string, unknown>;
    }
  >;
  relations: AtlasLineageRelation[];
}

export interface AtlasClassificationDef {
  category: 'CLASSIFICATION';
  name: string;
  description: string;
  typeVersion: string;
  superTypes: string[];
  attributeDefs: {
    name: string;
    typeName: string;
    isOptional: boolean;
  }[];
}

export interface AtlasEntityDef {
  category: 'ENTITY';
  name: string;
  description: string;
  typeVersion: string;
  superTypes: AtlasSuperType[];
  attributeDefs: {
    name: string;
    typeName: string;
    isOptional: boolean;
    isUnique?: boolean;
  }[];
}

export interface AtlasTypesDef {
  classificationDefs: AtlasClassificationDef[];
  entityDefs: AtlasEntityDef[];
}

export interface AtlasHookNotification {
  version: {
    version: '1.0.0';
    versionParts: [1, 0, 0];
  };
  msgCompressionKind: 'NONE';
  msgSplitIdx: 1;
  msgSplitCount: 1;
  msgSourceIP?: string;
  msgCreatedBy: string;
  msgCreationTime: number;
  message: {
    type: 'ENTITY_CREATE_V2' | 'ENTITY_FULL_UPDATE_V2';
    user: string;
    entities: AtlasEntitiesWithExtInfo;
  };
}

export interface ApacheAtlasIngestionReport {
  totalEntities: number;
  sourceDatasets: number;
  processEntities: number;
  sinkDatasets: number;
  infrastructureEntities: number;
  lineageRelationsCount: number;
  classificationsExtracted: string[];
  glossaryTermsExtracted: string[];
  mappedPentaNodes: number;
  mappedPentaEdges: number;
  summary: string;
  resolvedEntities: {
    guid: string;
    name: string;
    qualifiedName: string;
    typeName: string;
    superType: AtlasSuperType;
    pentaLayer: 'source' | 'operation' | 'sink' | 'infra' | 'perimeter';
    classifications: string[];
    inputsCount: number;
    outputsCount: number;
  }[];
}

export interface ApacheAtlasCatalogPreset {
  id: string;
  name: string;
  badge: string;
  clusterName: string;
  description: string;
  payload: AtlasEntitiesWithExtInfo;
}

/**
 * Determine the canonical Apache Atlas Super-Type (`DataSet`, `Process`, `Infrastructure`)
 * from an entity's `typeName`.
 */
export function resolveAtlasSuperType(typeName: string): AtlasSuperType {
  const lower = (typeName || '').toLowerCase();
  if (
    lower.includes('process') ||
    lower.includes('spark') ||
    lower.includes('flink') ||
    lower.includes('sqoop') ||
    lower.includes('storm') ||
    lower.includes('dbt') ||
    lower.includes('airflow') ||
    lower.includes('etl') ||
    lower.includes('inference') ||
    lower.includes('bridge') ||
    lower.includes('pipeline')
  ) {
    return 'Process';
  }
  if (
    lower.includes('cluster') ||
    lower.includes('enclave') ||
    lower.includes('vpc') ||
    lower.includes('instance') ||
    lower.includes('server') ||
    lower.includes('host') ||
    lower.includes('zone')
  ) {
    return 'Infrastructure';
  }
  return 'DataSet';
}

/**
 * Curated Enterprise Apache Atlas Metadata & Lineage Catalogs (`apache/atlas` v2 compliant)
 */
export const APACHE_ATLAS_PRESET_CATALOGS: ApacheAtlasCatalogPreset[] = [
  {
    id: 'atlas-fintech-lakehouse',
    name: 'Sovereign FinTech Account Aggregator & AI Credit Lakehouse',
    badge: 'kafka_topic → spark_process → iceberg_table',
    clusterName: 'mumbai_sovereign_dpdpa_cluster',
    description:
      'Apache Atlas v2 catalog capturing real-time Account Aggregator FIP Kafka streams, Spark eKYC PII Tokenization & NVIDIA Triton LLM Credit Scoring processes, and Apache Iceberg / PostgreSQL / Cross-Border S3 sinks.',
    payload: {
      entities: [
        {
          guid: 'atlas-src-aa-kafka-001',
          typeName: 'kafka_topic',
          status: 'ACTIVE',
          createdBy: 'atlas_kafka_bridge',
          attributes: {
            qualifiedName: 'fip.account_aggregator.consent.stream@mumbai_sovereign_dpdpa_cluster',
            name: 'Account Aggregator FIP Kafka Topic',
            description: 'Real-time financial information provider (FIP) encrypted Kafka topic.',
            owner: 'fintech-ingestion-team',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'Kafka TLS / Avro',
            lawfulBasis: 'Consent (Sec 6)',
            statutoryMandate: 'DPDPA Sec 5 & Sec 6 Lawful Ingress',
            nistControls: ['AC-3', 'IA-2', 'SC-8', 'SI-10', 'PT-2'],
          },
          classifications: [
            { typeName: 'RESTRICTED_PII', propagate: true },
            { typeName: 'DPDPA_SEC_6_CONSENT', propagate: true },
            { typeName: 'FINANCIAL_AA_VECTORS', propagate: true },
          ],
          meanings: [
            {
              termGuid: 'term-sec6-consent',
              qualifiedName: 'Consent_Artifact_Ledger@DPDPAGlossary',
              displayText: 'Sec 6(7) Consent Artifact',
            },
          ],
        },
        {
          guid: 'atlas-src-kyc-portal-002',
          typeName: 'rdbms_table',
          status: 'ACTIVE',
          createdBy: 'atlas_rdbms_hook',
          attributes: {
            qualifiedName: 'onboarding_edge.kyc_identity_Applications@mumbai_sovereign_dpdpa_cluster',
            name: 'Customer eKYC Onboarding Portal DB',
            description: 'Customer Aadhaar/PAN eKYC capture ingress table over mTLS 1.3.',
            owner: 'kyc-onboarding-team',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'mTLS 1.3 / REST',
            lawfulBasis: 'Consent (Sec 6)',
            nistControls: ['IA-2', 'SC-8', 'PT-2'],
          },
          classifications: [
            { typeName: 'RESTRICTED_PII', propagate: true },
            { typeName: 'AADHAAR_PAN_KYC', propagate: true },
          ],
        },
        {
          guid: 'atlas-proc-spark-tokenizer-101',
          typeName: 'spark_process',
          status: 'ACTIVE',
          createdBy: 'spark_atlas_connector',
          attributes: {
            qualifiedName: 'spark_ekyc_pii_vault_tokenizer@mumbai_sovereign_dpdpa_cluster',
            name: 'Spark PII Tokenizer & Consent Validator Gate',
            description:
              'Apache Spark Structured Streaming job enforcing JSON/Avro schema validation, Consent Artifact verification, and FIPS 140-3 HSM PII Tokenization.',
            owner: 'data-privacy-engineering',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'gRPC / mTLS 1.3',
            nistControls: ['SC-28', 'SI-10', 'SI-19', 'PT-2', 'AU-2'],
            inputs: [
              {
                guid: 'atlas-src-aa-kafka-001',
                typeName: 'kafka_topic',
                uniqueAttributes: {
                  qualifiedName:
                    'fip.account_aggregator.consent.stream@mumbai_sovereign_dpdpa_cluster',
                },
              },
              {
                guid: 'atlas-src-kyc-portal-002',
                typeName: 'rdbms_table',
                uniqueAttributes: {
                  qualifiedName:
                    'onboarding_edge.kyc_identity_Applications@mumbai_sovereign_dpdpa_cluster',
                },
              },
            ],
            outputs: [
              {
                guid: 'atlas-sink-pg-ledger-201',
                typeName: 'rdbms_table',
                uniqueAttributes: {
                  qualifiedName: 'core_banking.governed_loan_ledger@mumbai_sovereign_dpdpa_cluster',
                },
              },
              {
                guid: 'atlas-sink-iceberg-lake-202',
                typeName: 'iceberg_table',
                uniqueAttributes: {
                  qualifiedName:
                    'lakehouse_gold.tokenized_credit_features@mumbai_sovereign_dpdpa_cluster',
                },
              },
            ],
          },
          classifications: [
            { typeName: 'DAMA_DQ_VALIDATED_GATE', propagate: true },
            { typeName: 'DPDPA_SEC_8_5_CRYPTO_SHIELD', propagate: true },
          ],
        },
        {
          guid: 'atlas-proc-triton-llm-102',
          typeName: 'triton_ai_inference_process',
          status: 'ACTIVE',
          createdBy: 'mlops_atlas_hook',
          attributes: {
            qualifiedName: 'triton_credit_risk_llm_scorer@mumbai_sovereign_dpdpa_cluster',
            name: 'Credit Risk Scoring LLM Inference Engine (ISO 42001)',
            description:
              'Automated AI/ML credit underwriting & anomaly scoring model governed under ISO/IEC 42001 AIMS and DPDPA Sec 10 Significant Data Fiduciary controls.',
            owner: 'ai-risk-governance',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'gRPC / Protobuf',
            nistControls: ['RA-3', 'SI-10', 'PM-9', 'AU-6'],
            inputs: [
              {
                guid: 'atlas-src-aa-kafka-001',
                typeName: 'kafka_topic',
                uniqueAttributes: {
                  qualifiedName:
                    'fip.account_aggregator.consent.stream@mumbai_sovereign_dpdpa_cluster',
                },
              },
            ],
            outputs: [
              {
                guid: 'atlas-sink-iceberg-lake-202',
                typeName: 'iceberg_table',
                uniqueAttributes: {
                  qualifiedName:
                    'lakehouse_gold.tokenized_credit_features@mumbai_sovereign_dpdpa_cluster',
                },
              },
              {
                guid: 'atlas-sink-s3-bureau-203',
                typeName: 'aws_s3_v2_directory',
                uniqueAttributes: {
                  qualifiedName:
                    's3://us-east-credit-bureau-tprm/credit_vectors@us_east_cloud',
                },
              },
            ],
          },
          classifications: [
            { typeName: 'ISO_42001_AI_MODEL', propagate: true },
            { typeName: 'DPDPA_SEC_10_SDF_AUDIT', propagate: true },
          ],
        },
        {
          guid: 'atlas-sink-pg-ledger-201',
          typeName: 'rdbms_table',
          status: 'ACTIVE',
          createdBy: 'atlas_rdbms_hook',
          attributes: {
            qualifiedName: 'core_banking.governed_loan_ledger@mumbai_sovereign_dpdpa_cluster',
            name: 'Core Production Loan Ledger (PostgreSQL)',
            description:
              'Primary transactional RDBMS table encrypted with AES-256-GCM + HSM in Mumbai Sovereign Vault.',
            owner: 'core-banking-dba',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            encryptionAtRest: 'AES-256-GCM + HSM',
            retentionPeriod: '7 Years Statutory / Sec 8(7) Auto-Erasure',
            nistControls: ['SC-28', 'AU-9', 'MP-6', 'CP-9'],
          },
          classifications: [
            { typeName: 'RESTRICTED_PII', propagate: false },
            { typeName: 'DAMA_GOLDEN_RECORD', propagate: false },
          ],
        },
        {
          guid: 'atlas-sink-iceberg-lake-202',
          typeName: 'iceberg_table',
          status: 'ACTIVE',
          createdBy: 'spark_atlas_connector',
          attributes: {
            qualifiedName:
              'lakehouse_gold.tokenized_credit_features@mumbai_sovereign_dpdpa_cluster',
            name: 'Apache Iceberg Governed Feature Lakehouse',
            description:
              'Tokenized analytical Iceberg table storing credit vectors and RoPA audit trails.',
            owner: 'lakehouse-platform',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            encryptionAtRest: 'AES-256-GCM + HSM',
            nistControls: ['SC-28', 'AU-9', 'SI-12'],
          },
          classifications: [{ typeName: 'TOKENIZED_ANALYTICS', propagate: false }],
        },
        {
          guid: 'atlas-sink-s3-bureau-203',
          typeName: 'aws_s3_v2_directory',
          status: 'ACTIVE',
          createdBy: 'atlas_aws_s3_bridge',
          attributes: {
            qualifiedName: 's3://us-east-credit-bureau-tprm/credit_vectors@us_east_cloud',
            name: 'External Credit Bureau S3 Egress [TPRM · US]',
            description:
              'Cross-border third-party processor S3 bucket governed under DPDPA Sec 16 & signed Sec 8(2) DPA.',
            owner: 'tprm-partner-ops',
            clusterName: 'us_east_cloud',
            region: 'US',
            encryptionAtRest: 'AES-256-GCM + HSM',
            nistControls: ['SA-9', 'CA-3', 'SC-8', 'SR-3'],
          },
          classifications: [
            { typeName: 'CROSS_BORDER_SEC_16', propagate: false },
            { typeName: 'TPRM_SEC_8_2_DPA', propagate: false },
          ],
        },
        {
          guid: 'atlas-infra-k8s-301',
          typeName: 'k8s_cluster',
          status: 'ACTIVE',
          createdBy: 'atlas_infra_discovery',
          attributes: {
            qualifiedName: 'k8s.mumbai-zero-trust-enclave@mumbai_sovereign_dpdpa_cluster',
            name: 'Mumbai Sovereign K8s & Istio mTLS Mesh',
            description: 'Zero-trust Kubernetes compute & HSM storage enclave in ap-south-1.',
            clusterName: 'mumbai_sovereign_dpdpa_cluster',
            region: 'India (ap-south-1 Mumbai)',
            nistControls: ['SC-7', 'SC-8', 'SC-28'],
          },
          classifications: [{ typeName: 'ZERO_TRUST_ENCLAVE', propagate: false }],
        },
      ],
    },
  },
  {
    id: 'atlas-clinical-fhir',
    name: 'Pediatric Clinical FHIR & DICOM Telemetry Atlas Lineage',
    badge: 'kafka_topic / fs_path → flink_process → hbase_table',
    clusterName: 'aiims_clinical_fhir_cluster',
    description:
      'Healthcare Apache Atlas v2 lineage tracking HL7v2/FHIR R4 pediatric vitals (Minors <18 under DPDPA Sec 9), Apache Flink PHI De-identification, and HBase Clinical EHR storage.',
    payload: {
      entities: [
        {
          guid: 'atlas-med-src-001',
          typeName: 'kafka_topic',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'hl7.fhir.pediatric_vitals.stream@aiims_clinical_fhir_cluster',
            name: 'Pediatric ICU HL7/FHIR Vitals Topic (Minors <18)',
            description: 'Real-time pediatric patient telemetry requiring Sec 9 Verifiable Parental Consent.',
            clusterName: 'aiims_clinical_fhir_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'Kafka TLS / Avro',
            lawfulBasis: 'Consent (Sec 6)',
          },
          classifications: [
            { typeName: 'PHI_RESTRICTED', propagate: true },
            { typeName: 'DPDPA_SEC_9_CHILD_DATA', propagate: true },
          ],
        },
        {
          guid: 'atlas-med-src-002',
          typeName: 'fs_path',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'dicom://modality-edge-gateway/ct_mri_scans@aiims_clinical_fhir_cluster',
            name: 'DICOM Imaging Modality Ingress Gateway',
            description: 'High-resolution diagnostic imaging ingress path over mTLS 1.3.',
            clusterName: 'aiims_clinical_fhir_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'mTLS 1.3 / REST',
          },
          classifications: [{ typeName: 'PHI_RESTRICTED', propagate: true }],
        },
        {
          guid: 'atlas-med-proc-101',
          typeName: 'flink_process',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'flink_fhir_r4_deidentifier_gate@aiims_clinical_fhir_cluster',
            name: 'Apache Flink HL7-to-FHIR R4 & Sec 9 Parental Consent Gate',
            description:
              'Stateful Flink streaming job validating FHIR R4 schemas, verifying Sec 9 parental consent, and stripping direct PHI identifiers.',
            clusterName: 'aiims_clinical_fhir_cluster',
            region: 'India (ap-south-1 Mumbai)',
            inputs: [
              {
                guid: 'atlas-med-src-001',
                typeName: 'kafka_topic',
                uniqueAttributes: {
                  qualifiedName: 'hl7.fhir.pediatric_vitals.stream@aiims_clinical_fhir_cluster',
                },
              },
              {
                guid: 'atlas-med-src-002',
                typeName: 'fs_path',
                uniqueAttributes: {
                  qualifiedName:
                    'dicom://modality-edge-gateway/ct_mri_scans@aiims_clinical_fhir_cluster',
                },
              },
            ],
            outputs: [
              {
                guid: 'atlas-med-sink-201',
                typeName: 'hbase_table',
                uniqueAttributes: {
                  qualifiedName: 'clinical_ehr:fhir_patient_golden_repo@aiims_clinical_fhir_cluster',
                },
              },
              {
                guid: 'atlas-med-sink-202',
                typeName: 'aws_s3_v2_directory',
                uniqueAttributes: {
                  qualifiedName:
                    's3://sovereign-health-research-lake/deidentified_pediatric_cohort@aiims_clinical_fhir_cluster',
                },
              },
            ],
          },
          classifications: [
            { typeName: 'HIPAA_SAFE_HARBOR', propagate: true },
            { typeName: 'DPDPA_SEC_9_PARENTAL_CONSENT_GATE', propagate: true },
          ],
        },
        {
          guid: 'atlas-med-sink-201',
          typeName: 'hbase_table',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'clinical_ehr:fhir_patient_golden_repo@aiims_clinical_fhir_cluster',
            name: 'Apache HBase Clinical FHIR Golden Repository',
            description: 'Sovereign encrypted clinical EHR store on air-gapped health enclave.',
            clusterName: 'aiims_clinical_fhir_cluster',
            region: 'India (ap-south-1 Mumbai)',
            encryptionAtRest: 'AES-256-GCM + HSM',
          },
          classifications: [{ typeName: 'PHI_RESTRICTED', propagate: false }],
        },
        {
          guid: 'atlas-med-sink-202',
          typeName: 'aws_s3_v2_directory',
          status: 'ACTIVE',
          attributes: {
            qualifiedName:
              's3://sovereign-health-research-lake/deidentified_pediatric_cohort@aiims_clinical_fhir_cluster',
            name: 'Sovereign Health Analytics Data Lake (S3)',
            description: 'De-identified clinical research cohort storage with zero child behavioral tracking.',
            clusterName: 'aiims_clinical_fhir_cluster',
            region: 'India (ap-south-1 Mumbai)',
            encryptionAtRest: 'AES-256-GCM + HSM',
          },
          classifications: [{ typeName: 'DEIDENTIFIED_CLINICAL_COHORT', propagate: false }],
        },
      ],
    },
  },
  {
    id: 'atlas-global-retail',
    name: 'Global Omni-Channel Retail Hive, Sqoop & dbt RoPA Lineage',
    badge: 'kafka_topic / rdbms_table → hive_process / dbt → hive_table',
    clusterName: 'global_omnichannel_atlas_cluster',
    description:
      'High-volume omni-channel retail Apache Atlas topology mapping POS ISO-8583 checkout streams, SAP ERP RDBMS tables, Hive PCI-DSS PAN Tokenization, and EU/US cross-border loyalty warehouses.',
    payload: {
      entities: [
        {
          guid: 'atlas-ret-src-001',
          typeName: 'kafka_topic',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'pos.iso8583.checkout.events@global_omnichannel_atlas_cluster',
            name: 'POS Payment Terminal Kafka Stream',
            description: 'Real-time omni-channel POS checkout events (4.2M transactions/day).',
            clusterName: 'global_omnichannel_atlas_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'Kafka TLS / Avro',
          },
          classifications: [
            { typeName: 'PCI_DSS_CDE', propagate: true },
            { typeName: 'RESTRICTED_PII', propagate: true },
          ],
        },
        {
          guid: 'atlas-ret-src-002',
          typeName: 'rdbms_table',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'sap_erp.customer_orders_master@global_omnichannel_atlas_cluster',
            name: 'SAP ERP Customer Orders Master Table',
            description: 'Enterprise order management source replicated via Debezium CDC.',
            clusterName: 'global_omnichannel_atlas_cluster',
            region: 'India (ap-south-1 Mumbai)',
            protocol: 'mTLS 1.3 / REST',
          },
          classifications: [{ typeName: 'CONFIDENTIAL_PII', propagate: true }],
        },
        {
          guid: 'atlas-ret-proc-101',
          typeName: 'hive_process',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 'hive_pci_pan_tokenizer_and_ropa_etl@global_omnichannel_atlas_cluster',
            name: 'Apache Hive PCI-DSS PAN Masking & RoPA Transformation',
            description:
              'Distributed Hive & dbt transformation masking payment card numbers and reconciling global customer loyalty vectors.',
            clusterName: 'global_omnichannel_atlas_cluster',
            region: 'India (ap-south-1 Mumbai)',
            inputs: [
              {
                guid: 'atlas-ret-src-001',
                typeName: 'kafka_topic',
                uniqueAttributes: {
                  qualifiedName: 'pos.iso8583.checkout.events@global_omnichannel_atlas_cluster',
                },
              },
              {
                guid: 'atlas-ret-src-002',
                typeName: 'rdbms_table',
                uniqueAttributes: {
                  qualifiedName: 'sap_erp.customer_orders_master@global_omnichannel_atlas_cluster',
                },
              },
            ],
            outputs: [
              {
                guid: 'atlas-ret-sink-201',
                typeName: 'hive_table',
                uniqueAttributes: {
                  qualifiedName:
                    'retail_gold_dw.omni_channel_order_ledger@global_omnichannel_atlas_cluster',
                },
              },
              {
                guid: 'atlas-ret-sink-202',
                typeName: 'aws_s3_v2_directory',
                uniqueAttributes: {
                  qualifiedName:
                    's3://eu-frankfurt-crm-processor/loyalty_replicas@eu_central_cloud',
                },
              },
            ],
          },
          classifications: [
            { typeName: 'PCI_DSS_TOKENIZER', propagate: true },
            { typeName: 'GDPR_DPDPA_ROPA_AUDITED', propagate: true },
          ],
        },
        {
          guid: 'atlas-ret-sink-201',
          typeName: 'hive_table',
          status: 'ACTIVE',
          attributes: {
            qualifiedName:
              'retail_gold_dw.omni_channel_order_ledger@global_omnichannel_atlas_cluster',
            name: 'Apache Hive Gold Omni-Channel Order Warehouse',
            description: 'Curated DAMA-verified enterprise order warehouse table.',
            clusterName: 'global_omnichannel_atlas_cluster',
            region: 'India (ap-south-1 Mumbai)',
            encryptionAtRest: 'AES-256-GCM + HSM',
          },
          classifications: [{ typeName: 'DAMA_GOLD_VERIFIED', propagate: false }],
        },
        {
          guid: 'atlas-ret-sink-202',
          typeName: 'aws_s3_v2_directory',
          status: 'ACTIVE',
          attributes: {
            qualifiedName: 's3://eu-frankfurt-crm-processor/loyalty_replicas@eu_central_cloud',
            name: 'EU Frankfurt Loyalty CRM Processor Lake [TPRM · EU]',
            description:
              'Cross-border EU Frankfurt S3 analytical sink governed under DPDPA Sec 16 & GDPR Art 30.',
            clusterName: 'eu_central_cloud',
            region: 'EU',
            encryptionAtRest: 'AES-256-GCM + HSM',
          },
          classifications: [
            { typeName: 'CROSS_BORDER_SEC_16', propagate: false },
            { typeName: 'GDPR_ART_30_ROPA', propagate: false },
          ],
        },
      ],
    },
  },
];

/**
 * Normalize raw JSON input (which may be `AtlasEntitiesWithExtInfo`, `AtlasLineageInfo`,
 * `AtlasHookNotification`, or a raw `AtlasEntity[]` array) into a unified list of `AtlasEntity`
 * and explicit `AtlasLineageRelation` items.
 */
export function normalizeApacheAtlasInput(rawInput: unknown): {
  entities: AtlasEntity[];
  relations: AtlasLineageRelation[];
} {
  if (!rawInput || typeof rawInput !== 'object') {
    throw new Error('Invalid Apache Atlas payload: expected a JSON object or array.');
  }

  // Case 1: Array of AtlasEntity
  if (Array.isArray(rawInput)) {
    return {
      entities: rawInput as AtlasEntity[],
      relations: [],
    };
  }

  const obj = rawInput as Record<string, any>;

  // Case 2: Kafka ATLAS_HOOK notification message (`{ message: { entities: { entities: [...] } } }`)
  if (obj.message && obj.message.entities && Array.isArray(obj.message.entities.entities)) {
    const ext = obj.message.entities as AtlasEntitiesWithExtInfo;
    const referred = ext.referredEntities ? Object.values(ext.referredEntities) : [];
    return {
      entities: [...ext.entities, ...referred],
      relations: [],
    };
  }

  // Case 3: Standard `AtlasEntitiesWithExtInfo` or Basic Search Result (`{ entities: [...] }`)
  if (Array.isArray(obj.entities)) {
    const referred =
      obj.referredEntities && typeof obj.referredEntities === 'object'
        ? (Object.values(obj.referredEntities) as AtlasEntity[])
        : [];
    const normalizedEntities: AtlasEntity[] = [...obj.entities, ...referred].map((ent: any, idx) => ({
      guid: ent.guid || `atlas-guid-${idx + 1}`,
      typeName: ent.typeName || 'DataSet',
      status: ent.status || 'ACTIVE',
      attributes: {
        qualifiedName:
          ent.attributes?.qualifiedName ||
          ent.displayText ||
          ent.attributes?.name ||
          `entity_${idx + 1}@atlas`,
        name:
          ent.attributes?.name ||
          ent.displayText ||
          ent.attributes?.qualifiedName ||
          `Atlas Entity ${idx + 1}`,
        description: ent.attributes?.description || '',
        clusterName: ent.attributes?.clusterName || 'apache_atlas_cluster',
        region: ent.attributes?.region,
        protocol: ent.attributes?.protocol,
        encryptionAtRest: ent.attributes?.encryptionAtRest,
        inputs: ent.attributes?.inputs || ent.relationshipAttributes?.inputs || [],
        outputs: ent.attributes?.outputs || ent.relationshipAttributes?.outputs || [],
        ...ent.attributes,
      },
      classifications: Array.isArray(ent.classifications)
        ? ent.classifications
        : Array.isArray(ent.classificationNames)
        ? ent.classificationNames.map((c: string) => ({ typeName: c, propagate: true }))
        : [],
      meanings: ent.meanings || ent.relationshipAttributes?.meanings || [],
    }));

    return {
      entities: normalizedEntities,
      relations: Array.isArray(obj.relations) ? obj.relations : [],
    };
  }

  // Case 4: `AtlasLineageInfo` (`/api/atlas/v2/lineage/{guid}`) with `guidEntityMap` and `relations`
  if (obj.guidEntityMap && typeof obj.guidEntityMap === 'object') {
    const mapEntries = Object.values(obj.guidEntityMap) as any[];
    const relations: AtlasLineageRelation[] = Array.isArray(obj.relations) ? obj.relations : [];
    const entities: AtlasEntity[] = mapEntries.map((header, idx) => ({
      guid: header.guid || `atlas-lineage-${idx + 1}`,
      typeName: header.typeName || 'DataSet',
      status: header.status || 'ACTIVE',
      attributes: {
        qualifiedName:
          header.qualifiedName ||
          header.attributes?.qualifiedName ||
          `${header.displayText || header.guid}@atlas`,
        name: header.displayText || header.attributes?.name || header.guid,
        description: header.attributes?.description || `Ingested from Apache Atlas Lineage API`,
        clusterName: header.attributes?.clusterName || 'apache_atlas_cluster',
      },
      classifications: Array.isArray(header.classificationNames)
        ? header.classificationNames.map((c: string) => ({ typeName: c, propagate: true }))
        : [],
    }));

    return { entities, relations };
  }

  // Case 5: Single `AtlasEntity` (`{ entity: { ... } }` or direct `{ guid, typeName, attributes }`)
  if (obj.entity && typeof obj.entity === 'object') {
    const referred =
      obj.referredEntities && typeof obj.referredEntities === 'object'
        ? (Object.values(obj.referredEntities) as AtlasEntity[])
        : [];
    return {
      entities: [obj.entity as AtlasEntity, ...referred],
      relations: [],
    };
  }

  if (obj.typeName && obj.attributes) {
    return {
      entities: [obj as AtlasEntity],
      relations: [],
    };
  }

  throw new Error(
    'Unrecognized Apache Atlas JSON structure. Provide AtlasEntitiesWithExtInfo, AtlasLineageInfo, or ATLAS_HOOK JSON.'
  );
}

/**
 * Ingest an Apache Atlas v2 payload directly into PentaFlow's 10-Dimension Ingestion Channel,
 * Canonical Self-Describing AST (`PentaNodeData[]` & `PentaEdgeData[]`), and 5-Layer `AssessmentInputPayload`.
 */
export function ingestApacheAtlasPayloadToPentaFlow(
  rawAtlasInput: unknown,
  currentPayload: AssessmentInputPayload,
  overrideSystemName?: string
): {
  payload: AssessmentInputPayload;
  report: ApacheAtlasIngestionReport;
} {
  const { entities, relations } = normalizeApacheAtlasInput(rawAtlasInput);
  if (entities.length === 0) {
    throw new Error('Apache Atlas payload contains 0 entities to ingest.');
  }

  const baseChannel = deriveIngestionChannelFromPayload(currentPayload);

  // Build lookup maps by guid and qualifiedName
  const entityByGuid = new Map<string, AtlasEntity>();
  const entityByQualifiedName = new Map<string, AtlasEntity>();

  entities.forEach((ent) => {
    entityByGuid.set(ent.guid, ent);
    if (ent.attributes?.qualifiedName) {
      entityByQualifiedName.set(ent.attributes.qualifiedName, ent);
    }
  });

  // Track which DataSet entities are referenced as Process inputs vs Process outputs
  const inputDatasetGuids = new Set<string>();
  const outputDatasetGuids = new Set<string>();
  const synthesizedRelations: { fromGuid: string; toGuid: string }[] = [];

  const resolveObjectIdGuid = (ref: AtlasObjectId): string | null => {
    if (ref.guid && entityByGuid.has(ref.guid)) return ref.guid;
    const qn = ref.uniqueAttributes?.qualifiedName;
    if (qn && entityByQualifiedName.has(qn)) {
      return entityByQualifiedName.get(qn)!.guid;
    }
    return ref.guid || null;
  };

  entities.forEach((ent) => {
    const superType = resolveAtlasSuperType(ent.typeName);
    if (superType === 'Process') {
      const inputs = ent.attributes?.inputs || ent.relationshipAttributes?.inputs || [];
      const outputs = ent.attributes?.outputs || ent.relationshipAttributes?.outputs || [];

      inputs.forEach((inp) => {
        const g = resolveObjectIdGuid(inp);
        if (g) {
          inputDatasetGuids.add(g);
          synthesizedRelations.push({ fromGuid: g, toGuid: ent.guid });
        }
      });

      outputs.forEach((out) => {
        const g = resolveObjectIdGuid(out);
        if (g) {
          outputDatasetGuids.add(g);
          synthesizedRelations.push({ fromGuid: ent.guid, toGuid: g });
        }
      });
    }
  });

  // Also incorporate explicit `AtlasLineageRelation` edges from `/api/atlas/v2/lineage/{guid}`
  relations.forEach((rel) => {
    synthesizedRelations.push({
      fromGuid: rel.fromEntityId,
      toGuid: rel.toEntityId,
    });
    const fromEnt = entityByGuid.get(rel.fromEntityId);
    const toEnt = entityByGuid.get(rel.toEntityId);
    if (fromEnt && resolveAtlasSuperType(fromEnt.typeName) === 'DataSet') {
      inputDatasetGuids.add(fromEnt.guid);
    }
    if (toEnt && resolveAtlasSuperType(toEnt.typeName) === 'DataSet') {
      outputDatasetGuids.add(toEnt.guid);
    }
  });

  // Classify each entity into PentaFlow's 5-Layer Taxonomy (`source`, `operation`, `sink`, `infra`, `perimeter`)
  const sourceEntities: AtlasEntity[] = [];
  const processEntities: AtlasEntity[] = [];
  const sinkEntities: AtlasEntity[] = [];
  const infraEntities: AtlasEntity[] = [];

  const allClassifications = new Set<string>();
  const allGlossaryTerms = new Set<string>();
  const allClusters = new Set<string>();
  const allJurisdictions = new Set<string>(['IN']);

  const resolvedReportItems: ApacheAtlasIngestionReport['resolvedEntities'] = [];

  entities.forEach((ent) => {
    const superType = resolveAtlasSuperType(ent.typeName);
    const clsNames = (ent.classifications || []).map((c) => c.typeName);
    clsNames.forEach((c) => allClassifications.add(c));

    (ent.meanings || []).forEach((m) => {
      if (m.displayText) allGlossaryTerms.add(m.displayText);
    });

    if (ent.attributes?.clusterName) {
      allClusters.add(String(ent.attributes.clusterName));
    }

    const regionStr = `${ent.attributes?.region || ''} ${ent.attributes?.qualifiedName || ''}`;
    if (/us-east|us-west|\bus\b/i.test(regionStr)) allJurisdictions.add('US');
    if (/eu-central|frankfurt|\beu\b|gdpr/i.test(regionStr)) allJurisdictions.add('EU');
    if (/ap-southeast|singapore|\bsg\b/i.test(regionStr)) allJurisdictions.add('SG');

    let pentaLayer: 'source' | 'operation' | 'sink' | 'infra' | 'perimeter' = 'source';

    if (superType === 'Process') {
      processEntities.push(ent);
      pentaLayer = 'operation';
    } else if (superType === 'Infrastructure') {
      infraEntities.push(ent);
      pentaLayer = /dmz|edge|perimeter|waf/i.test(ent.attributes.name) ? 'perimeter' : 'infra';
    } else {
      // DataSet: determine if Source (L1) or Sink (L3)
      const isExplicitOutputOnly =
        outputDatasetGuids.has(ent.guid) && !inputDatasetGuids.has(ent.guid);
      const isExplicitInput = inputDatasetGuids.has(ent.guid);
      const typeLower = ent.typeName.toLowerCase();
      const nameLower = `${ent.attributes.name} ${ent.attributes.qualifiedName}`.toLowerCase();

      if (isExplicitInput) {
        sourceEntities.push(ent);
        pentaLayer = 'source';
      } else if (isExplicitOutputOnly) {
        sinkEntities.push(ent);
        pentaLayer = 'sink';
      } else if (
        typeLower.includes('kafka') ||
        typeLower.includes('jms') ||
        nameLower.includes('ingress') ||
        nameLower.includes('portal') ||
        nameLower.includes('stream') ||
        nameLower.includes('source')
      ) {
        sourceEntities.push(ent);
        pentaLayer = 'source';
      } else {
        sinkEntities.push(ent);
        pentaLayer = 'sink';
      }
    }

    const inputs = ent.attributes?.inputs || ent.relationshipAttributes?.inputs || [];
    const outputs = ent.attributes?.outputs || ent.relationshipAttributes?.outputs || [];

    resolvedReportItems.push({
      guid: ent.guid,
      name: ent.attributes.name,
      qualifiedName: ent.attributes.qualifiedName,
      typeName: ent.typeName,
      superType,
      pentaLayer,
      classifications: clsNames,
      inputsCount: inputs.length,
      outputsCount: outputs.length,
    });
  });

  // Ensure at least 1 source, 1 operation, and 1 sink so the 5-layer graph is complete
  if (sourceEntities.length === 0 && sinkEntities.length > 1) {
    const promoted = sinkEntities.shift()!;
    sourceEntities.push(promoted);
  }
  if (processEntities.length === 0) {
    processEntities.push({
      guid: 'atlas-synth-process-01',
      typeName: 'spark_process',
      status: 'ACTIVE',
      attributes: {
        qualifiedName: 'atlas_lineage_governance_processor@apache_atlas',
        name: 'Apache Atlas Lineage & PII Tokenization Gate',
        description: 'Synthesized Apache Atlas governance & schema validation process.',
        clusterName: Array.from(allClusters)[0] || 'apache_atlas_cluster',
      },
      classifications: [{ typeName: 'DAMA_DQ_VALIDATED_GATE', propagate: true }],
    });
  }

  // Detect regulatory triggers from Apache Atlas classifications & attributes
  const allClsText = Array.from(allClassifications).join(' ').toUpperCase();
  const allEntityText = entities
    .map((e) => `${e.typeName} ${e.attributes.name} ${e.attributes.description || ''}`)
    .join(' ');

  const processesChildData =
    /CHILD|MINOR|PEDIATRIC|SEC_9|SEC9/i.test(allClsText) ||
    /minor|child|<18|pediatric/i.test(allEntityText);

  const usesAiMlModels =
    /AI|LLM|ML|ISO_42001|TRITON|INFERENCE/i.test(allClsText) ||
    /llm|inference|ai\b|ml\b|triton|scoring/i.test(allEntityText);

  const hasCrossBorder =
    allJurisdictions.size > 1 ||
    /CROSS_BORDER|SEC_16|GDPR|US_EAST|EU_CENTRAL/i.test(allClsText);

  const isHealth = /PHI|HIPAA|FHIR|HL7|CLINICAL|DICOM/i.test(`${allClsText} ${allEntityText}`);
  const isFintech = /FINTECH|AA_VECTORS|KYC|AADHAAR|PAN|LOAN|CREDIT/i.test(
    `${allClsText} ${allEntityText}`
  );
  const isRetail = /PCI_DSS|POS|RETAIL|OMNI|ORDERS|LOYALTY/i.test(
    `${allClsText} ${allEntityText}`
  );

  const sector: IngestionChannelData['contextOfProcessing']['sector'] = isHealth
    ? 'SEC_HEALTH'
    : isFintech
    ? 'SEC_FINTECH'
    : isRetail
    ? 'SEC_RETAIL'
    : 'SEC_TECH';

  // Map Trusted Apps & Data Sources Register (Dimension 8)
  const trustedAppsAndSources: TrustedAppDataSource[] = [];
  sourceEntities.forEach((src, idx) => {
    const cls = (src.classifications || []).map((c) => c.typeName).join(', ');
    trustedAppsAndSources.push({
      id: `ATLAS-SRC-0${idx + 1}`,
      name: `${src.attributes.name} [${src.typeName}]`,
      category: /rdbms|postgres|db|hive|hbase/i.test(src.typeName) ? 'Core DB' : 'Web/Mobile App',
      risk: /RESTRICTED|PII|PHI|PCI/i.test(cls) ? 'HIGH' : 'MEDIUM',
      piiTypes: cls || 'Apache Atlas Governed Dataset Attributes',
      trusted: !/external|partner|tprm/i.test(src.attributes.qualifiedName),
      protocol: String(src.attributes.protocol || (src.typeName === 'kafka_topic' ? 'Kafka TLS / Avro' : 'mTLS 1.3 / REST')),
      location: String(src.attributes.region || 'India (ap-south-1 Mumbai)'),
    });
  });

  sinkEntities.forEach((snk) => {
    const cls = (snk.classifications || []).map((c) => c.typeName).join(', ');
    trustedAppsAndSources.push({
      id: `ATLAS-SNK-0${trustedAppsAndSources.length + 1}`,
      name: `${snk.attributes.name} [${snk.typeName}]`,
      category: /s3|iceberg|lake|hive/i.test(snk.typeName) ? 'Cloud Lake' : 'Core DB',
      risk: 'HIGH',
      piiTypes: cls || 'Tokenized & Governed Sink Records',
      trusted: !/tprm|external|bureau/i.test(snk.attributes.qualifiedName),
      protocol: 'TLS 1.3 / JDBC / S3 KMS',
      location: String(snk.attributes.region || 'India (ap-south-1 Mumbai)'),
    });
  });

  // Map Third-Party Processors (Dimension 9)
  const processors: ThirdPartyProcessorEntry[] = [];
  sinkEntities.forEach((snk, idx) => {
    const qn = `${snk.attributes.name} ${snk.attributes.qualifiedName}`;
    const cls = (snk.classifications || []).map((c) => c.typeName).join(' ');
    if (/tprm|external|bureau|processor|cross_border|us_east|eu_central/i.test(`${qn} ${cls}`)) {
      processors.push({
        id: `ATLAS-TPRM-0${idx + 1}`,
        name: snk.attributes.name,
        role: 'Data Processor',
        purpose: snk.attributes.description || 'Apache Atlas tracked external sink processor',
        contractStatus: 'Signed Sec 8(2) DPA',
        destinationCountry:
          snk.attributes.region && snk.attributes.region !== 'India (ap-south-1 Mumbai)'
            ? String(snk.attributes.region).slice(0, 2).toUpperCase()
            : hasCrossBorder
            ? 'US'
            : 'IN',
      });
    }
  });

  if (processors.length === 0) {
    processors.push({
      id: 'ATLAS-TPRM-01',
      name: 'Apache Atlas Ranger & SIEM Audit Sink',
      role: 'Data Processor',
      purpose: 'Open metadata classification propagation & Ranger access audit logging',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: 'IN',
    });
  }

  const clusterList =
    allClusters.size > 0
      ? Array.from(allClusters).map((c) => `Apache Atlas Cluster (${c})`)
      : ['Apache Atlas Metadata Cluster (ap-south-1)'];

  infraEntities.forEach((inf) => {
    if (!clusterList.includes(inf.attributes.name)) {
      clusterList.push(`${inf.attributes.name} [${inf.typeName}]`);
    }
  });

  const ingressLabels = sourceEntities.map((s) => `${s.attributes.name} (${s.typeName})`);
  const operationLabels = processEntities.map((p) => `${p.attributes.name} (${p.typeName})`);
  const repositoryLabels = sinkEntities.map((k) => `${k.attributes.name} (${k.typeName})`);

  const aiProcess = processEntities.find((p) =>
    /ai|llm|triton|inference|model|scoring/i.test(`${p.typeName} ${p.attributes.name}`)
  );

  const updatedChannel: IngestionChannelData = {
    ...baseChannel,
    rawContextNarrative: `Apache Atlas v2 Ingested Topology (${
      Array.from(allClusters).join(', ') || 'enterprise_atlas'
    }): Ingests ${ingressLabels.join(', ')}, executes lineage processes [${operationLabels.join(
      ', '
    )}], and persists governed outputs into [${repositoryLabels.join(
      ', '
    )}] with propagated classifications [${
      Array.from(allClassifications).join(', ') || 'DAMA_GOVERNED'
    }].`,
    contextOfProcessing: {
      businessPurpose: `Apache Atlas Governed Data Lineage & Open Metadata Pipeline (${
        overrideSystemName || currentPayload.metadata?.systemName || 'Enterprise Atlas Topology'
      })`,
      sector,
      entityScope: usesAiMlModels ? 'AI_Launch' : 'Enterprise_Process',
      lawfulBasis: 'Consent (Sec 6)',
      dataPrincipalCohort: processesChildData
        ? ['Adult Consumers', 'Children / Minors (<18)']
        : ['Adult Consumers', 'Enterprise Data Principals'],
      processesChildData,
    },
    dataUsage: {
      processingActivities: operationLabels,
      usesAiMlModels,
      aiModelDetails: aiProcess
        ? `${aiProcess.attributes.name} [${aiProcess.typeName}]`
        : usesAiMlModels
        ? 'Apache Atlas Tracked AI/ML Inference Model (ISO 42001)'
        : '',
      automatedDecisioning: usesAiMlModels,
    },
    dataMovement: {
      ingressChannels: ingressLabels,
      transitProtocols: ['Kafka TLS / Avro', 'mTLS 1.3 / REST', 'gRPC / mTLS 1.3'],
      isEncryptedInTransit: true,
      movementCadence: 'Real-time (<150ms)',
    },
    dataStorage: {
      repositories: repositoryLabels,
      encryptionAtRest: 'AES-256-GCM + HSM',
      primaryRegion: 'India (ap-south-1 Mumbai)',
      retentionSchedule: '7 Years Statutory / Apache Atlas Lifecycle Policy (Sec 8(7))',
    },
    dataPrivacy: {
      piiCategories:
        allClassifications.size > 0
          ? Array.from(allClassifications)
          : ['RESTRICTED_PII', 'DPDPA_SEC_6_CONSENT'],
      consentManager: 'Apache Atlas Glossary & Consent Artifact Ledger (Sec 6(7))',
      privacyControls: [
        'Apache Atlas Propagated Classification Tagging',
        'Apache Ranger Policy Enforcement & Field Masking',
        'Schema Registry & DLQ Validation Gate',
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
      hostingClusters: clusterList,
      securityZones: [
        'DMZ Ingress & Kafka Bridge Zone',
        'Apache Atlas & Ranger Zero-Trust Enclave',
        'Encrypted Lakehouse Storage Vault',
      ],
    },
    crossBorderComponent: {
      hasCrossBorderTransfer: hasCrossBorder,
      destinationJurisdictions: Array.from(allJurisdictions),
      foreignCloudRegions: hasCrossBorder
        ? ['Foreign Cloud Region (Apache Atlas Cross-Border Lineage Tracked)']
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
      ropaRecordId: `ROPA-ATLAS-${Date.now().toString().slice(-4)}`,
      estimatedVolume: '3.2M Atlas Lineage Events/day',
      assessedRole:
        usesAiMlModels || processesChildData ? 'Significant Data Fiduciary' : 'Data Fiduciary',
      dpiaMandatory: true,
      dpoSignOffStatus: 'Ready for Sign-Off',
    },
  };

  // Synchronize base payload first
  const syncedPayload = syncIngestionChannelToPayload(updatedChannel, {
    ...currentPayload,
    metadata: {
      systemName:
        overrideSystemName ||
        currentPayload.metadata?.systemName ||
        'Apache Atlas Governed Lineage Flow',
      assessmentId: `atlas-${Date.now()}`,
      environment: 'hybrid-vpc',
      classificationLevel: 'RESTRICTED_PII',
      complianceFrameworks: [
        'Apache Atlas v2 Open Metadata',
        'DPDPA 2023',
        'DAMA-DMBOK2',
        'NIST SP 800-53 Rev 5',
        ...(usesAiMlModels ? ['ISO/IEC 42001 AIMS'] : []),
      ],
      notes: updatedChannel.rawContextNarrative,
    },
  });

  // Refine canonicalAst to preserve exact Apache Atlas GUIDs, qualifiedNames, classifications, and lineage edges
  const guidToAstNodeId = new Map<string, string>();
  const customAstNodes: PentaNodeData[] = [];
  const customAstEdges: PentaEdgeData[] = [];

  // 1. Enclave / Infrastructure AST Nodes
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
        itArchitectureLabel: `[Apache Atlas Enclave] ${zn}`,
        itTechnology: clusterList[idx % clusterList.length] || 'Apache Atlas + Ranger Mesh',
        regulatoryImpactLabel: `${zn} [DPDPA Sec 8(5) · Atlas Ranger Policy]`,
        statutoryMandate: 'DPDPA Sec 8(5) & Apache Ranger Guard',
      },
    });
  });

  // 2. Source DataSet AST Nodes
  sourceEntities.forEach((src, idx) => {
    const nodeId = `src-${idx + 1}`;
    guidToAstNodeId.set(src.guid, nodeId);
    const label = `${src.attributes.name} (${src.typeName})`;
    const clsList = (src.classifications || []).map((c) => c.typeName);

    customAstNodes.push({
      id: nodeId,
      label,
      layer: 'source',
      trustZone: 'dmz',
      cryptoAtRest: 'AES-256-GCM',
      dataContract: {
        schemaType: src.typeName.includes('kafka') ? 'Avro' : 'JSON_SCHEMA',
        version: 'atlas-v2',
        rawContract: {
          atlasGuid: src.guid,
          atlasTypeName: src.typeName,
          qualifiedName: src.attributes.qualifiedName,
          classifications: clsList,
        },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: false,
        destinationRegion: String(src.attributes.region || 'India (ap-south-1 Mumbai)'),
        dpaStatus: 'Signed',
      },
      nistControls: (src.attributes.nistControls as string[]) || ['AC-3', 'IA-2', 'SC-8', 'SI-10'],
      perspectiveLenses: {
        dataFlowLabel: label,
        itArchitectureLabel: `[Atlas ${src.typeName}] ${src.attributes.name}`,
        itTechnology: `GUID: ${src.guid} · ${src.attributes.qualifiedName}`,
        regulatoryImpactLabel: `[${clsList.slice(0, 2).join(' · ') || 'Sec 6 Ingress'}] ${
          src.attributes.name
        }`,
        statutoryMandate: processesChildData
          ? 'DPDPA Sec 6 & Sec 9 (Minor)'
          : 'DPDPA Sec 5 & Sec 6 Lawful Ingress',
      },
    });
  });

  // 3. Process AST Nodes
  processEntities.forEach((proc, idx) => {
    const nodeId = `op-${idx + 1}`;
    guidToAstNodeId.set(proc.guid, nodeId);
    const label = `${proc.attributes.name} (${proc.typeName})`;
    const clsList = (proc.classifications || []).map((c) => c.typeName);
    const isAi = /ai|llm|triton|inference|scoring/i.test(`${proc.typeName} ${proc.attributes.name}`);

    customAstNodes.push({
      id: nodeId,
      label,
      layer: 'operation',
      trustZone: 'app_mesh',
      cryptoAtRest: 'FIPS-140-3',
      dataContract: {
        schemaType: isAi ? 'Protobuf' : 'Avro',
        version: 'atlas-v2',
        rawContract: {
          atlasGuid: proc.guid,
          atlasTypeName: proc.typeName,
          qualifiedName: proc.attributes.qualifiedName,
          classifications: clsList,
        },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: false,
        destinationRegion: String(proc.attributes.region || 'India (ap-south-1 Mumbai)'),
        dpaStatus: 'Signed',
      },
      nistControls: (proc.attributes.nistControls as string[]) || [
        'SI-10',
        'SC-28',
        'PT-2',
        'AU-2',
      ],
      perspectiveLenses: {
        dataFlowLabel: label,
        itArchitectureLabel: `[Atlas ${proc.typeName}] ${proc.attributes.name}`,
        itTechnology: `GUID: ${proc.guid} · ${proc.attributes.qualifiedName}`,
        regulatoryImpactLabel: `[${clsList.slice(0, 2).join(' · ') || 'Sec 8(5) Process'}] ${
          proc.attributes.name
        }`,
        statutoryMandate: isAi
          ? 'DPDPA Sec 10 SDF / ISO 42001'
          : 'DPDPA Sec 8(5) Safeguard & DAMA Gate',
      },
    });
  });

  // 4. Sink DataSet AST Nodes
  sinkEntities.forEach((snk, idx) => {
    const nodeId = `child-${idx + 1}`;
    guidToAstNodeId.set(snk.guid, nodeId);
    const label = `${snk.attributes.name} (${snk.typeName})`;
    const clsList = (snk.classifications || []).map((c) => c.typeName);
    const isCrossBorderSink = /us|eu|sg|cross_border|foreign/i.test(
      `${snk.attributes.region || ''} ${snk.attributes.qualifiedName} ${clsList.join(' ')}`
    );

    customAstNodes.push({
      id: nodeId,
      label,
      layer: 'sink',
      trustZone: isCrossBorderSink ? 'third_party' : 'vault',
      cryptoAtRest: 'FIPS-140-3',
      dataContract: {
        schemaType: 'Avro',
        version: 'atlas-v2',
        rawContract: {
          atlasGuid: snk.guid,
          atlasTypeName: snk.typeName,
          qualifiedName: snk.attributes.qualifiedName,
          classifications: clsList,
        },
      },
      dpdpaProfile: {
        lawfulBasis: 'Sec_6_Consent',
        isCrossBorder: isCrossBorderSink,
        destinationRegion: String(snk.attributes.region || 'India (ap-south-1 Mumbai)'),
        dpaStatus: 'Signed',
      },
      nistControls: (snk.attributes.nistControls as string[]) || [
        'SC-28',
        'AU-9',
        'MP-6',
        'CA-3',
      ],
      perspectiveLenses: {
        dataFlowLabel: label,
        itArchitectureLabel: `[Atlas ${snk.typeName}] ${snk.attributes.name}`,
        itTechnology: `GUID: ${snk.guid} · ${snk.attributes.qualifiedName}`,
        regulatoryImpactLabel: `[${clsList.slice(0, 2).join(' · ') || 'Sec 8(5) Vault'}] ${
          snk.attributes.name
        }`,
        statutoryMandate: isCrossBorderSink
          ? 'DPDPA Sec 16 Cross-Border & Sec 8(2) DPA'
          : 'DPDPA Sec 8(5) & Sec 8(7) Storage',
      },
    });
  });

  // 5. Build Canonical Lineage Edges from Apache Atlas `inputs` / `outputs` and `relations`
  const addedEdgePairs = new Set<string>();
  synthesizedRelations.forEach((rel, idx) => {
    const sourceNodeId = guidToAstNodeId.get(rel.fromGuid);
    const targetNodeId = guidToAstNodeId.get(rel.toGuid);
    if (sourceNodeId && targetNodeId && sourceNodeId !== targetNodeId) {
      const pairKey = `${sourceNodeId}->${targetNodeId}`;
      if (!addedEdgePairs.has(pairKey)) {
        addedEdgePairs.add(pairKey);
        const targetAst = customAstNodes.find((n) => n.id === targetNodeId);
        const isCross = Boolean(targetAst?.dpdpaProfile?.isCrossBorder);
        customAstEdges.push({
          id: `e-atlas-${idx + 1}`,
          source: sourceNodeId,
          target: targetNodeId,
          protocol: isCross ? 'mTLS 1.3 / Sovereign Atlas Egress' : 'Kafka TLS / Avro (Atlas Hook)',
          encryptionInTransit: 'mTLS-1.3',
          schemaType: 'Avro',
          isCrossBorder: isCross,
          destinationRegion: targetAst?.dpdpaProfile?.destinationRegion || 'India (ap-south-1 Mumbai)',
          nistControls: isCross ? ['SC-8', 'CA-3', 'SA-9'] : ['SC-8', 'SI-10', 'AU-2'],
          slaLatencyMs: 110,
        });
      }
    }
  });

  // If no explicit lineage relations were present in the input JSON, connect Sources -> Processes -> Sinks
  if (customAstEdges.length === 0) {
    const srcIds = customAstNodes.filter((n) => n.layer === 'source').map((n) => n.id);
    const opIds = customAstNodes.filter((n) => n.layer === 'operation').map((n) => n.id);
    const snkIds = customAstNodes.filter((n) => n.layer === 'sink').map((n) => n.id);

    srcIds.forEach((sId, sIdx) => {
      const targetOp = opIds[sIdx % opIds.length];
      if (targetOp) {
        customAstEdges.push({
          id: `e-atlas-src-${sIdx + 1}`,
          source: sId,
          target: targetOp,
          protocol: 'Kafka TLS / Avro (Atlas Hook)',
          encryptionInTransit: 'mTLS-1.3',
          schemaType: 'Avro',
          isCrossBorder: false,
          nistControls: ['SC-8', 'SI-10'],
          slaLatencyMs: 120,
        });
      }
    });

    snkIds.forEach((kId, kIdx) => {
      const sourceOp = opIds[kIdx % opIds.length];
      if (sourceOp) {
        customAstEdges.push({
          id: `e-atlas-snk-${kIdx + 1}`,
          source: sourceOp,
          target: kId,
          protocol: 'mTLS 1.3 / Atlas Lineage',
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

  const report: ApacheAtlasIngestionReport = {
    totalEntities: entities.length,
    sourceDatasets: sourceEntities.length,
    processEntities: processEntities.length,
    sinkDatasets: sinkEntities.length,
    infrastructureEntities: infraEntities.length,
    lineageRelationsCount: customAstEdges.length,
    classificationsExtracted: Array.from(allClassifications),
    glossaryTermsExtracted: Array.from(allGlossaryTerms),
    mappedPentaNodes: customAstNodes.length,
    mappedPentaEdges: customAstEdges.length,
    summary: `Ingested ${entities.length} Apache Atlas entities (${sourceEntities.length} DataSet Sources, ${processEntities.length} Process Operations, ${sinkEntities.length} DataSet Sinks) with ${customAstEdges.length} lineage edges and ${allClassifications.size} classifications.`,
    resolvedEntities: resolvedReportItems,
  };

  return {
    payload: finalPayload,
    report,
  };
}

/**
 * Bi-Directional Exporter: Compile PentaFlow's 5-Layer DFD & 10-Dimension Ingestion Channel
 * into official Apache Atlas v2 JSON payloads (`AtlasEntitiesWithExtInfo`, `AtlasTypesDef`,
 * `AtlasLineageInfo`, and Kafka `ATLAS_HOOK` notification).
 */
export function exportPentaFlowToApacheAtlas(
  payload: AssessmentInputPayload,
  liveNodes: CustomDfdNode[],
  liveEdges: CustomDfdEdge[],
  clusterName = 'pentaflow_sovereign_cluster'
): {
  entitiesWithExtInfo: AtlasEntitiesWithExtInfo;
  typesDef: AtlasTypesDef;
  hookNotification: AtlasHookNotification;
  lineageInfo: AtlasLineageInfo;
} {
  const channel = deriveIngestionChannelFromPayload(payload);
  const cleanCluster = clusterName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'pentaflow_sovereign_cluster';

  const nonGroupNodes = liveNodes.filter((n) => n.type !== 'group');
  const groupNodes = liveNodes.filter((n) => n.type === 'group');

  const nodeIdToGuid = new Map<string, string>();
  const nodeIdToTypeName = new Map<string, string>();
  const nodeIdToQualifiedName = new Map<string, string>();

  const toSlug = (str: string) =>
    str
      .toLowerCase()
      .replace(/\[.*?\]|\(.*?\)/g, '')
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'asset';

  // Assign deterministic Apache Atlas GUIDs and typeNames
  nonGroupNodes.forEach((node, idx) => {
    const guid = `pentaflow-atlas-guid-${idx + 101}-${toSlug(node.id)}`;
    nodeIdToGuid.set(node.id, guid);

    const lbl = node.data.label.toLowerCase();
    let atlasType: AtlasEntityTypeName = 'DataSet';

    if (node.type === 'operationNode' || node.data.category === 'Operations') {
      if (lbl.includes('flink')) atlasType = 'flink_process';
      else if (lbl.includes('hive') || lbl.includes('dbt')) atlasType = 'hive_process';
      else if (lbl.includes('llm') || lbl.includes('ai') || lbl.includes('triton'))
        atlasType = 'triton_ai_inference_process';
      else atlasType = 'spark_process';
    } else if (node.type === 'sourceNode' || node.data.category === 'Source') {
      if (lbl.includes('kafka') || lbl.includes('stream') || lbl.includes('topic'))
        atlasType = 'kafka_topic';
      else if (lbl.includes('dicom') || lbl.includes('sftp') || lbl.includes('path'))
        atlasType = 'fs_path';
      else atlasType = 'rdbms_table';
    } else {
      if (lbl.includes('iceberg')) atlasType = 'iceberg_table';
      else if (lbl.includes('s3') || lbl.includes('lake')) atlasType = 'aws_s3_v2_directory';
      else if (lbl.includes('hbase') || lbl.includes('fhir')) atlasType = 'hbase_table';
      else if (lbl.includes('hive') || lbl.includes('warehouse')) atlasType = 'hive_table';
      else atlasType = 'rdbms_table';
    }

    nodeIdToTypeName.set(node.id, atlasType);
    nodeIdToQualifiedName.set(node.id, `${toSlug(node.data.label)}.${node.id}@${cleanCluster}`);
  });

  const atlasEntities: AtlasEntity[] = [];
  const lineageRelations: AtlasLineageRelation[] = [];
  const guidEntityMap: AtlasLineageInfo['guidEntityMap'] = {};

  // Build DataSet and Process entities with exact `inputs` and `outputs`
  nonGroupNodes.forEach((node) => {
    const guid = nodeIdToGuid.get(node.id)!;
    const typeName = nodeIdToTypeName.get(node.id)!;
    const qualifiedName = nodeIdToQualifiedName.get(node.id)!;
    const superType = resolveAtlasSuperType(typeName);

    const incomingEdges = liveEdges.filter((e) => e.target === node.id);
    const outgoingEdges = liveEdges.filter((e) => e.source === node.id);

    const inputs: AtlasObjectId[] = [];
    const outputs: AtlasObjectId[] = [];

    if (superType === 'Process') {
      incomingEdges.forEach((e) => {
        const srcGuid = nodeIdToGuid.get(e.source);
        const srcType = nodeIdToTypeName.get(e.source);
        const srcQn = nodeIdToQualifiedName.get(e.source);
        if (srcGuid && srcType && srcQn) {
          inputs.push({
            guid: srcGuid,
            typeName: srcType,
            uniqueAttributes: { qualifiedName: srcQn },
          });
          lineageRelations.push({
            fromEntityId: srcGuid,
            toEntityId: guid,
            relationshipType: 'dataset_process_inputs',
          });
        }
      });

      outgoingEdges.forEach((e) => {
        const tgtGuid = nodeIdToGuid.get(e.target);
        const tgtType = nodeIdToTypeName.get(e.target);
        const tgtQn = nodeIdToQualifiedName.get(e.target);
        if (tgtGuid && tgtType && tgtQn) {
          outputs.push({
            guid: tgtGuid,
            typeName: tgtType,
            uniqueAttributes: { qualifiedName: tgtQn },
          });
          lineageRelations.push({
            fromEntityId: guid,
            toEntityId: tgtGuid,
            relationshipType: 'process_dataset_outputs',
          });
        }
      });
    }

    const classifications: AtlasClassification[] = [
      {
        typeName: node.data.metadata?.dataClassification || 'RESTRICTED_PII',
        propagate: true,
      },
      {
        typeName:
          channel.contextOfProcessing.lawfulBasis === 'Consent (Sec 6)'
            ? 'DPDPA_SEC_6_CONSENT'
            : 'DPDPA_SEC_7_LEGITIMATE_USE',
        propagate: true,
      },
    ];

    if (node.data.dataQuality?.score && node.data.dataQuality.score >= 90) {
      classifications.push({ typeName: 'DAMA_DQ_GOLD_VERIFIED', propagate: false });
    }
    if (node.data.pentaAst?.dpdpaProfile?.isCrossBorder) {
      classifications.push({ typeName: 'CROSS_BORDER_SEC_16', propagate: true });
    }

    const entity: AtlasEntity = {
      guid,
      typeName,
      status: 'ACTIVE',
      version: 1,
      createdBy: 'pentaflow_atlas_exporter',
      createTime: Date.now(),
      attributes: {
        qualifiedName,
        name: node.data.label,
        description:
          node.data.description ||
          `Exported from PentaFlow 5-Layer Architecture (${node.data.category})`,
        owner: 'data-governance-steward',
        clusterName: cleanCluster,
        region:
          node.data.metadata?.location ||
          channel.dataStorage.primaryRegion ||
          'India (ap-south-1 Mumbai)',
        protocol: node.data.metadata?.protocol || 'mTLS 1.3 / REST',
        encryptionAtRest:
          node.data.metadata?.encryptionAtRest || channel.dataStorage.encryptionAtRest,
        statutoryMandate:
          node.data.metadata?.statutoryMandate ||
          node.data.pentaAst?.perspectiveLenses?.statutoryMandate ||
          'DPDPA 2023 Sec 8(5)',
        nistControls: node.data.metadata?.nistControls ||
          node.data.pentaAst?.nistControls || ['SC-8', 'SC-28', 'SI-10'],
        ...(superType === 'Process' ? { inputs, outputs } : {}),
      },
      classifications,
      meanings: [
        {
          termGuid: `glossary-ropa-${channel.ropaMapping.ropaRecordId.toLowerCase()}`,
          qualifiedName: `${channel.ropaMapping.ropaRecordId}@PentaFlowGovernanceGlossary`,
          displayText: `${channel.ropaMapping.ropaRecordId} (${channel.contextOfProcessing.sector})`,
        },
      ],
    };

    atlasEntities.push(entity);
    guidEntityMap[guid] = {
      guid,
      typeName,
      status: 'ACTIVE',
      displayText: node.data.label,
      qualifiedName,
      classificationNames: classifications.map((c) => c.typeName),
      superTypes: [superType],
    };
  });

  // Also export Infrastructure / Security Enclave Group Nodes
  groupNodes.forEach((grp, idx) => {
    const guid = `pentaflow-atlas-enclave-${idx + 1}`;
    const qn = `${toSlug(grp.data.label)}.enclave@${cleanCluster}`;
    atlasEntities.push({
      guid,
      typeName: 'pentaflow_security_enclave',
      status: 'ACTIVE',
      createdBy: 'pentaflow_atlas_exporter',
      createTime: Date.now(),
      attributes: {
        qualifiedName: qn,
        name: grp.data.label,
        description: 'PentaFlow L0/L4 Security Zone & Infrastructure Enclave',
        clusterName: cleanCluster,
        region: channel.dataStorage.primaryRegion,
        nistControls: ['SC-7', 'SC-8', 'SC-28'],
      },
      classifications: [{ typeName: 'ZERO_TRUST_ENCLAVE', propagate: false }],
    });
  });

  const typesDef: AtlasTypesDef = {
    classificationDefs: [
      {
        category: 'CLASSIFICATION',
        name: 'RESTRICTED_PII',
        description: 'High-sensitivity personal data governed under DPDPA 2023 & DAMA-DMBOK2',
        typeVersion: '1.0',
        superTypes: [],
        attributeDefs: [
          { name: 'statutoryMandate', typeName: 'string', isOptional: true },
          { name: 'encryptionStandard', typeName: 'string', isOptional: true },
        ],
      },
      {
        category: 'CLASSIFICATION',
        name: 'DPDPA_SEC_6_CONSENT',
        description: 'Bound to an itemized Consent Manager Artifact Ledger under DPDPA Sec 6(7)',
        typeVersion: '1.0',
        superTypes: [],
        attributeDefs: [{ name: 'consentManagerId', typeName: 'string', isOptional: true }],
      },
      {
        category: 'CLASSIFICATION',
        name: 'DAMA_DQ_GOLD_VERIFIED',
        description: 'Passes all 6 DAMA Data Quality dimensions (Completeness, Accuracy, Validity, Consistency, Uniqueness, Timeliness)',
        typeVersion: '1.0',
        superTypes: [],
        attributeDefs: [{ name: 'dqScore', typeName: 'int', isOptional: true }],
      },
    ],
    entityDefs: [
      {
        category: 'ENTITY',
        name: 'pentaflow_security_enclave',
        description: 'PentaFlow L0/L4 Zero-Trust Security Enclave & Hosting Substrate',
        typeVersion: '1.0',
        superTypes: ['Infrastructure'],
        attributeDefs: [
          { name: 'qualifiedName', typeName: 'string', isOptional: false, isUnique: true },
          { name: 'name', typeName: 'string', isOptional: false },
          { name: 'clusterName', typeName: 'string', isOptional: true },
          { name: 'region', typeName: 'string', isOptional: true },
        ],
      },
    ],
  };

  const entitiesWithExtInfo: AtlasEntitiesWithExtInfo = {
    entities: atlasEntities,
  };

  const hookNotification: AtlasHookNotification = {
    version: {
      version: '1.0.0',
      versionParts: [1, 0, 0],
    },
    msgCompressionKind: 'NONE',
    msgSplitIdx: 1,
    msgSplitCount: 1,
    msgCreatedBy: 'pentaflow-studio-hook',
    msgCreationTime: Date.now(),
    message: {
      type: 'ENTITY_FULL_UPDATE_V2',
      user: 'pentaflow_architect',
      entities: entitiesWithExtInfo,
    },
  };

  const lineageInfo: AtlasLineageInfo = {
    baseEntityGuid: atlasEntities[0]?.guid || 'pentaflow-atlas-guid-101',
    lineageDirection: 'BOTH',
    lineageDepth: 3,
    guidEntityMap,
    relations: lineageRelations,
  };

  return {
    entitiesWithExtInfo,
    typesDef,
    hookNotification,
    lineageInfo,
  };
}
