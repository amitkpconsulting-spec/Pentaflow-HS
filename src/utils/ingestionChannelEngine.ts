/**
 * Ingestion Channel & Statutory AI Topology Engine
 * Implements the 10-Dimension Ingestion Channel ("First Ask" Base Data)
 * and DPDP-TRACE / DAMA Mapping Rules from dataflow.md.
 */

import {
  AssessmentInputPayload,
  IngestionChannelData,
  TrustedAppDataSource,
  ThirdPartyProcessorEntry,
  PentaNodeData,
  PentaEdgeData,
} from '../types/dfd';

export interface StatutoryAuditFinding {
  ruleId: string;
  title: string;
  statutoryRef: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'PASS';
  status: 'VIOLATION' | 'WARNING' | 'COMPLIANT';
  finding: string;
  penaltyExposure: string;
  remediation: string;
}

/**
 * Phase 1 Canonical AST Compiler:
 * Compiles the 10-Dimension Ingestion Channel directly into self-describing
 * PentaNodeData and PentaEdgeData AST instances without lossy intermediate string flattening.
 */
export function compileIngestionChannelToPentaAst(
  channel: IngestionChannelData
): { nodes: PentaNodeData[]; edges: PentaEdgeData[] } {
  const astNodes: PentaNodeData[] = [];
  const astEdges: PentaEdgeData[] = [];

  const lawfulBasis: 'Sec_6_Consent' | 'Sec_7_Legitimate' =
    channel.contextOfProcessing.lawfulBasis === 'Legitimate Use (Sec 7)'
      ? 'Sec_7_Legitimate'
      : 'Sec_6_Consent';

  const cryptoAtRest: 'AES-256-GCM' | 'FIPS-140-3' | 'None' =
    channel.dataStorage.encryptionAtRest === 'AES-256-GCM + HSM'
      ? 'FIPS-140-3'
      : channel.dataStorage.encryptionAtRest === 'Unencrypted'
      ? 'None'
      : 'AES-256-GCM';

  const primaryProtocol = channel.dataMovement.transitProtocols[0] || 'mTLS 1.3 / REST';
  const isEncryptedTransit =
    channel.dataMovement.isEncryptedInTransit &&
    !/http:\/\/|unencrypted|plain/i.test(primaryProtocol);
  const transitCrypto: PentaEdgeData['encryptionInTransit'] = isEncryptedTransit
    ? /mtls/i.test(primaryProtocol)
      ? 'mTLS-1.3'
      : /ipsec/i.test(primaryProtocol)
      ? 'IPSec'
      : 'TLS-1.3'
    : 'Plaintext';

  const primarySchema: 'JSON_SCHEMA' | 'Protobuf' | 'Avro' = /avro/i.test(primaryProtocol)
    ? 'Avro'
    : /protobuf|grpc/i.test(primaryProtocol)
    ? 'Protobuf'
    : 'JSON_SCHEMA';

  const latencyMs =
    channel.dataMovement.movementCadence === 'Real-time (<150ms)'
      ? 120
      : channel.dataMovement.movementCadence === 'Streaming (<1s)'
      ? 450
      : 3000;

  // 1. Perimeter / Infrastructure Enclave AST Nodes
  const securityZones =
    channel.infrastructureComponent.securityZones.length > 0
      ? channel.infrastructureComponent.securityZones
      : ['DMZ Edge Tier', 'Private App Mesh Subnet', 'Encrypted Data Vault'];

  securityZones.forEach((zoneName, idx) => {
    const isDmz = /dmz|edge|ingress|perimeter/i.test(zoneName);
    const isVault = /vault|pci|db|storage|cde/i.test(zoneName);
    astNodes.push({
      id: `grp-${idx + 1}`,
      label: zoneName,
      layer: isDmz ? 'perimeter' : 'infra',
      trustZone: isDmz ? 'dmz' : isVault ? 'vault' : 'app_mesh',
      cryptoAtRest,
      dpdpaProfile: {
        lawfulBasis,
        isCrossBorder: channel.crossBorderComponent.hasCrossBorderTransfer,
        destinationRegion: channel.dataStorage.primaryRegion,
        dpaStatus: 'Signed',
      },
      nistControls: isDmz
        ? ['SC-7', 'SC-8', 'AC-4', 'SI-4']
        : isVault
        ? ['SC-28', 'SC-12', 'MP-6', 'IA-5']
        : ['SC-7(5)', 'SC-23', 'AC-3', 'CM-2'],
      metrics: {
        latencyMs,
        volumePerDay: channel.ropaMapping.estimatedVolume,
      },
      perspectiveLenses: {
        dataFlowLabel: zoneName,
        itArchitectureLabel: isDmz
          ? `Edge Ingress & WAF Perimeter (${channel.dataStorage.primaryRegion})`
          : isVault
          ? `Encrypted Storage Enclave & FIPS 140-3 HSM Zone`
          : `Core K8s Compute & Service Mesh Subnet`,
        itTechnology:
          channel.infrastructureComponent.hostingClusters[idx] ||
          'Air-Gapped K8s / Zero-Trust VPC',
        regulatoryImpactLabel: `${zoneName} [DPDPA Sec 8(5) · NIST SC-7/SC-28]`,
        statutoryMandate: 'DPDPA Sec 8(5) Safeguard Enclave',
      },
    });
  });

  // 2. Source AST Nodes (from Ingress Channels & Trusted Apps Register)
  const sourceLabels: string[] = [];
  if (channel.contextOfProcessing.processesChildData) {
    sourceLabels.push('Data Principal Cohort (Minors <18 · Sec 9)');
  } else if (channel.contextOfProcessing.dataPrincipalCohort.length > 0) {
    sourceLabels.push(`Data Principal (${channel.contextOfProcessing.dataPrincipalCohort[0]})`);
  }
  channel.dataMovement.ingressChannels.forEach((ch) => {
    if (ch.trim() && !sourceLabels.includes(ch.trim())) sourceLabels.push(ch.trim());
  });
  channel.trustedAppsAndSources
    .filter((a) => a.category === 'Web/Mobile App')
    .forEach((a) => {
      const lbl = a.trusted ? a.name : `${a.name} (External)`;
      if (!sourceLabels.includes(lbl)) sourceLabels.push(lbl);
    });

  const sourceIds: string[] = [];
  sourceLabels.forEach((lbl, idx) => {
    const id = `src-${idx + 1}`;
    sourceIds.push(id);
    const matchedApp = channel.trustedAppsAndSources.find(
      (a) => a.name.toLowerCase() === lbl.toLowerCase() || lbl.toLowerCase().includes(a.name.toLowerCase())
    );
    const isExternal = matchedApp ? !matchedApp.trusted : /external|partner|webhook/i.test(lbl);

    astNodes.push({
      id,
      label: lbl,
      layer: 'source',
      trustZone: isExternal ? 'third_party' : 'dmz',
      cryptoAtRest: 'AES-256-GCM',
      dataContract: {
        schemaType: primarySchema,
        version: 'v2.1-draft-07',
        rawContract: {
          title: `${lbl} Ingress Contract`,
          piiCategories: channel.dataPrivacy.piiCategories,
          required: ['principalId', 'consentArtifactId', 'timestamp'],
        },
      },
      dpdpaProfile: {
        lawfulBasis,
        isCrossBorder: false,
        destinationRegion: matchedApp?.location || channel.dataStorage.primaryRegion,
        dpaStatus: 'Signed',
      },
      nistControls: ['AC-3', 'IA-2', 'SC-8', 'SI-10', 'PT-2'],
      metrics: {
        latencyMs,
        volumePerDay: channel.ropaMapping.estimatedVolume,
      },
      perspectiveLenses: {
        dataFlowLabel: lbl,
        itArchitectureLabel: `[Edge Ingress] ${lbl}`,
        itTechnology: matchedApp
          ? `${matchedApp.id} · Envoy WAF & OIDC Gateway`
          : 'Envoy / NGINX Ingress + Cloud WAF',
        regulatoryImpactLabel: `[Sec 5/6 Notice & Consent] ${lbl}`,
        statutoryMandate: channel.contextOfProcessing.processesChildData
          ? 'DPDPA Sec 5, 6 & Sec 9 (Minor)'
          : 'DPDPA Sec 5 & Sec 6 Lawful Ingress',
      },
    });
  });

  // 3. Operation AST Nodes (Consent Manager, Privacy Controls, Processing Activities & AI Models)
  const opLabels: string[] = [];
  if (channel.dataPrivacy.consentManager.trim()) {
    opLabels.push(channel.dataPrivacy.consentManager.trim());
  }
  channel.dataPrivacy.privacyControls.forEach((ctrl) => {
    if (ctrl.trim() && !opLabels.includes(ctrl.trim())) opLabels.push(ctrl.trim());
  });
  channel.dataUsage.processingActivities.forEach((act) => {
    if (act.trim() && !opLabels.includes(act.trim())) opLabels.push(act.trim());
  });
  if (channel.dataUsage.usesAiMlModels && channel.dataUsage.aiModelDetails?.trim()) {
    if (!opLabels.includes(channel.dataUsage.aiModelDetails.trim())) {
      opLabels.push(channel.dataUsage.aiModelDetails.trim());
    }
  }
  channel.trustedAppsAndSources
    .filter((a) => a.category === 'AI Model')
    .forEach((a) => {
      if (!opLabels.includes(a.name)) opLabels.push(a.name);
    });

  const opIds: string[] = [];
  opLabels.forEach((lbl, idx) => {
    const id = `op-${idx + 1}`;
    opIds.push(id);
    const isAi = /ai|llm|ml|inference|scoring|model/i.test(lbl);
    const isMask = /mask|token|crypto|redact|anonym/i.test(lbl);
    const isConsent = /consent|notice|validat|schema|dlq/i.test(lbl);

    astNodes.push({
      id,
      label: lbl,
      layer: 'operation',
      trustZone: 'app_mesh',
      cryptoAtRest,
      dataContract: {
        schemaType: isAi ? 'Protobuf' : primarySchema,
        version: 'v2.1',
        rawContract: {
          operation: lbl,
          enforcesMasking: isMask,
          enforcesValidation: isConsent,
        },
      },
      dpdpaProfile: {
        lawfulBasis,
        isCrossBorder: false,
        destinationRegion: channel.dataStorage.primaryRegion,
        dpaStatus: 'Signed',
      },
      nistControls: isMask
        ? ['SC-28', 'SI-19', 'SC-12', 'AC-3']
        : isConsent
        ? ['PT-2', 'PT-4', 'SI-10', 'AU-2']
        : isAi
        ? ['RA-3', 'SI-10', 'PM-9', 'AU-6']
        : ['SI-10', 'SC-8', 'AU-2', 'CM-3'],
      metrics: {
        latencyMs: Math.round(latencyMs * 0.8),
        volumePerDay: channel.ropaMapping.estimatedVolume,
      },
      perspectiveLenses: {
        dataFlowLabel: lbl,
        itArchitectureLabel: isAi
          ? `[GPU Inference Pod] ${lbl}`
          : isMask
          ? `[HSM Sidecar Pod] ${lbl}`
          : `[K8s Microservice] ${lbl}`,
        itTechnology: isAi
          ? 'NVIDIA Triton / vLLM K8s Pod'
          : isMask
          ? 'HashiCorp Vault / FIPS HSM Enclave Pod'
          : 'Kubernetes Deployment (Istio mTLS Sidecar)',
        regulatoryImpactLabel: isConsent
          ? `[Sec 6 Consent Gate] ${lbl}`
          : isMask
          ? `[Sec 8(5) Crypto Shield] ${lbl}`
          : isAi
          ? `[Sec 10 SDF AI Audit] ${lbl}`
          : `[Sec 8(4) Governed Op] ${lbl}`,
        statutoryMandate: isConsent
          ? 'DPDPA Sec 6(7) Consent Artifact'
          : isAi
          ? 'DPDPA Sec 10 SDF / ISO 42001'
          : 'DPDPA Sec 8(5) Security Safeguard',
      },
    });
  });

  // 4. Sink / Child AST Nodes (Repositories, TPRM Processors, RoPA Audit Ledger)
  const sinkLabels: string[] = [];
  channel.dataStorage.repositories.forEach((repo) => {
    if (repo.trim() && !sinkLabels.includes(repo.trim())) sinkLabels.push(repo.trim());
  });
  channel.trustedAppsAndSources
    .filter((a) => a.category === 'Core DB' || a.category === 'Cloud Lake' || a.category === 'TPRM Processor')
    .forEach((a) => {
      const lbl = a.trusted ? a.name : `${a.name} (External)`;
      if (!sinkLabels.includes(lbl)) sinkLabels.push(lbl);
    });
  if (channel.thirdPartyInvolvement.hasThirdPartyProcessors) {
    channel.thirdPartyInvolvement.processors.forEach((proc) => {
      if (proc.name.trim()) {
        const suffix =
          proc.destinationCountry && proc.destinationCountry !== 'IN'
            ? ` [TPRM · ${proc.destinationCountry}]`
            : ' [TPRM Processor]';
        const full = proc.name.includes('TPRM') ? proc.name.trim() : `${proc.name.trim()}${suffix}`;
        if (!sinkLabels.includes(full)) sinkLabels.push(full);
      }
    });
  }
  if (channel.ropaMapping.isHighVolumeProcessing) {
    const ropaLbl = `RoPA Audit Ledger (${channel.ropaMapping.ropaRecordId})`;
    if (!sinkLabels.includes(ropaLbl)) sinkLabels.push(ropaLbl);
  }

  const sinkIds: string[] = [];
  sinkLabels.forEach((lbl, idx) => {
    const id = `child-${idx + 1}`;
    sinkIds.push(id);
    const isTprm = /tprm|processor|vendor|bureau|external|partner/i.test(lbl);
    const isCrossBorderSink =
      /\[tprm\s*·\s*(us|eu|sg|uk)\]|us-east|frankfurt|foreign/i.test(lbl) ||
      (isTprm && channel.crossBorderComponent.hasCrossBorderTransfer);

    const matchedProc = channel.thirdPartyInvolvement.processors.find((p) =>
      lbl.toLowerCase().includes(p.name.toLowerCase())
    );
    const dpaStatus: 'Signed' | 'Pending' | 'None' = matchedProc
      ? matchedProc.contractStatus === 'Signed Sec 8(2) DPA'
        ? 'Signed'
        : matchedProc.contractStatus === 'Pending Review'
        ? 'Pending'
        : 'None'
      : 'Signed';

    astNodes.push({
      id,
      label: lbl,
      layer: 'sink',
      trustZone: isTprm ? 'third_party' : 'vault',
      cryptoAtRest,
      dataContract: {
        schemaType: 'Avro',
        version: 'v2.1',
        rawContract: {
          repository: lbl,
          retentionSchedule: channel.dataStorage.retentionSchedule,
          encryptionAtRest: channel.dataStorage.encryptionAtRest,
        },
      },
      dpdpaProfile: {
        lawfulBasis,
        isCrossBorder: isCrossBorderSink,
        destinationRegion: isCrossBorderSink
          ? matchedProc?.destinationCountry ||
            channel.crossBorderComponent.destinationJurisdictions.filter((c) => c !== 'IN').join('/') ||
            'US'
          : channel.dataStorage.primaryRegion,
        dpaStatus,
      },
      nistControls: isTprm
        ? ['SA-9', 'CA-3', 'SC-8', 'SR-3']
        : ['SC-28', 'AU-9', 'MP-6', 'CP-9'],
      metrics: {
        latencyMs,
        volumePerDay: channel.ropaMapping.estimatedVolume,
      },
      perspectiveLenses: {
        dataFlowLabel: lbl,
        itArchitectureLabel: isTprm
          ? `[External Partner Cloud] ${lbl}`
          : `[Storage Cluster] ${lbl}`,
        itTechnology: isTprm
          ? 'External SaaS / Partner API Gateway (mTLS)'
          : `HA PostgreSQL / S3 KMS Cluster (${channel.dataStorage.encryptionAtRest})`,
        regulatoryImpactLabel: isCrossBorderSink
          ? `[Sec 16 Cross-Border & Sec 8(2) DPA] ${lbl}`
          : isTprm
          ? `[Sec 8(2) Processor DPA] ${lbl}`
          : `[Sec 8(5) Crypto & Sec 8(7) Retention] ${lbl}`,
        statutoryMandate: isCrossBorderSink
          ? 'DPDPA Sec 16 Cross-Border & Sec 8(2)'
          : isTprm
          ? 'DPDPA Sec 8(2) Processor Contract'
          : 'DPDPA Sec 8(5) & Sec 8(7) Storage',
      },
    });
  });

  // 5. Canonical Edge ASTs (Source -> Operation -> Sink)
  if (opIds.length > 0) {
    sourceIds.forEach((sId, sIdx) => {
      const targetOp = opIds[sIdx % opIds.length];
      astEdges.push({
        id: `e-src-${sIdx + 1}-op`,
        source: sId,
        target: targetOp,
        protocol: primaryProtocol,
        encryptionInTransit: transitCrypto,
        schemaType: primarySchema,
        isCrossBorder: false,
        destinationRegion: channel.dataStorage.primaryRegion,
        nistControls: ['SC-8', 'SC-23', 'SI-10', 'IA-2'],
        slaLatencyMs: latencyMs,
      });
    });

    for (let i = 0; i < opIds.length - 1; i++) {
      astEdges.push({
        id: `e-op-${i + 1}-op-${i + 2}`,
        source: opIds[i],
        target: opIds[i + 1],
        protocol: 'gRPC / mTLS 1.3 (Service Mesh)',
        encryptionInTransit: 'mTLS-1.3',
        schemaType: 'Protobuf',
        isCrossBorder: false,
        destinationRegion: channel.dataStorage.primaryRegion,
        nistControls: ['SC-8', 'SC-7(5)', 'AC-4'],
        slaLatencyMs: 45,
      });
    }

    sinkIds.forEach((chId, cIdx) => {
      const sourceOp = opIds[cIdx % opIds.length];
      const sinkNode = astNodes.find((n) => n.id === chId);
      const isCrossBorder = Boolean(sinkNode?.dpdpaProfile?.isCrossBorder);
      astEdges.push({
        id: `e-op-ch-${cIdx + 1}`,
        source: sourceOp,
        target: chId,
        protocol: isCrossBorder ? 'mTLS 1.3 / Sovereign Egress' : primaryProtocol,
        encryptionInTransit: transitCrypto,
        schemaType: 'Avro',
        isCrossBorder,
        destinationRegion: sinkNode?.dpdpaProfile?.destinationRegion || channel.dataStorage.primaryRegion,
        nistControls: isCrossBorder
          ? ['SC-8', 'CA-3', 'SA-9', 'SC-7(5)']
          : ['SC-8', 'SC-28', 'AU-2'],
        slaLatencyMs: latencyMs,
      });
    });
  } else {
    sourceIds.forEach((sId, sIdx) => {
      const targetSink = sinkIds[sIdx % Math.max(1, sinkIds.length)];
      if (targetSink) {
        astEdges.push({
          id: `e-direct-${sIdx + 1}`,
          source: sId,
          target: targetSink,
          protocol: 'Raw Direct TCP',
          encryptionInTransit: 'Plaintext',
          schemaType: 'JSON_SCHEMA',
          isCrossBorder: false,
          nistControls: ['SC-8'],
          slaLatencyMs: latencyMs,
        });
      }
    });
  }

  return { nodes: astNodes, edges: astEdges };
}

/**
 * Derive a complete 10-Dimension IngestionChannelData from an AssessmentInputPayload
 */
export function deriveIngestionChannelFromPayload(
  payload: AssessmentInputPayload
): IngestionChannelData {
  if (payload.ingestionChannel) {
    return payload.ingestionChannel;
  }

  const sysName = payload.metadata?.systemName || 'Enterprise Data Flow Architecture';
  const allText = [
    sysName,
    payload.metadata?.notes || '',
    ...payload.source,
    ...payload.operations,
    ...payload.child,
    ...payload.infra,
    ...payload.architecture,
  ]
    .join(' ')
    .toLowerCase();

  const isHealth =
    allText.includes('clinical') ||
    allText.includes('hipaa') ||
    allText.includes('fhir') ||
    allText.includes('patient') ||
    allText.includes('hl7');
  const isRetail =
    allText.includes('retail') ||
    allText.includes('e-commerce') ||
    allText.includes('loyalty') ||
    allText.includes('crm');
  const isFintech =
    allText.includes('settlement') ||
    allText.includes('payment') ||
    allText.includes('swift') ||
    allText.includes('kyc') ||
    allText.includes('aml') ||
    allText.includes('card');

  const sector = isHealth
    ? 'SEC_HEALTH'
    : isRetail
    ? 'SEC_RETAIL'
    : isFintech
    ? 'SEC_FINTECH'
    : 'SEC_TECH';

  const processesChildData =
    allText.includes('minor') ||
    allText.includes('pediatric') ||
    allText.includes('child (<18)') ||
    allText.includes('student');

  const usesAiMlModels =
    allText.includes('llm') ||
    allText.includes('ai ') ||
    allText.includes('ml ') ||
    allText.includes('fraud scoring') ||
    allText.includes('biometric') ||
    allText.includes('ocr') ||
    allText.includes('inference');

  const hasCrossBorder =
    allText.includes('cross-border') ||
    allText.includes('swift') ||
    allText.includes('global') ||
    allText.includes('us-east') ||
    allText.includes('eu ');

  // Build Trusted Apps & Data Sources Register from payload.source & payload.child
  const trustedAppsAndSources: TrustedAppDataSource[] = [];
  payload.source.forEach((src, idx) => {
    const lower = src.toLowerCase();
    const isPartnerOrExternal =
      lower.includes('partner') ||
      lower.includes('external') ||
      lower.includes('webhook') ||
      lower.includes('third-party');
    trustedAppsAndSources.push({
      id: `APP-0${idx + 1}`,
      name: src,
      category:
        lower.includes('db') || lower.includes('sql') || lower.includes('erp')
          ? 'Core DB'
          : isPartnerOrExternal
          ? 'TPRM Processor'
          : 'Web/Mobile App',
      risk:
        payload.metadata?.classificationLevel === 'RESTRICTED_PII'
          ? 'HIGH'
          : payload.metadata?.classificationLevel === 'CONFIDENTIAL'
          ? 'MEDIUM'
          : 'LOW',
      piiTypes: isHealth
        ? 'Patient EHR, Biometrics, Clinical Telemetry'
        : isFintech
        ? 'KYC, Aadhaar/PAN, Financial & Payment Vectors'
        : 'Customer Name, Email, Phone, Consent Artifact',
      trusted: !isPartnerOrExternal,
      protocol: 'mTLS 1.3 / REST',
      location: 'India (ap-south-1)',
    });
  });

  payload.child.slice(0, 2).forEach((ch, idx) => {
    const lower = ch.toLowerCase();
    const appIdx = trustedAppsAndSources.length + 1;
    trustedAppsAndSources.push({
      id: `APP-0${appIdx}`,
      name: ch,
      category:
        lower.includes('lake') || lower.includes('warehouse') || lower.includes('s3')
          ? 'Cloud Lake'
          : lower.includes('llm') || lower.includes('ai')
          ? 'AI Model'
          : 'Core DB',
      risk: idx === 0 ? 'HIGH' : 'MEDIUM',
      piiTypes: 'Tokenized Identity & Transactional Records',
      trusted: true,
      protocol: 'PostgreSQL TLS / JDBC',
      location: 'India (ap-south-1)',
    });
  });

  // Third Party Processors
  const processors: ThirdPartyProcessorEntry[] = [];
  payload.child.forEach((ch, idx) => {
    const lower = ch.toLowerCase();
    if (
      lower.includes('partner') ||
      lower.includes('external') ||
      lower.includes('bureau') ||
      lower.includes('network') ||
      lower.includes('clearing') ||
      lower.includes('vendor')
    ) {
      processors.push({
        id: `TPRM-0${idx + 1}`,
        name: ch,
        role: 'Data Processor',
        purpose: 'External verification, settlement clearing, or processor delivery',
        contractStatus: 'Signed Sec 8(2) DPA',
        destinationCountry: hasCrossBorder ? 'US' : 'IN',
      });
    }
  });

  if (processors.length === 0) {
    processors.push({
      id: 'TPRM-01',
      name: 'Cloud Audit & SIEM Telemetry Processor',
      role: 'Data Processor',
      purpose: 'Security monitoring & immutable compliance audit logging',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: 'IN',
    });
  }

  return {
    rawContextNarrative:
      payload.metadata?.notes ||
      `${sysName}: Ingests personal and transactional data from ${payload.source.join(
        ', '
      )}, applies ${payload.operations.join(', ')}, and persists governed records into ${payload.child.join(
        ', '
      )} across ${payload.infra.join(', ')} with ${payload.architecture.join(', ')}.`,

    contextOfProcessing: {
      businessPurpose:
        payload.metadata?.notes ||
        `Enterprise data processing and governance for ${sysName}`,
      sector,
      entityScope: usesAiMlModels ? 'AI_Launch' : 'Enterprise_Process',
      lawfulBasis: 'Consent (Sec 6)',
      dataPrincipalCohort: processesChildData
        ? ['Adult Consumers', 'Children / Minors (<18)']
        : ['Adult Consumers', 'Enterprise Users'],
      processesChildData,
    },

    dataUsage: {
      processingActivities:
        payload.operations.length > 0
          ? [...payload.operations]
          : ['Schema Validation', 'PII Tokenization', 'Business Rule Enrichment'],
      usesAiMlModels,
      aiModelDetails: usesAiMlModels
        ? 'Risk Scoring & Anomaly Detection Model (ISO/IEC 42001 AIMS Governed)'
        : '',
      automatedDecisioning: usesAiMlModels,
    },

    dataMovement: {
      ingressChannels:
        payload.source.length > 0 ? [...payload.source] : ['Customer Onboarding Portal'],
      transitProtocols: ['mTLS 1.3 / REST', 'Kafka TLS / Avro', 'gRPC / Protobuf'],
      isEncryptedInTransit: true,
      movementCadence: 'Real-time (<150ms)',
    },

    dataStorage: {
      repositories:
        payload.child.length > 0 ? [...payload.child] : ['Core Production DB (PostgreSQL)'],
      encryptionAtRest: 'AES-256-GCM + HSM',
      primaryRegion: 'India (ap-south-1 Mumbai)',
      retentionSchedule: '7 Years Statutory / Sec 8(7) Purpose Exhaustion Auto-Erasure',
    },

    dataPrivacy: {
      piiCategories: isHealth
        ? ['Patient Identity PII', 'Clinical Biometrics', 'Diagnostic DICOM/FHIR']
        : isFintech
        ? ['Identity PII (Aadhaar/PAN)', 'Financial Account Vectors', 'Consent Artifacts']
        : ['Customer Identity PII', 'Contact & Behavioral Vectors', 'Consent Logs'],
      consentManager: 'Consent Manager Artifact Ledger (DPDPA Sec 6(7))',
      privacyControls: [
        'PII Tokenization & Field Masking',
        'Schema Validation & DLQ Gate',
        'Role-Based Access Control (RBAC)',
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
      hostingClusters:
        payload.infra.length > 0
          ? [...payload.infra]
          : ['On-Premises Sovereign K8s Cluster', 'Kafka Event Mesh'],
      securityZones:
        payload.architecture.length > 0
          ? [...payload.architecture]
          : ['DMZ Ingress Zone', 'mTLS 1.3 Zero-Trust Enclave'],
    },

    crossBorderComponent: {
      hasCrossBorderTransfer: hasCrossBorder,
      destinationJurisdictions: hasCrossBorder ? ['IN', 'US', 'EU'] : ['IN'],
      foreignCloudRegions: hasCrossBorder
        ? ['AWS us-east-1 (Cross-Border Cloud Zone)', 'EU Frankfurt DR Vault']
        : [],
      transferSafeguard: 'Sovereign Whitelist (Sec 16)',
    },

    trustedAppsAndSources,

    thirdPartyInvolvement: {
      hasThirdPartyProcessors: processors.length > 0,
      processors,
    },

    ropaMapping: {
      isHighVolumeProcessing: true,
      ropaRecordId: `ROPA-2026-${(payload.metadata?.assessmentId || 'ENT').slice(0, 6).toUpperCase()}`,
      estimatedVolume: '1.8M events/day (High-Volume Tier)',
      assessedRole: usesAiMlModels ? 'Significant Data Fiduciary' : 'Data Fiduciary',
      dpiaMandatory: true,
      dpoSignOffStatus: 'Ready for Sign-Off',
    },
  };
}

/**
 * Phase 1 Unified Compiler:
 * Compiles the 10-Dimension Ingestion Channel Base Data directly into the Canonical AST
 * (`PentaNodeData[]` & `PentaEdgeData[]`) and synchronizes the 5-Layer `AssessmentInputPayload`
 * without lossy intermediate string flattening.
 */
export function syncIngestionChannelToPayload(
  channel: IngestionChannelData,
  currentPayload: AssessmentInputPayload
): AssessmentInputPayload {
  // Compile canonical self-describing AST directly from the 10-Dimension Ingestion Channel
  const canonicalAst = compileIngestionChannelToPentaAst(channel);

  const sources = canonicalAst.nodes
    .filter((n) => n.layer === 'source')
    .map((n) => n.label);
  const operations = canonicalAst.nodes
    .filter((n) => n.layer === 'operation')
    .map((n) => n.label);
  const children = canonicalAst.nodes
    .filter((n) => n.layer === 'sink')
    .map((n) => n.label);

  const infra = new Set<string>();
  const architecture = new Set<string>();

  channel.infrastructureComponent.hostingClusters.forEach((cl) => {
    if (cl.trim()) infra.add(cl.trim());
  });
  if (channel.dataStorage.primaryRegion.trim()) {
    infra.add(`Primary Sovereignty Region: ${channel.dataStorage.primaryRegion.trim()}`);
  }

  channel.infrastructureComponent.securityZones.forEach((zn) => {
    if (zn.trim()) architecture.add(zn.trim());
  });
  if (channel.crossBorderComponent.hasCrossBorderTransfer) {
    const countries = channel.crossBorderComponent.destinationJurisdictions.join(', ');
    architecture.add(`Cross-Border Zone (${countries || 'Global'} · Sec 16)`);
    channel.crossBorderComponent.foreignCloudRegions.forEach((fcr) => {
      if (fcr.trim()) infra.add(fcr.trim());
    });
  }

  // Determine classification level from privacy & risk
  const hasHighRisk =
    channel.contextOfProcessing.processesChildData ||
    channel.trustedAppsAndSources.some((a) => a.risk === 'HIGH') ||
    channel.dataPrivacy.piiCategories.some((p) =>
      /aadhaar|pan|biometric|health|financial|kyc|pii/i.test(p)
    );

  return {
    ...currentPayload,
    source: sources,
    operations,
    child: children,
    infra: Array.from(infra),
    architecture: Array.from(architecture),
    ingestionChannel: channel,
    canonicalAst,
    metadata: {
      systemName: currentPayload.metadata?.systemName || 'Enterprise Governed Data Flow',
      assessmentId: currentPayload.metadata?.assessmentId || `dfd-${Date.now()}`,
      environment: currentPayload.metadata?.environment || 'hybrid-vpc',
      classificationLevel: hasHighRisk
        ? 'RESTRICTED_PII'
        : currentPayload.metadata?.classificationLevel || 'CONFIDENTIAL',
      complianceFrameworks: [
        'DPDPA 2023',
        'DAMA-DMBOK2',
        'ISO/IEC 27701',
        'NIST SP 800-53 Rev 5',
        ...(channel.dataUsage.usesAiMlModels ? ['ISO/IEC 42001 AIMS'] : []),
      ],
      notes: channel.contextOfProcessing.businessPurpose,
    },
  };
}

/**
 * Evaluate the 4 Automated Statutory Audit Rules from dataflow.md against the Ingestion Channel
 */
export function evaluateStatutoryAuditRules(
  channel: IngestionChannelData
): StatutoryAuditFinding[] {
  const findings: StatutoryAuditFinding[] = [];

  // Rule 1 — Section 9(2) Child Behavioral Tracking Prohibition (Critical)
  const childSentToExternalTprm =
    channel.contextOfProcessing.processesChildData &&
    channel.thirdPartyInvolvement.hasThirdPartyProcessors &&
    (channel.dataPrivacy.readinessGates.childTrackingProhibition === 'Fail' ||
      channel.thirdPartyInvolvement.processors.some((p) =>
        /analytics|tracking|ad|behavioral|sdk/i.test(`${p.name} ${p.purpose}`)
      ));

  findings.push({
    ruleId: 'DPDPA-RULE-01',
    title: 'Section 9(2) Child Behavioral Tracking & Verifiable Consent',
    statutoryRef: 'DPDPA 2023 Section 9(1) & 9(2)',
    severity: childSentToExternalTprm ? 'CRITICAL' : 'PASS',
    status: childSentToExternalTprm ? 'VIOLATION' : 'COMPLIANT',
    finding: childSentToExternalTprm
      ? 'Child/Minor (<18) personal data is ingested while third-party tracking/analytics processors are active without strict child tracking prohibition.'
      : channel.contextOfProcessing.processesChildData
      ? 'Child data processing is gated with Verifiable Parental Consent and behavioral tracking prohibition.'
      : 'No minor (<18) behavioral tracking exposure detected.',
    penaltyExposure: 'Up to ₹200 Crore under the DPDPA Third Schedule',
    remediation:
      'Isolate minor (<18) telemetry from external TPRM analytics SDKs and enforce Verifiable Parental Consent gate.',
  });

  // Rule 2 — Section 8(5) Unencrypted Transit / Storage Safeguards (High)
  const unencryptedViolation =
    !channel.dataMovement.isEncryptedInTransit ||
    channel.dataStorage.encryptionAtRest === 'Unencrypted' ||
    channel.dataMovement.transitProtocols.some((p) => /unencrypted|http\b/i.test(p));

  findings.push({
    ruleId: 'DPDPA-RULE-02',
    title: 'Section 8(5) Cryptographic Transit & Storage Safeguards',
    statutoryRef: 'DPDPA 2023 Section 8(5)',
    severity: unencryptedViolation ? 'HIGH' : 'PASS',
    status: unencryptedViolation ? 'VIOLATION' : 'COMPLIANT',
    finding: unencryptedViolation
      ? 'Unencrypted transit stream or unencrypted storage repository detected across the ingestion pipeline.'
      : `Encrypted in transit (${channel.dataMovement.transitProtocols[0] || 'mTLS 1.3'}) and at rest (${channel.dataStorage.encryptionAtRest}).`,
    penaltyExposure: 'Up to ₹250 Crore for failure to maintain reasonable security safeguards',
    remediation:
      'Enforce mTLS 1.3 on all ingress/egress streams and AES-256-GCM + HSM encryption at rest.',
  });

  // Rule 3 — Section 4 & 6 Lawful Basis & Consent Artifact Parity (Critical)
  const missingLawfulBasis =
    channel.contextOfProcessing.lawfulBasis === 'None - Non-Compliant' ||
    channel.dataPrivacy.readinessGates.noticeItemisation === 'Fail';

  findings.push({
    ruleId: 'DPDPA-RULE-03',
    title: 'Section 4 & 6 Lawful Basis & Itemized Notice',
    statutoryRef: 'DPDPA 2023 Section 4, 5 & 6',
    severity: missingLawfulBasis ? 'CRITICAL' : 'PASS',
    status: missingLawfulBasis ? 'VIOLATION' : 'COMPLIANT',
    finding: missingLawfulBasis
      ? 'Processing lacks a valid statutory lawful basis or itemized notice gate.'
      : `Governed under ${channel.contextOfProcessing.lawfulBasis} via ${channel.dataPrivacy.consentManager}.`,
    penaltyExposure: 'Up to ₹50 Crore – ₹250 Crore under DPDPA Schedule',
    remediation:
      'Bind every ingress channel to a Consent Manager artifact ledger (Sec 6(7)) or documented Legitimate Use (Sec 7).',
  });

  // Rule 4 — Section 16 Cross-Border Data Transfer & Sovereignty (Medium)
  const unverifiedCrossBorder =
    channel.crossBorderComponent.hasCrossBorderTransfer &&
    channel.crossBorderComponent.transferSafeguard === 'Unverified Transfer';

  findings.push({
    ruleId: 'DPDPA-RULE-04',
    title: 'Section 16 Cross-Border Egress & Sovereignty Clearance',
    statutoryRef: 'DPDPA 2023 Section 16 & Section 8(2)',
    severity: unverifiedCrossBorder ? 'MEDIUM' : 'PASS',
    status: unverifiedCrossBorder ? 'WARNING' : 'COMPLIANT',
    finding: unverifiedCrossBorder
      ? `Cross-border transfer to [${channel.crossBorderComponent.destinationJurisdictions.join(
          ', '
        )}] lacks verified sovereign transfer safeguards.`
      : channel.crossBorderComponent.hasCrossBorderTransfer
      ? `Cross-border transfer to [${channel.crossBorderComponent.destinationJurisdictions.join(
          ', '
        )}] governed under ${channel.crossBorderComponent.transferSafeguard}.`
      : `All data localized within ${channel.dataStorage.primaryRegion}.`,
    penaltyExposure: 'Regulatory transfer suspension & statutory penalty exposure',
    remediation:
      'Verify destination jurisdictions against Central Government negative list (Sec 16) and execute Sec 8(2) Processor Agreements.',
  });

  return findings;
}

/**
 * Curated Context Templates for 1-Click AI Context Ingestion
 */
export const INGESTION_CONTEXT_SCENARIOS: {
  id: string;
  name: string;
  badge: string;
  narrative: string;
}[] = [
  {
    id: 'fintech-aa-ai-scoring',
    name: 'FinTech Onboarding, Account Aggregator & AI Credit Scoring',
    badge: 'FinTech · AI SDF · Cross-Border',
    narrative:
      'Digital lending & onboarding platform processing 2.5M daily records from Customer Onboarding Portal (Mobile/Web) and Account Aggregator FIP Streams. Collects Identity PII, Aadhaar eKYC, PAN, and Financial Bank Statements under Consent (Sec 6) via Consent Manager Artifact Ledger. Performs PII Tokenization and runs a Risk Scoring LLM Engine (AI/ML inference under ISO 42001). Stores core records in Core Production DB (PostgreSQL) and Enterprise Analytics Lake (S3) in India (ap-south-1 Mumbai) with AES-256-GCM + HSM. Replicates anonymized credit vectors to an external US-East GPU Inference Cloud and Credit Bureau TPRM Processor across AWS VPC and PCI-DSS Enclave.',
  },
  {
    id: 'clinical-pediatric-telemetry',
    name: 'Pediatric Clinical Telemetry & EHR Data Lake (Minors <18)',
    badge: 'Healthcare · Sec 9 Child Data',
    narrative:
      'Hospital clinical telemetry pipeline ingesting real-time patient vitals from bedside IoT DICOM Scanners and Pediatric Patient Portal, including Children / Minors (<18 years) requiring DPDPA Section 9 Verifiable Parental Consent. Applies HL7v2-to-FHIR R4 Schema Validation, PHI De-identification & Tokenization, and AI Diagnostic Triage Model. Persists data into Clinical FHIR Repository and Sovereign Health Data Lake in India (ap-south-1) on Air-Gapped K8s Cluster. Shares lab orders with External Diagnostic Lab TPRM Processor under signed Sec 8(2) DPA.',
  },
  {
    id: 'global-retail-omnichannel-ropa',
    name: 'Global Omni-Channel Retail Payment & High-Volume RoPA',
    badge: 'Retail · High-Volume RoPA · EU/US',
    narrative:
      'High-volume omni-channel retail checkout and loyalty engine processing 4.2M transactions/day across POS Payment Terminals, E-Commerce Web App, and Partner Webhook Ingress. Performs Real-time Fraud Scoring, PCI-DSS PAN Tokenization, and Schema Validation Gate over Kafka TLS / Avro. Stores records in Global Order Ledger DB and Snowflake Analytics Warehouse across India (ap-south-1), EU Frankfurt Cloud Region, and US-East DR Vault. Integrates Third-Party Payment Gateway and Marketing CRM Processor under RoPA ID ROPA-2026-RTL-09.',
  },
];

/**
 * Intelligent Contextual Parser + Optional Server AI Ingestion
 * Parses natural-language context narratives (and optional AI response)
 * to populate and update all 10 Ingestion Channel dimensions.
 */
export async function ingestContextWithAiOrDeterministic(
  narrative: string,
  currentChannel: IngestionChannelData,
  systemName?: string
): Promise<{
  channel: IngestionChannelData;
  source: 'gemini-ai' | 'deterministic-semantic';
  summary: string;
}> {
  const cleanText = narrative.trim();
  if (!cleanText) {
    return {
      channel: currentChannel,
      source: 'deterministic-semantic',
      summary: 'No context narrative provided.',
    };
  }

  // 1. Try server-side Gemini AI Ingestion endpoint (/api/ai/ingest-architecture) first
  try {
    const response = await fetch('/api/ai/ingest-architecture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        narrative: cleanText,
        currentChannel,
        systemName: systemName || 'Enterprise Data Flow',
      }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data && data.channel) {
        return {
          channel: data.channel as IngestionChannelData,
          source: 'gemini-ai',
          summary:
            data.summary ||
            'AI Context Ingestion updated all 10 dimensions and synchronized the Data Flow Diagram.',
        };
      }
    }
  } catch {
    // Graceful fallback to deterministic semantic parser when running Vite standalone or offline
  }

  // 2. Deterministic Semantic Context Extractor (Zero-Latency Air-Gapped Engine)
  const lower = cleanText.toLowerCase();

  const isHealth = /hospital|clinical|patient|ehr|fhir|hl7|dicom|pediatric|medical|hipaa/i.test(cleanText);
  const isFintech = /fintech|lending|bank|payment|kyc|aadhaar|pan|account aggregator|credit|settlement|swift|pos/i.test(cleanText);
  const isRetail = /retail|e-commerce|checkout|loyalty|order|cart|merchandise|omni-channel/i.test(cleanText);

  const sector: IngestionChannelData['contextOfProcessing']['sector'] = isHealth
    ? 'SEC_HEALTH'
    : isFintech
    ? 'SEC_FINTECH'
    : isRetail
    ? 'SEC_RETAIL'
    : 'SEC_TECH';

  const processesChildData = /minor|child|children|<18|under 18|pediatric|student|parental consent|sec 9/i.test(
    cleanText
  );

  const usesAiMlModels = /ai\b|ml\b|llm|model|inference|scoring|classifier|genai|neural|iso 42001/i.test(
    cleanText
  );

  const hasCrossBorder = /cross-border|us-east|eu\b|frankfurt|singapore|global|foreign|other countr|sec 16|uk\b/i.test(
    cleanText
  );

  const isHighVolume = /high-volume|high volume|million|\d+(\.\d+)?m\b|ropa|sdf|significant data fiduciary/i.test(
    cleanText
  );

  // Extract jurisdictions
  const jurisdictions = new Set<string>(['IN']);
  if (/us\b|us-east|us-west|united states/i.test(cleanText)) jurisdictions.add('US');
  if (/eu\b|frankfurt|europe|dublin|gdpr/i.test(cleanText)) jurisdictions.add('EU');
  if (/sg\b|singapore|ap-southeast/i.test(cleanText)) jurisdictions.add('SG');
  if (/uk\b|london/i.test(cleanText)) jurisdictions.add('UK');

  // Extract Ingress Channels
  const ingressChannels: string[] = [];
  if (/onboarding portal|customer portal|web portal/i.test(cleanText))
    ingressChannels.push('Customer Onboarding Portal');
  if (/mobile app/i.test(cleanText)) ingressChannels.push('Customer Mobile App');
  if (/account aggregator|fip/i.test(cleanText))
    ingressChannels.push('Account Aggregator FIP Stream');
  if (/iot|dicom|scanner|sensor|telemetry/i.test(cleanText))
    ingressChannels.push('IoT / DICOM Telemetry Gateway');
  if (/pos\b|terminal/i.test(cleanText)) ingressChannels.push('POS Payment Terminal');
  if (/webhook|partner/i.test(cleanText)) ingressChannels.push('Partner Webhook Ingress');
  if (/api gateway|rest api/i.test(cleanText)) ingressChannels.push('Enterprise API Gateway');
  if (ingressChannels.length === 0) {
    ingressChannels.push(...currentChannel.dataMovement.ingressChannels);
  }

  // Extract Operations / Data Usage
  const processingActivities: string[] = [
    'Schema Validation & DLQ Gate',
    'PII Tokenization & Field Masking',
  ];
  if (/fhir|hl7/i.test(cleanText)) processingActivities.push('HL7v2-to-FHIR R4 Transform');
  if (/fraud/i.test(cleanText)) processingActivities.push('Real-Time Fraud Scoring Engine');
  if (/kyc|ekyc/i.test(cleanText)) processingActivities.push('eKYC Identity Verification');
  if (/settlement|clearing/i.test(cleanText)) processingActivities.push('Automated Settlement Engine');

  // Extract Storage Repositories
  const repositories: string[] = [];
  if (/postgres|production db|core db/i.test(cleanText))
    repositories.push('Core Production DB (PostgreSQL)');
  if (/s3|analytics lake|data lake|health data lake/i.test(cleanText))
    repositories.push('Enterprise Analytics Data Lake (S3)');
  if (/fhir repository|ehr/i.test(cleanText))
    repositories.push('Clinical FHIR Repository');
  if (/snowflake|warehouse/i.test(cleanText))
    repositories.push('Enterprise Data Warehouse');
  if (/ledger/i.test(cleanText)) repositories.push('Immutable Transaction Ledger DB');
  if (repositories.length === 0) {
    repositories.push(...currentChannel.dataStorage.repositories);
  }

  // Build Trusted Apps & Data Sources Register
  const trustedAppsAndSources: TrustedAppDataSource[] = [];
  ingressChannels.forEach((ing, idx) => {
    trustedAppsAndSources.push({
      id: `APP-0${idx + 1}`,
      name: ing,
      category: 'Web/Mobile App',
      risk: processesChildData || isFintech || isHealth ? 'HIGH' : 'MEDIUM',
      piiTypes: isHealth
        ? 'Patient Identity, Clinical Vitals, Minor (<18) EHR'
        : isFintech
        ? 'KYC, Aadhaar, PAN, Financial Vectors'
        : 'Customer Identity, Contact & Payment Tokens',
      trusted: !/partner|webhook|external/i.test(ing),
      protocol: 'mTLS 1.3 / REST',
      location: 'India (ap-south-1)',
    });
  });

  repositories.forEach((repo) => {
    trustedAppsAndSources.push({
      id: `APP-0${trustedAppsAndSources.length + 1}`,
      name: repo,
      category: /lake|s3|warehouse/i.test(repo) ? 'Cloud Lake' : 'Core DB',
      risk: 'HIGH',
      piiTypes: 'Encrypted & Tokenized Records',
      trusted: true,
      protocol: 'TLS 1.3 / JDBC',
      location: 'India (ap-south-1)',
    });
  });

  if (usesAiMlModels) {
    trustedAppsAndSources.push({
      id: `APP-0${trustedAppsAndSources.length + 1}`,
      name: isHealth
        ? 'AI Clinical Triage Model'
        : isFintech
        ? 'Risk Scoring LLM Engine'
        : 'Enterprise AI Inference Engine',
      category: 'AI Model',
      risk: 'HIGH',
      piiTypes: 'Feature Vectors & Inference Telemetry',
      trusted: true,
      protocol: 'gRPC / mTLS 1.3',
      location: hasCrossBorder && jurisdictions.has('US') ? 'US (Cloud GPU)' : 'India (ap-south-1)',
    });
  }

  // Extract Third-Party Processors
  const processors: ThirdPartyProcessorEntry[] = [];
  if (/credit bureau/i.test(cleanText)) {
    processors.push({
      id: 'TPRM-01',
      name: 'External Credit Bureau Processor',
      role: 'Data Processor',
      purpose: 'Creditworthiness & bureau score verification',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: 'IN',
    });
  }
  if (/diagnostic lab/i.test(cleanText)) {
    processors.push({
      id: 'TPRM-02',
      name: 'External Diagnostic Lab Processor',
      role: 'Data Processor',
      purpose: 'Clinical diagnostic order fulfillment',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: 'IN',
    });
  }
  if (/gpu|us-east|cloud inference/i.test(cleanText)) {
    processors.push({
      id: 'TPRM-03',
      name: 'Cross-Border Cloud GPU Processor',
      role: 'Sub-Processor',
      purpose: 'High-throughput model inference & vector processing',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: 'US',
    });
  }
  if (/crm|marketing|payment gateway/i.test(cleanText)) {
    processors.push({
      id: 'TPRM-04',
      name: 'Global Payment & CRM Processor',
      role: 'Data Processor',
      purpose: 'Payment clearing and customer lifecycle notifications',
      contractStatus: 'Signed Sec 8(2) DPA',
      destinationCountry: jurisdictions.has('EU') ? 'EU' : 'IN',
    });
  }
  if (processors.length === 0) {
    processors.push(...currentChannel.thirdPartyInvolvement.processors);
  }

  // Extract Foreign Cloud Regions
  const foreignCloudRegions: string[] = [];
  if (jurisdictions.has('US')) foreignCloudRegions.push('AWS us-east-1 (US Cloud Region)');
  if (jurisdictions.has('EU')) foreignCloudRegions.push('EU Frankfurt Cloud Data Center');
  if (jurisdictions.has('SG')) foreignCloudRegions.push('Singapore ap-southeast-1 DR Zone');

  // Extract Hosting Clusters
  const hostingClusters: string[] = [];
  if (/air-gapped|k8s|kubernetes/i.test(cleanText))
    hostingClusters.push('Air-Gapped K8s Cluster');
  if (/aws|vpc/i.test(cleanText)) hostingClusters.push('AWS VPC (ap-south-1 Mumbai)');
  if (/kafka/i.test(cleanText)) hostingClusters.push('Kafka Event Mesh');
  if (hostingClusters.length === 0) {
    hostingClusters.push(...currentChannel.infrastructureComponent.hostingClusters);
  }

  const updatedChannel: IngestionChannelData = {
    rawContextNarrative: cleanText,
    contextOfProcessing: {
      businessPurpose: cleanText.slice(0, 220),
      sector,
      entityScope: usesAiMlModels ? 'AI_Launch' : 'Enterprise_Process',
      lawfulBasis: /legitimate use|sec 7/i.test(lower)
        ? 'Legitimate Use (Sec 7)'
        : 'Consent (Sec 6)',
      dataPrincipalCohort: processesChildData
        ? ['Adult Consumers', 'Children / Minors (<18)']
        : ['Adult Consumers', 'Enterprise Users'],
      processesChildData,
    },
    dataUsage: {
      processingActivities,
      usesAiMlModels,
      aiModelDetails: usesAiMlModels
        ? isHealth
          ? 'AI Diagnostic Triage Model (ISO 42001)'
          : 'Risk Scoring LLM Engine (ISO 42001 AIMS)'
        : '',
      automatedDecisioning: usesAiMlModels,
    },
    dataMovement: {
      ingressChannels,
      transitProtocols: /kafka/i.test(cleanText)
        ? ['mTLS 1.3 / REST', 'Kafka TLS / Avro']
        : ['mTLS 1.3 / REST', 'gRPC / Protobuf'],
      isEncryptedInTransit: !/unencrypted http/i.test(cleanText),
      movementCadence: /batch/i.test(cleanText)
        ? 'Micro-batch (15m)'
        : 'Real-time (<150ms)',
    },
    dataStorage: {
      repositories,
      encryptionAtRest: /hsm/i.test(cleanText) ? 'AES-256-GCM + HSM' : 'AES-256-GCM',
      primaryRegion: 'India (ap-south-1 Mumbai)',
      retentionSchedule: '7 Years Statutory / Sec 8(7) Auto-Erasure',
    },
    dataPrivacy: {
      piiCategories: isHealth
        ? ['Patient Identity PII', 'Minor (<18) EHR', 'Clinical Biometrics']
        : isFintech
        ? ['Identity PII', 'Aadhaar / PAN', 'Financial & Credit Vectors']
        : ['Customer Identity PII', 'Payment Tokens', 'Consent Artifacts'],
      consentManager: processesChildData
        ? 'Verifiable Parental Consent & Artifact Ledger (Sec 6 & Sec 9)'
        : 'Consent Manager Artifact Ledger (Sec 6(7))',
      privacyControls: [
        'PII Tokenization & Field Masking',
        'Schema Validation & DLQ Gate',
        ...(processesChildData ? ['Child Behavioral Tracking Blocker (Sec 9(2))'] : []),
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
      hostingClusters,
      securityZones: [
        'DMZ Ingress Zone',
        'mTLS 1.3 Zero-Trust Enclave',
        ...(isFintech || isRetail ? ['PCI-DSS Isolated Zone'] : []),
      ],
    },
    crossBorderComponent: {
      hasCrossBorderTransfer: hasCrossBorder,
      destinationJurisdictions: Array.from(jurisdictions),
      foreignCloudRegions,
      transferSafeguard: 'Sovereign Whitelist (Sec 16)',
    },
    trustedAppsAndSources,
    thirdPartyInvolvement: {
      hasThirdPartyProcessors: processors.length > 0,
      processors,
    },
    ropaMapping: {
      isHighVolumeProcessing: isHighVolume || true,
      ropaRecordId:
        cleanText.match(/ROPA-[A-Z0-9-]+/i)?.[0]?.toUpperCase() ||
        currentChannel.ropaMapping.ropaRecordId ||
        'ROPA-2026-ENT-01',
      estimatedVolume:
        cleanText.match(/\d+(\.\d+)?\s*M\s*(daily\s*)?(records|transactions|events)(\/day)?/i)?.[0] ||
        '2.5M records/day',
      assessedRole:
        usesAiMlModels || processesChildData || isHighVolume
          ? 'Significant Data Fiduciary'
          : 'Data Fiduciary',
      dpiaMandatory: true,
      dpoSignOffStatus: 'Ready for Sign-Off',
    },
  };

  const canonicalAst = compileIngestionChannelToPentaAst(updatedChannel);

  return {
    channel: updatedChannel,
    canonicalAst,
    source: 'deterministic-semantic',
    summary: `Ingested context into ${trustedAppsAndSources.length} Trusted Apps/Sources, ${processors.length} Third-Party Processors, and ${ canonicalAst.nodes.length } Canonical AST Nodes across ${Array.from(jurisdictions).join('/')} Sovereignty Zones.`,
  };
}

/**
 * Phase 1 Narrative-to-Canonical-AST Compiler (`extractIngestionFromNarrative`)
 * Extracts the 10-Dimension Ingestion Channel from free-form text and compiles
 * directly into self-describing `PentaNodeData` and `PentaEdgeData` AST instances.
 */
export async function extractIngestionFromNarrative(
  narrative: string,
  currentChannel: IngestionChannelData,
  systemName?: string
): Promise<{
  channel: IngestionChannelData;
  canonicalAst: { nodes: PentaNodeData[]; edges: PentaEdgeData[] };
  source: 'gemini-ai' | 'deterministic-semantic';
  summary: string;
}> {
  const res = await ingestContextWithAiOrDeterministic(narrative, currentChannel, systemName);
  const canonicalAst = compileIngestionChannelToPentaAst(res.channel);
  return {
    ...res,
    canonicalAst,
  };
}

export type AiContextTransformMode = 'rephrase' | 'polish' | 'expand';

export interface AiContextTransformResult {
  transformedNarrative: string;
  mode: AiContextTransformMode;
  engineUsed: 'gemini-ai' | 'local-llm' | 'deterministic-semantic';
  highlights: string[];
  updatedChannel?: IngestionChannelData;
}

/**
 * AI Engine Context Assistant: Rephrase, Polish, and Expand
 * Transforms the user's Context of Processing & Architecture narrative via:
 * 1. Server-side Gemini AI (/api/ai/transform-context) if BYOK key is configured,
 * 2. Local OpenAI-compatible LLM daemon (Ollama / LM Studio / Unsloth) if active,
 * 3. Deterministic Semantic Architecture Synthesizer (Air-Gapped 0ms fallback).
 */
export async function transformContextWithAiEngine(
  narrative: string,
  mode: AiContextTransformMode,
  currentChannel: IngestionChannelData,
  options?: {
    systemName?: string;
    localEndpointUrl?: string;
    localModelName?: string;
    localProvider?: string;
    autoSyncDimensions?: boolean;
  }
): Promise<AiContextTransformResult> {
  const sysName = options?.systemName || 'Enterprise Data Flow Architecture';
  const baseText =
    narrative.trim() ||
    `${sysName} processing personal and operational telemetry across ${currentChannel.dataMovement.ingressChannels.join(
      ', '
    )}.`;

  // 1. Attempt Server-Side Gemini AI Endpoint first
  try {
    const res = await fetch('/api/ai/transform-context', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        narrative: baseText,
        mode,
        currentChannel,
        systemName: sysName,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.transformedNarrative === 'string' && data.transformedNarrative.trim()) {
        const nextText = data.transformedNarrative.trim();
        let syncedChannel: IngestionChannelData | undefined;
        if (options?.autoSyncDimensions !== false) {
          const ingested = await ingestContextWithAiOrDeterministic(
            nextText,
            currentChannel,
            sysName
          );
          syncedChannel = ingested.channel;
        }
        return {
          transformedNarrative: nextText,
          mode,
          engineUsed: 'gemini-ai',
          highlights: Array.isArray(data.highlights)
            ? data.highlights
            : [`Context ${mode}d via Gemini AI Engine & synced with 10-Dimension schema.`],
          updatedChannel: syncedChannel,
        };
      }
    }
  } catch {
    // Proceed to Local LLM or Air-Gapped Deterministic Semantic Engine
  }

  // 2. Attempt Local OpenAI-Compatible Daemon (Ollama, LM Studio, Unsloth) if configured
  if (
    options?.localProvider &&
    options.localProvider !== 'airgapped-deterministic' &&
    options.localEndpointUrl &&
    options.localEndpointUrl.startsWith('http')
  ) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);
      const localPrompt =
        mode === 'rephrase'
          ? `Rephrase the following enterprise data flow context clearly and concisely, organizing it from Ingress Sources to Processing Operations to Storage Sinks. Return ONLY the rephrased paragraph:\n\n${baseText}`
          : mode === 'polish'
          ? `Polish and elevate the following enterprise architecture context with formal DPDPA 2023 statutory references (Sec 6, Sec 8(5), Sec 16), DAMA-DMBOK2 governance gates, and NIST SP 800-53 controls (SC-7, SC-8, SC-28, PT-2, SI-10). Return ONLY the polished paragraph:\n\n${baseText}`
          : `Expand the following brief enterprise data flow context into a comprehensive 5-Layer Architecture & 10-Dimension RoPA specification covering Ingress Sources, Operations/AI Models, Storage Repositories, Infrastructure Enclaves, Cross-Border Sovereignty, and Third-Party Processors. Return ONLY the expanded narrative:\n\n${baseText}`;

      const llmRes = await fetch(options.localEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: options.localModelName || 'llama3.2:latest',
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content:
                'You are an Enterprise Data Architect and Regulatory Compliance Engineer. Respond only with the improved narrative text without markdown fences or preamble.',
            },
            { role: 'user', content: localPrompt },
          ],
        }),
      });
      clearTimeout(timeoutId);

      if (llmRes.ok) {
        const json = await llmRes.json();
        const content = json?.choices?.[0]?.message?.content?.trim();
        if (content) {
          let syncedChannel: IngestionChannelData | undefined;
          if (options?.autoSyncDimensions !== false) {
            const ingested = await ingestContextWithAiOrDeterministic(
              content,
              currentChannel,
              sysName
            );
            syncedChannel = ingested.channel;
          }
          return {
            transformedNarrative: content,
            mode,
            engineUsed: 'local-llm',
            highlights: [
              `Context ${mode}d via local ${options.localProvider} daemon (${options.localModelName}).`,
            ],
            updatedChannel: syncedChannel,
          };
        }
      }
    } catch {
      // Fall back to deterministic semantic transformer
    }
  }

  // 3. Deterministic Semantic AI Context Transformer (Air-Gapped Zero-Latency Engine)
  const preIngest = await ingestContextWithAiOrDeterministic(baseText, currentChannel, sysName);
  const ch = preIngest.channel;

  const ingressList =
    ch.dataMovement.ingressChannels.length > 0
      ? ch.dataMovement.ingressChannels.join(', ')
      : 'Customer Onboarding Portal and Enterprise API Gateway';
  const opsList =
    ch.dataUsage.processingActivities.length > 0
      ? ch.dataUsage.processingActivities.join(', ')
      : 'Schema Validation Gate, PII Tokenization & Field Masking';
  const repoList =
    ch.dataStorage.repositories.length > 0
      ? ch.dataStorage.repositories.join(' and ')
      : 'Core Production DB (PostgreSQL) and Enterprise Analytics Lake (S3)';
  const piiList =
    ch.dataPrivacy.piiCategories.length > 0
      ? ch.dataPrivacy.piiCategories.join(', ')
      : 'Identity PII, Financial Vectors, and Consent Artifacts';
  const clusters =
    ch.infrastructureComponent.hostingClusters.length > 0
      ? ch.infrastructureComponent.hostingClusters.join(' & ')
      : 'Air-Gapped K8s Cluster & AWS VPC (ap-south-1 Mumbai)';
  const zones =
    ch.infrastructureComponent.securityZones.length > 0
      ? ch.infrastructureComponent.securityZones.join(', ')
      : 'DMZ Ingress Zone and mTLS 1.3 Zero-Trust Enclave';
  const processors =
    ch.thirdPartyInvolvement.processors.length > 0
      ? ch.thirdPartyInvolvement.processors.map((p) => `${p.name} (${p.destinationCountry})`).join(', ')
      : 'Cloud Audit & SIEM Processor (IN)';

  let transformedNarrative = baseText;
  let highlights: string[] = [];

  if (mode === 'rephrase') {
    transformedNarrative = `${sysName} [${ch.contextOfProcessing.sector} · ${ch.ropaMapping.estimatedVolume}]: Ingests ${piiList} from ${ingressList} over ${ch.dataMovement.transitProtocols.join(
      ' and '
    )} (${ch.dataMovement.movementCadence}). In-flight payloads traverse ${opsList}${
      ch.dataUsage.usesAiMlModels && ch.dataUsage.aiModelDetails
        ? ` alongside ${ch.dataUsage.aiModelDetails}`
        : ''
    } before persisting into ${repoList} within ${ch.dataStorage.primaryRegion} across ${clusters}. External processor handoffs to ${processors} are governed under ${ch.contextOfProcessing.lawfulBasis}.`;

    highlights = [
      'Restructured narrative into canonical Source → Operation → Sink lineage order.',
      'Consolidated ingress protocols, cadence SLAs, and target storage repositories.',
    ];
  } else if (mode === 'polish') {
    const childClause = ch.contextOfProcessing.processesChildData
      ? ' Enforces DPDPA Section 9(1) Verifiable Parental Consent and Section 9(2) Child Behavioral Tracking Prohibition [NIST PT-2, SI-19].'
      : '';
    const crossBorderClause = ch.crossBorderComponent.hasCrossBorderTransfer
      ? ` Cross-border replication to [${ch.crossBorderComponent.destinationJurisdictions.join(
          ', '
        )}] is restricted under DPDPA Section 16 (${ch.crossBorderComponent.transferSafeguard}) and NIST CA-3 / SA-9 boundary controls.`
      : ` Data residency is strictly localized within ${ch.dataStorage.primaryRegion} under sovereign enclave policy.`;

    transformedNarrative = `${sysName} operates as a governed ${ch.ropaMapping.assessedRole} architecture (${ch.ropaMapping.ropaRecordId}, ${ch.ropaMapping.estimatedVolume}) processing ${piiList} under DPDPA 2023 ${ch.contextOfProcessing.lawfulBasis} via ${ch.dataPrivacy.consentManager} [NIST PT-2, PT-4]. Ingress traffic from ${ingressList} is cryptographically authenticated over ${ch.dataMovement.transitProtocols[0] || 'mTLS 1.3'} [NIST SC-8, IA-2] into ${zones} [NIST SC-7]. Pipeline operations execute ${opsList}${
      ch.dataUsage.usesAiMlModels ? ` and ISO/IEC 42001 governed ${ch.dataUsage.aiModelDetails}` : ''
    } [NIST SI-10, RA-3] prior to committing records to ${repoList} protected by ${ch.dataStorage.encryptionAtRest} [DPDPA Sec 8(5) · NIST SC-28, SC-12] with ${ch.dataStorage.retentionSchedule}.${childClause}${crossBorderClause} Third-party disclosures to ${processors} are bound by signed DPDPA Section 8(2) Data Processor Agreements.`;

    highlights = [
      'Embedded DPDPA 2023 statutory citations (Sec 6, Sec 8(2), Sec 8(5), Sec 9, Sec 16).',
      'Mapped NIST SP 800-53 Rev 5 controls (SC-7, SC-8, SC-28, PT-2, SI-10, CA-3) & DAMA gates.',
    ];
  } else {
    // mode === 'expand'
    const foreignClause =
      ch.crossBorderComponent.hasCrossBorderTransfer &&
      ch.crossBorderComponent.foreignCloudRegions.length > 0
        ? `Cross-Border Egress & Sovereignty (Dimension 07): Replicates governed vectors across [${ch.crossBorderComponent.destinationJurisdictions.join(
            ', '
          )}] into ${ch.crossBorderComponent.foreignCloudRegions.join(
            ' and '
          )} under ${ch.crossBorderComponent.transferSafeguard} (DPDPA Sec 16, NIST CA-3).`
        : `Sovereign Localization (Dimension 07): 100% localized within ${ch.dataStorage.primaryRegion} with zero unauthorized cross-border egress.`;

    transformedNarrative = [
      `1. Context & RoPA Scope (Dimensions 01 & 10): ${sysName} is a ${ch.ropaMapping.assessedRole} pipeline (${ch.ropaMapping.ropaRecordId}) in sector ${ch.contextOfProcessing.sector} processing ${ch.ropaMapping.estimatedVolume} of ${piiList} for cohorts [${ch.contextOfProcessing.dataPrincipalCohort.join(
        ', '
      )}] under ${ch.contextOfProcessing.lawfulBasis}.`,
      `2. Ingress Sources & Transit (Dimensions 03 & 08): Collects real-time payloads from ${ingressList} over ${ch.dataMovement.transitProtocols.join(
        ', '
      )} at ${ch.dataMovement.movementCadence} cadence with mandatory TLS/mTLS 1.3 transport encryption [NIST SC-8, IA-2].`,
      `3. Operations, Privacy & AI Governance (Dimensions 02 & 05): Enforces ${ch.dataPrivacy.consentManager}, ${opsList}, and ${ch.dataPrivacy.privacyControls.join(
        ', '
      )}${
        ch.dataUsage.usesAiMlModels
          ? `, feeding ${ch.dataUsage.aiModelDetails || 'Enterprise Risk Scoring AI Model (ISO 42001)'}`
          : ''
      } [NIST SI-10, PT-2, SI-19].`,
      `4. Storage Sinks & Infrastructure Enclaves (Dimensions 04 & 06): Persists validated records into ${repoList} hosted on ${clusters} across ${zones} with ${ch.dataStorage.encryptionAtRest} at rest [DPDPA Sec 8(5), NIST SC-28] and ${ch.dataStorage.retentionSchedule}.`,
      `5. ${foreignClause} Third-Party Processors (Dimension 09): Integrates ${processors} under signed DPDPA Section 8(2) DPAs [NIST SA-9].`,
    ].join(' ');

    highlights = [
      'Expanded brief context into a full 5-Layer & 10-Dimension architectural specification.',
      'Added explicit coverage for RoPA Volume, Cryptographic Enclaves, Sovereignty & TPRM.',
    ];
  }

  const finalIngest =
    options?.autoSyncDimensions !== false
      ? await ingestContextWithAiOrDeterministic(transformedNarrative, ch, sysName)
      : undefined;

  return {
    transformedNarrative,
    mode,
    engineUsed: 'deterministic-semantic',
    highlights,
    updatedChannel: finalIngest ? finalIngest.channel : ch,
  };
}


