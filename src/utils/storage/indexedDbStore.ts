/**
 * Phase 5 — Lossless IndexedDB Repository Layer (`indexedDbStore.ts`)
 *
 * Replaces `localStorage` (~5 MB quota limit) with an asynchronous, non-blocking
 * IndexedDB storage engine capable of storing large canvas snapshots, manual vector
 * coordinates, canonical `PentaNodeData` ASTs, full NIST SP 800-53 OSCAL catalogs,
 * and JSON/Mermaid governance dossiers with zero data loss.
 */

import { AssessmentPreset } from '../../data/sampleAssessments';
import {
  AssessmentInputPayload,
  CustomDfdNode,
  CustomDfdEdge,
  PentaNodeData,
  PentaEdgeData,
} from '../../types/dfd';

const DB_NAME = 'PentaFlowUnifiedGraphDB';
const DB_VERSION = 1;

const STORE_CUSTOM_FLOWS = 'custom_flows';
const STORE_GRAPH_SNAPSHOTS = 'graph_snapshots';
const STORE_GOVERNANCE_ARTIFACTS = 'governance_artifacts';

const LEGACY_LOCALSTORAGE_KEYS = [
  'enterprise_dfd_custom_flow_templates',
  'pentaflow_saved_flows_v1',
];

export interface PersistedGraphSnapshot {
  assessmentId: string;
  systemName: string;
  updatedAt: string;
  nodes: CustomDfdNode[];
  edges: CustomDfdEdge[];
  canonicalAst?: {
    nodes: PentaNodeData[];
    edges: PentaEdgeData[];
  };
  pinnedNodeIds: string[];
}

export interface PersistedGovernanceArtifact {
  id: string;
  assessmentId: string;
  createdAt: string;
  format: 'json' | 'mermaid' | 'markdown' | 'oscal';
  title: string;
  payload: string | Record<string, unknown>;
}

// In-memory hydrated cache for zero-latency synchronous reads after IndexedDB boot
let inMemoryCustomFlowsCache: AssessmentPreset[] = [];
let isHydrated = false;
let dbPromise: Promise<IDBDatabase> | null = null;

/**
 * Opens and initializes the PentaFlow IndexedDB database
 */
function openPentaFlowDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this environment.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(STORE_CUSTOM_FLOWS)) {
        db.createObjectStore(STORE_CUSTOM_FLOWS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GRAPH_SNAPSHOTS)) {
        db.createObjectStore(STORE_GRAPH_SNAPSHOTS, { keyPath: 'assessmentId' });
      }
      if (!db.objectStoreNames.contains(STORE_GOVERNANCE_ARTIFACTS)) {
        const artifactStore = db.createObjectStore(STORE_GOVERNANCE_ARTIFACTS, {
          keyPath: 'id',
        });
        artifactStore.createIndex('by_assessment', 'assessmentId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });

  return dbPromise;
}

/**
 * Hydrates the in-memory flow cache from IndexedDB and migrates any legacy localStorage items
 */
export async function hydrateIndexedDbFlowStore(): Promise<AssessmentPreset[]> {
  try {
    const db = await openPentaFlowDb();

    // 1. Read existing records from IndexedDB `custom_flows`
    const existingFlows = await new Promise<AssessmentPreset[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_FLOWS, 'readonly');
      const store = tx.objectStore(STORE_CUSTOM_FLOWS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as AssessmentPreset[]) || []);
      req.onerror = () => reject(req.error);
    });

    // 2. Check legacy localStorage keys and migrate if needed
    const migratedFlows: AssessmentPreset[] = [];
    for (const key of LEGACY_LOCALSTORAGE_KEYS) {
      try {
        const raw = window.localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (
                item &&
                item.id &&
                !existingFlows.some((f) => f.id === item.id) &&
                !migratedFlows.some((f) => f.id === item.id)
              ) {
                migratedFlows.push(item as AssessmentPreset);
              }
            }
          }
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore malformed legacy localStorage data
      }
    }

    if (migratedFlows.length > 0) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CUSTOM_FLOWS, 'readwrite');
        const store = tx.objectStore(STORE_CUSTOM_FLOWS);
        migratedFlows.forEach((f) => store.put(f));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    inMemoryCustomFlowsCache = [...migratedFlows, ...existingFlows];
    isHydrated = true;
    return inMemoryCustomFlowsCache;
  } catch (err) {
    console.warn('IndexedDB hydration warning:', err);
    isHydrated = true;
    return inMemoryCustomFlowsCache;
  }
}

/**
 * Synchronously returns the hydrated custom flows cache
 */
export function getCachedCustomFlows(): AssessmentPreset[] {
  return inMemoryCustomFlowsCache;
}

/**
 * Asynchronously saves or updates a custom flow in IndexedDB and updates the in-memory cache
 */
export async function putCustomFlowInIndexedDb(
  flow: AssessmentPreset
): Promise<AssessmentPreset[]> {
  const existingIdx = inMemoryCustomFlowsCache.findIndex((f) => f.id === flow.id);
  if (existingIdx >= 0) {
    inMemoryCustomFlowsCache = [
      ...inMemoryCustomFlowsCache.slice(0, existingIdx),
      flow,
      ...inMemoryCustomFlowsCache.slice(existingIdx + 1),
    ];
  } else {
    inMemoryCustomFlowsCache = [flow, ...inMemoryCustomFlowsCache];
  }

  try {
    const db = await openPentaFlowDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_FLOWS, 'readwrite');
      const store = tx.objectStore(STORE_CUSTOM_FLOWS);
      store.put(flow);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to persist custom flow to IndexedDB:', err);
  }

  return inMemoryCustomFlowsCache;
}

/**
 * Asynchronously deletes a custom flow from IndexedDB and updates the in-memory cache
 */
export async function removeCustomFlowFromIndexedDb(
  flowId: string
): Promise<AssessmentPreset[]> {
  inMemoryCustomFlowsCache = inMemoryCustomFlowsCache.filter((f) => f.id !== flowId);

  try {
    const db = await openPentaFlowDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_FLOWS, 'readwrite');
      const store = tx.objectStore(STORE_CUSTOM_FLOWS);
      store.delete(flowId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to delete custom flow from IndexedDB:', err);
  }

  return inMemoryCustomFlowsCache;
}

/**
 * Asynchronously persists a lossless Canvas Graph Snapshot (including manual vector coordinates,
 * canonical ASTs, and pinned node IDs) to IndexedDB
 */
export async function saveGraphSnapshotToIndexedDb(
  snapshot: PersistedGraphSnapshot
): Promise<void> {
  try {
    const db = await openPentaFlowDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_GRAPH_SNAPSHOTS, 'readwrite');
      const store = tx.objectStore(STORE_GRAPH_SNAPSHOTS);
      store.put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to save graph snapshot to IndexedDB:', err);
  }
}

/**
 * Asynchronously loads a persisted Canvas Graph Snapshot by assessmentId from IndexedDB
 */
export async function loadGraphSnapshotFromIndexedDb(
  assessmentId: string
): Promise<PersistedGraphSnapshot | null> {
  try {
    const db = await openPentaFlowDb();
    return await new Promise<PersistedGraphSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_GRAPH_SNAPSHOTS, 'readonly');
      const store = tx.objectStore(STORE_GRAPH_SNAPSHOTS);
      const req = store.get(assessmentId);
      req.onsuccess = () => resolve((req.result as PersistedGraphSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Asynchronously archives a Governance / OSCAL / Mermaid / JSON artifact into IndexedDB
 */
export async function saveGovernanceArtifactToIndexedDb(
  artifact: PersistedGovernanceArtifact
): Promise<void> {
  try {
    const db = await openPentaFlowDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_GOVERNANCE_ARTIFACTS, 'readwrite');
      const store = tx.objectStore(STORE_GOVERNANCE_ARTIFACTS);
      store.put(artifact);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to archive governance artifact to IndexedDB:', err);
  }
}

export function isIndexedDbHydrated(): boolean {
  return isHydrated;
}

export interface PersistedWizardDraft {
  id: string;
  step: 1 | 2 | 3 | 4 | 5;
  payload: AssessmentInputPayload;
  savedAt: string;
}

const WIZARD_DRAFT_ARTIFACT_ID = 'pentaflow-active-wizard-draft';

/**
 * Saves the current Setup Wizard draft (step + AssessmentInputPayload) to IndexedDB
 */
export async function saveWizardDraftToIndexedDb(
  step: 1 | 2 | 3 | 4 | 5,
  payload: AssessmentInputPayload
): Promise<boolean> {
  const draft: PersistedWizardDraft = {
    id: WIZARD_DRAFT_ARTIFACT_ID,
    step,
    payload,
    savedAt: new Date().toISOString(),
  };

  try {
    await saveGovernanceArtifactToIndexedDb({
      id: WIZARD_DRAFT_ARTIFACT_ID,
      assessmentId: payload.metadata?.assessmentId || 'wizard-draft',
      createdAt: draft.savedAt,
      format: 'json',
      title: `Setup Wizard Draft (${payload.metadata?.systemName || 'Untitled'})`,
      payload: draft as unknown as Record<string, unknown>,
    });
    return true;
  } catch (err) {
    console.warn('Failed to save wizard draft to IndexedDB:', err);
    return false;
  }
}

/**
 * Loads the most recent Setup Wizard draft from IndexedDB if available
 */
export async function loadWizardDraftFromIndexedDb(): Promise<PersistedWizardDraft | null> {
  try {
    const db = await openPentaFlowDb();
    return await new Promise<PersistedWizardDraft | null>((resolve, reject) => {
      const tx = db.transaction(STORE_GOVERNANCE_ARTIFACTS, 'readonly');
      const store = tx.objectStore(STORE_GOVERNANCE_ARTIFACTS);
      const req = store.get(WIZARD_DRAFT_ARTIFACT_ID);
      req.onsuccess = () => {
        const artifact = req.result as PersistedGovernanceArtifact | undefined;
        if (artifact && artifact.payload && typeof artifact.payload === 'object') {
          resolve(artifact.payload as unknown as PersistedWizardDraft);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

