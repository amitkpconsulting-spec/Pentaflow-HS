/**
 * Phase 5 — Enterprise Flow & Template Storage (IndexedDB Backed)
 * Manages built-in archetypes and user-created custom data flow templates
 * via the lossless asynchronous IndexedDB repository (`src/utils/storage/indexedDbStore.ts`).
 */

import { AssessmentPreset, ENTERPRISE_ASSESSMENT_PRESETS } from '../data/sampleAssessments';
import { AssessmentInputPayload } from '../types/dfd';
import {
  hydrateIndexedDbFlowStore,
  getCachedCustomFlows,
  putCustomFlowInIndexedDb,
  removeCustomFlowFromIndexedDb,
} from './storage/indexedDbStore';

/**
 * Initializes and hydrates the IndexedDB flow store on application boot
 */
export async function initFlowStorageFromIndexedDb(): Promise<AssessmentPreset[]> {
  await hydrateIndexedDbFlowStore();
  return getAllFlowTemplates();
}

export function getCustomFlows(): AssessmentPreset[] {
  return getCachedCustomFlows();
}

export function getAllFlowTemplates(): AssessmentPreset[] {
  const custom = getCustomFlows();
  return [...custom, ...ENTERPRISE_ASSESSMENT_PRESETS];
}

export function saveCustomFlow(flow: AssessmentPreset): AssessmentPreset[] {
  void putCustomFlowInIndexedDb(flow);
  return getCustomFlows();
}

export function deleteCustomFlow(id: string): AssessmentPreset[] {
  void removeCustomFlowFromIndexedDb(id);
  return getCustomFlows();
}

export function createNewFlowTemplate(params: {
  name: string;
  badge: string;
  category: string;
  description: string;
  classificationLevel?: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED_PII';
  environment?: 'air-gapped-production' | 'on-prem-dmz' | 'classified' | 'hybrid-vpc';
  initialPayload?: AssessmentInputPayload;
  cloneCurrent?: boolean;
}): AssessmentPreset {
  const id = `custom-flow-${Date.now()}`;
  const assessmentId = `FLOW-${Date.now().toString().slice(-6)}`;

  let payload: AssessmentInputPayload;

  if (params.cloneCurrent && params.initialPayload) {
    payload = {
      ...JSON.parse(JSON.stringify(params.initialPayload)),
      metadata: {
        ...params.initialPayload.metadata,
        systemName: params.name,
        assessmentId,
        classificationLevel:
          params.classificationLevel ||
          params.initialPayload.metadata?.classificationLevel ||
          'INTERNAL',
        environment:
          params.environment ||
          params.initialPayload.metadata?.environment ||
          'air-gapped-production',
      },
    };
  } else {
    payload = {
      source: ['Client Portal Ingress', 'Partner API Gateway'],
      child: ['Enterprise Core DB', 'Audit Ledger Store'],
      infra: ['DMZ Boundary Cluster', 'Secure Core Enclave'],
      operations: ['Schema & Format Validation', 'Data Scrubbing & Tokenization'],
      architecture: ['Ingress Perimeter Zone', 'mTLS 1.3 Encryption Boundary'],
      metadata: {
        systemName: params.name,
        assessmentId,
        classificationLevel: params.classificationLevel || 'INTERNAL',
        environment: params.environment || 'air-gapped-production',
        notes: params.description,
      },
    };
  }

  const newPreset: AssessmentPreset = {
    id,
    name: params.name,
    badge: params.badge || params.name.slice(0, 14),
    category: params.category || 'Custom Enterprise Flows',
    description: params.description || 'Custom enterprise data flow architecture.',
    payload,
  };

  saveCustomFlow(newPreset);
  return newPreset;
}
