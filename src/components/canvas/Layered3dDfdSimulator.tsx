/**
 * 3D Layer-by-Layer Data Flow Diagram (DFD) Spatial Simulator
 *
 * Simulates the enterprise Data Flow Diagram in interactive 3D space across 5 vertical architectural strata:
 * - Base Layer (Layer 0): Infrastructure & Cloud Compute Substrate (VPCs, Clusters, HSMs)
 * - First Layer (Layer 1): Architecture & Zero-Trust Security Boundaries (DMZ, Private Core, Cross-Border Zones)
 * - Second Layer (Layer 2): Flow Sources & Trusted Ingress Channels (Portals, Mobile Apps, APIs)
 * - Third Layer (Layer 3): Business Operations, Schema Validators & Privacy Gates (Masking, Consent, AI Pipelines)
 * - Fourth Layer (Layer 4): Child Sinks, Storage Repositories & Audit Vaults (OLTP, Warehouses, DLQs)
 *
 * Features:
 * - Step-by-step Layer Simulation (Progressive Stack build-up or Single-Layer Isolation)
 * - Auto-Step Layer Sequencer (animates Base -> L1 -> L2 -> L3 -> L4 with smooth camera choreography)
 * - Dynamic Exploded View Vertical Separation Slider with exponential damping
 * - Live 3D Data Contract Conduits & Packet Flow Simulation
 * - NIST SP 800-53 Rev 5 / DAMA DQ Compliance Severity 3D Material Overlay
 * - Interactive 3D Raycasting for Node Inspection & Lineage Tracing
 */

import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CustomDfdNode, CustomDfdEdge } from '../../types/dfd';
import { evaluateNodeNistOverlay } from '../../utils/nistOscalEngine';
import {
  EnterpriseFlowMode,
  ENTERPRISE_FLOW_MODES,
} from '../../utils/multiFlowPerspectiveEngine';
import {
  Layers,
  Play,
  Pause,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  ShieldCheck,
  Box,
  Eye,
  Sliders,
  Maximize2,
  X,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';

export interface Layered3dDfdSimulatorProps {
  nodes: CustomDfdNode[];
  edges: CustomDfdEdge[];
  systemName?: string;
  showNistOverlay: boolean;
  onToggleNistOverlay: () => void;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  tracedSourceId: string | null;
  lineageNodeIds?: Set<string> | null;
  onExit3dMode: () => void;
  activeFlowMode?: EnterpriseFlowMode;
  onChangeFlowMode?: (mode: EnterpriseFlowMode) => void;
}

export interface LayerDefinition {
  index: number;
  id: 'base' | 'layer1' | 'layer2' | 'layer3' | 'layer4';
  shortLabel: string;
  title: string;
  subtitle: string;
  accentHex: string;
  plateColorHex: number;
  rimColorHex: number;
  baseY: number;
}

export const DFD_3D_LAYERS: LayerDefinition[] = [
  {
    index: 0,
    id: 'base',
    shortLabel: 'Base Layer',
    title: 'Base Layer · Infrastructure & Cloud Substrate',
    subtitle: 'Physical/Cloud VPCs, Compute Clusters, Regional Hosting & Hardware HSM Foundation',
    accentHex: '#64748B',
    plateColorHex: 0x1e293b,
    rimColorHex: 0x64748b,
    baseY: -10,
  },
  {
    index: 1,
    id: 'layer1',
    shortLabel: '1st Layer',
    title: 'First Layer · Trust Boundaries & Security Zones',
    subtitle: 'Zero-Trust DMZ, Private Subnets, PCI/PII Enclaves & Cross-Border Envelopes',
    accentHex: '#8B5CF6',
    plateColorHex: 0x2e1065,
    rimColorHex: 0x8b5cf6,
    baseY: -5,
  },
  {
    index: 2,
    id: 'layer2',
    shortLabel: '2nd Layer',
    title: 'Second Layer · Flow Sources & Ingress Channels',
    subtitle: 'Trusted Applications, Portals, Partner Webhooks & Telemetry Producers',
    accentHex: '#6366F1',
    plateColorHex: 0x1e1b4b,
    rimColorHex: 0x6366f1,
    baseY: 0,
  },
  {
    index: 3,
    id: 'layer3',
    shortLabel: '3rd Layer',
    title: 'Third Layer · Operations, Validators & Privacy Gates',
    subtitle: 'Schema Gateways, PII Tokenization/Masking, Consent Orchestration & AI Engines',
    accentHex: '#F59E0B',
    plateColorHex: 0x451a03,
    rimColorHex: 0xf59e0b,
    baseY: 5,
  },
  {
    index: 4,
    id: 'layer4',
    shortLabel: '4th Layer',
    title: 'Fourth Layer · Child Sinks, Vaults & Data Repositories',
    subtitle: 'Encrypted OLTP Databases, Data Warehouses, Dead-Letter Queues & Audit Sinks',
    accentHex: '#10B981',
    plateColorHex: 0x064e3b,
    rimColorHex: 0x10b981,
    baseY: 10,
  },
];

// Pre-allocated math helpers at module scope to guarantee zero GC in the animation loop
const _vec3 = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

/**
 * Software WebGL detection from GPU renderer string (never user-agent).
 */
const isSoftwareGl = (() => {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

/**
 * Assigns any DFD node to one of the 5 vertical layers (0..4)
 */
export function resolveNodeLayerIndex(node: CustomDfdNode): number {
  if (node.type === 'group' || node.type === 'infraGroup') {
    if (node.data.category === 'Infra') return 0; // Base Layer
    return 1; // First Layer (Architecture / Trust Boundary)
  }
  if (node.type === 'sourceNode' || node.data.category === 'Source') {
    return 2; // Second Layer
  }
  if (node.type === 'operationNode' || node.data.category === 'Operations') {
    return 3; // Third Layer
  }
  if (node.type === 'childNode' || node.data.category === 'Child') {
    return 4; // Fourth Layer
  }
  return 3;
}

/**
 * Creates a crisp procedural CanvasTexture for 3D node placards and layer titles
 */
function createLabelTexture(
  renderer: THREE.WebGLRenderer,
  title: string,
  subtitle: string,
  badgeText: string,
  accentColor: string,
  statusColor?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // Background plate
  ctx.fillStyle = 'rgba(9, 13, 26, 0.94)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 180, 20);
  ctx.fill();

  // Outer border
  ctx.lineWidth = 4;
  ctx.strokeStyle = statusColor || accentColor;
  ctx.beginPath();
  ctx.roundRect(6, 6, 500, 180, 20);
  ctx.stroke();

  // Top header bar
  ctx.fillStyle = statusColor || accentColor;
  ctx.beginPath();
  ctx.roundRect(22, 22, 16, 16, 4);
  ctx.fill();

  // Badge text
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = statusColor || accentColor;
  ctx.fillText(badgeText.slice(0, 32), 48, 37);

  // Primary Title
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#F8FAFC';
  const cleanTitle = title.length > 26 ? title.slice(0, 25) + '…' : title;
  ctx.fillText(cleanTitle, 24, 92);

  // Subtitle / Protocol / DQ info
  ctx.font = '500 21px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94A3B8';
  const cleanSub = subtitle.length > 36 ? subtitle.slice(0, 35) + '…' : subtitle;
  ctx.fillText(cleanSub, 24, 138);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a procedural grid texture for each horizontal layer deck
 */
function createLayerGridTexture(
  renderer: THREE.WebGLRenderer,
  accentHex: string,
  layerLabel: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle fine sub-grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Major grid lines
  ctx.strokeStyle = accentHex + '33';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Corner watermark on deck
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = accentHex + '88';
  ctx.fillText(layerLabel.toUpperCase(), 20, 488);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1.4);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

/**
 * Builds a composite 4-7 part 3D model (`THREE.Group`) for a specific node based on its layer
 */
function buildCompositeNodeGroup(
  layerIndex: number,
  primaryHex: number,
  secondaryHex: number,
  isSelected: boolean
): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    metalness: 0.78,
    roughness: 0.24,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.45,
    roughness: 0.55,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: secondaryHex,
    emissiveIntensity: isSelected ? 0.85 : 0.35,
    metalness: 0.3,
    roughness: 0.2,
  });

  if (layerIndex === 0) {
    // Base Layer: Infrastructure Rack / Compute Substrate Unit (5 parts)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 1.8), trimMat);
    plinth.position.y = 0.125;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const serverBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1.4), bodyMat);
    serverBody.position.y = 0.7;
    serverBody.castShadow = true;
    group.add(serverBody);

    // 3 cooling blades / LED rails
    for (let i = -1; i <= 1; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.12), accentMat);
      blade.position.set(0, 0.55 + (i + 1) * 0.22, 0.72);
      group.add(blade);
    }
  } else if (layerIndex === 1) {
    // First Layer: Security Zone / Trust Boundary Pylon (5 parts)
    const baseHex = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.24, 6), trimMat);
    baseHex.position.y = 0.12;
    baseHex.castShadow = true;
    group.add(baseHex);

    const shieldCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), bodyMat);
    shieldCore.position.y = 1.05;
    shieldCore.castShadow = true;
    group.add(shieldCore);

    const guardRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.08, 12, 32), accentMat);
    guardRing.rotation.x = Math.PI / 2;
    guardRing.position.y = 1.05;
    group.add(guardRing);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 0.25, 6), trimMat);
    topCap.position.y = 1.9;
    group.add(topCap);
  } else if (layerIndex === 2) {
    // Second Layer: Flow Source Ingress Tower (5 parts)
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.3, 8), trimMat);
    pedestal.position.y = 0.15;
    pedestal.castShadow = true;
    group.add(pedestal);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 1.1, 8), bodyMat);
    mast.position.y = 0.85;
    mast.castShadow = true;
    group.add(mast);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.09, 12, 24), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.15;
    group.add(collar);

    const emitterDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      accentMat
    );
    emitterDome.position.y = 1.4;
    group.add(emitterDome);
  } else if (layerIndex === 3) {
    // Third Layer: Business Operation / Validator / Masking Reactor (6 parts)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 2.0), trimMat);
    chassis.position.y = 0.15;
    chassis.castShadow = true;
    group.add(chassis);

    const coreCube = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 1.25), bodyMat);
    coreCube.position.y = 0.95;
    coreCube.rotation.y = Math.PI / 4;
    coreCube.castShadow = true;
    group.add(coreCube);

    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 12, 32), accentMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.95;
    group.add(outerRing);

    const verticalRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 10, 24), trimMat);
    verticalRing.position.y = 0.95;
    group.add(verticalRing);

    const topBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), accentMat);
    topBeacon.position.y = 1.85;
    group.add(topBeacon);
  } else {
    // Fourth Layer: Child Sink / Data Storage Vault Silo (6 parts)
    const vaultBase = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.4, 0.28, 24), trimMat);
    vaultBase.position.y = 0.14;
    vaultBase.castShadow = true;
    group.add(vaultBase);

    // 3 Stacked Database Platters with metallic bevel rings
    for (let p = 0; p < 3; p++) {
      const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.36, 24), bodyMat);
      platter.position.y = 0.48 + p * 0.46;
      platter.castShadow = true;
      group.add(platter);

      const platterRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.05, 10, 28), accentMat);
      platterRing.rotation.x = Math.PI / 2;
      platterRing.position.y = 0.48 + p * 0.46;
      group.add(platterRing);
    }

    const lockCap = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 0.2, 16), trimMat);
    lockCap.position.y = 1.75;
    group.add(lockCap);
  }

  return group;
}

interface PacketInstance {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  progress: number;
  speed: number;
  sourceLayer: number;
  targetLayer: number;
}

export const Layered3dDfdSimulator: React.FC<Layered3dDfdSimulatorProps> = ({
  nodes,
  edges,
  systemName = 'Enterprise Data Flow Architecture',
  showNistOverlay,
  onToggleNistOverlay,
  selectedNodeId,
  onSelectNode,
  tracedSourceId,
  lineageNodeIds,
  onExit3dMode,
  activeFlowMode = 'data_flow',
  onChangeFlowMode,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Layer simulation state
  // activeLayer: null = All 5 Layers visible; 0..4 = specific layer selected
  const [activeLayer, setActiveLayer] = useState<number | null>(null);
  // stackMode: 'progressive' builds Base -> ActiveLayer; 'isolate' highlights only ActiveLayer
  const [stackMode, setStackMode] = useState<'progressive' | 'isolate'>('progressive');
  // Auto-stepping layer sequencer
  const [isAutoStepping, setIsAutoStepping] = useState<boolean>(false);
  // Exploded vertical spacing multiplier (0.6x compact to 2.0x expanded)
  const [layerSpread, setLayerSpread] = useState<number>(1.15);
  // Packet flow speed multiplier
  const [packetSpeed, setPacketSpeed] = useState<number>(1.0);
  // Collapsible bottom dock (Zen mode)
  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);
  // Hovered node tooltip state
  const [hoveredNodeInfo, setHoveredNodeInfo] = useState<{
    id: string;
    label: string;
    layerTitle: string;
    category: string;
    statusText: string;
    statusHex: string;
  } | null>(null);

  // Synthesize nodes per layer (including synthesized Base/Layer 1 items if graph has none)
  const layerBuckets = useMemo(() => {
    const buckets: Record<number, CustomDfdNode[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
    };

    nodes.forEach((n) => {
      const idx = resolveNodeLayerIndex(n);
      buckets[idx].push(n);
    });

    // Ensure Base Layer (Layer 0) always has a foundational representation even if user only created trust zones
    if (buckets[0].length === 0) {
      buckets[0].push(
        {
          id: '__synth_base_vpc',
          type: 'group',
          position: { x: 100, y: 100 },
          data: {
            label: 'Primary Cloud VPC Substrate',
            category: 'Infra',
            description: 'Core Cloud Compute & Regional Network Backbone',
            metadata: {
              cloudProvider: 'AWS / Hybrid Cloud',
              encryptionAtRest: 'AES-256-GCM (HSM)',
              dataClassification: 'CONFIDENTIAL',
            },
          },
        },
        {
          id: '__synth_base_kms',
          type: 'group',
          position: { x: 450, y: 100 },
          data: {
            label: 'FIPS 140-3 KMS & Audit Telemetry Bus',
            category: 'Infra',
            description: 'Hardware Root of Trust & Immutable Log Collector',
            metadata: {
              cloudProvider: 'Dedicated HSM Cluster',
              encryptionAtRest: 'FIPS 140-3 Level 3',
              dataClassification: 'RESTRICTED_PII',
            },
          },
        }
      );
    }

    return buckets;
  }, [nodes]);

  // Auto-Step sequencer timer (cycles Base Layer -> L1 -> L2 -> L3 -> L4 -> All)
  useEffect(() => {
    if (!isAutoStepping) return;
    const timer = window.setInterval(() => {
      setActiveLayer((prev) => {
        if (prev === null) return 0;
        if (prev >= 4) return null;
        return prev + 1;
      });
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isAutoStepping]);

  // Keyboard shortcut 'H' to collapse/expand bottom dock
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setIsDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setActiveLayer(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Mutable simulation refs shared with the Three.js animation loop without re-creating the WebGL context
  const simStateRef = useRef({
    activeLayer,
    stackMode,
    layerSpread,
    packetSpeed,
    showNistOverlay,
    selectedNodeId,
    tracedSourceId,
    lineageNodeIds,
  });

  useEffect(() => {
    simStateRef.current = {
      activeLayer,
      stackMode,
      layerSpread,
      packetSpeed,
      showNistOverlay,
      selectedNodeId,
      tracedSourceId,
      lineageNodeIds,
    };
  }, [
    activeLayer,
    stackMode,
    layerSpread,
    packetSpeed,
    showNistOverlay,
    selectedNodeId,
    tracedSourceId,
    lineageNodeIds,
  ]);

  // Camera preset trigger ref
  const cameraPresetRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(24, 16, 28),
    target: new THREE.Vector3(0, 0, 0),
  });

  const triggerCameraPreset = useCallback(
    (preset: 'iso' | 'front' | 'top' | 'layerFocus', layerIdx?: number | null) => {
      const spread = simStateRef.current.layerSpread;
      if (preset === 'layerFocus' && typeof layerIdx === 'number') {
        const yTarget = DFD_3D_LAYERS[layerIdx].baseY * spread;
        cameraPresetRef.current = {
          active: true,
          pos: new THREE.Vector3(18, yTarget + 7, 22),
          target: new THREE.Vector3(0, yTarget, 0),
        };
      } else if (preset === 'front') {
        cameraPresetRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 2, 34),
          target: new THREE.Vector3(0, 0, 0),
        };
      } else if (preset === 'top') {
        cameraPresetRef.current = {
          active: true,
          pos: new THREE.Vector3(0, 38, 4),
          target: new THREE.Vector3(0, 0, 0),
        };
      } else {
        cameraPresetRef.current = {
          active: true,
          pos: new THREE.Vector3(24, 16, 28),
          target: new THREE.Vector3(0, 0, 0),
        };
      }
    },
    []
  );

  // Smoothly focus camera when activeLayer changes
  useEffect(() => {
    if (activeLayer !== null) {
      triggerCameraPreset('layerFocus', activeLayer);
    } else {
      triggerCameraPreset('iso');
    }
  }, [activeLayer, triggerCameraPreset]);

  // Main Three.js Scene & Layer Simulation Lifecycle
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030712);
    scene.fog = new THREE.FogExp2(0x030712, 0.011);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 250);
    camera.position.set(24, 16, 28);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    keyLight.position.set(22, 36, 24);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 90;
    const d = 24;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6366f1, 1.1);
    rimLight.position.set(-24, 14, -20);
    scene.add(rimLight);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 85;
    controls.maxPolarAngle = Math.PI / 2 + 0.35;

    controls.addEventListener('start', () => {
      cameraPresetRef.current.active = false;
    });

    // Track disposable resources
    const disposables: Array<{ dispose: () => void }> = [];

    // Build 5 Layer Groups (Decks + Node Models)
    const layerGroups: THREE.Group[] = [];
    const nodeWorldPositions = new Map<string, { layerIndex: number; localPos: THREE.Vector3 }>();
    const pickableObjects: THREE.Object3D[] = [];

    DFD_3D_LAYERS.forEach((layerDef) => {
      const lGroup = new THREE.Group();
      lGroup.position.y = layerDef.baseY * simStateRef.current.layerSpread;
      lGroup.userData = { layerIndex: layerDef.index };

      // 1. Horizontal Architectural Platform Deck
      const deckWidth = 24;
      const deckDepth = 15;
      const gridTex = createLayerGridTexture(
        renderer,
        layerDef.accentHex,
        `${layerDef.shortLabel} // ${layerDef.id.toUpperCase()}`
      );
      disposables.push(gridTex);

      const deckGeo = new THREE.BoxGeometry(deckWidth, 0.22, deckDepth);
      const deckMat = new THREE.MeshStandardMaterial({
        map: gridTex,
        color: 0xffffff,
        metalness: 0.55,
        roughness: 0.45,
        transparent: true,
        opacity: 0.88,
      });
      disposables.push(deckGeo, deckMat);

      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.y = -0.11;
      deckMesh.receiveShadow = true;
      lGroup.add(deckMesh);

      // 2. Luminous Perimeter Frame Rails
      const frameGeo = new THREE.EdgesGeometry(deckGeo);
      const frameMat = new THREE.LineBasicMaterial({
        color: layerDef.rimColorHex,
        transparent: true,
        opacity: 0.75,
      });
      disposables.push(frameGeo, frameMat);
      const frameLines = new THREE.LineSegments(frameGeo, frameMat);
      deckMesh.add(frameLines);

      // 3. Corner Structural Pylons on each deck
      const pylonGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.5, 8);
      const pylonMat = new THREE.MeshStandardMaterial({
        color: layerDef.rimColorHex,
        emissive: layerDef.rimColorHex,
        emissiveIntensity: 0.4,
        metalness: 0.8,
        roughness: 0.2,
      });
      disposables.push(pylonGeo, pylonMat);

      const corners = [
        [-deckWidth / 2 + 0.4, -deckDepth / 2 + 0.4],
        [deckWidth / 2 - 0.4, -deckDepth / 2 + 0.4],
        [-deckWidth / 2 + 0.4, deckDepth / 2 - 0.4],
        [deckWidth / 2 - 0.4, deckDepth / 2 - 0.4],
      ];
      corners.forEach(([cx, cz]) => {
        const pylon = new THREE.Mesh(pylonGeo, pylonMat);
        pylon.position.set(cx, 0.15, cz);
        lGroup.add(pylon);
      });

      // 4. Populate Layer Nodes on the Deck
      const nodesInLayer = layerBuckets[layerDef.index] || [];
      const count = nodesInLayer.length;
      const cols = Math.max(1, Math.ceil(Math.sqrt(count * 1.6)));
      const rows = Math.max(1, Math.ceil(count / cols));

      nodesInLayer.forEach((node, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);

        const spacingX = cols > 1 ? Math.min(6.2, (deckWidth - 5) / (cols - 1)) : 0;
        const spacingZ = rows > 1 ? Math.min(4.8, (deckDepth - 5) / (rows - 1)) : 0;

        const posX = cols > 1 ? -((cols - 1) * spacingX) / 2 + col * spacingX : 0;
        const posZ = rows > 1 ? -((rows - 1) * spacingZ) / 2 + row * spacingZ : 0;

        // Evaluate NIST / DQ compliance color
        const nistEval = evaluateNodeNistOverlay(node.data);
        const dqScore = node.data.dataQuality?.score ?? 100;
        const hasCritDq = node.data.dataQuality?.rules?.some((r) => r.status === 'CRITICAL');
        const hasWarnDq = node.data.dataQuality?.rules?.some((r) => r.status === 'WARN');

        let primaryColorHex = layerDef.rimColorHex;
        let statusHexString = layerDef.accentHex;
        let statusSummary = `DQ ${dqScore}% · ${node.data.metadata?.dataClassification || 'INTERNAL'}`;

        if (simStateRef.current.showNistOverlay) {
          statusHexString = nistEval.statusHex;
          primaryColorHex = parseInt(nistEval.statusHex.replace('#', ''), 16);
          statusSummary = `NIST: ${nistEval.statusLabel} (${nistEval.controls.map((c) => c.controlId).slice(0, 3).join(', ')})`;
        } else if (hasCritDq) {
          statusHexString = '#EF4444';
          primaryColorHex = 0xef4444;
        } else if (hasWarnDq) {
          statusHexString = '#F59E0B';
          primaryColorHex = 0xf59e0b;
        }

        const isSelected = simStateRef.current.selectedNodeId === node.id;
        const compositeModel = buildCompositeNodeGroup(
          layerDef.index,
          primaryColorHex,
          layerDef.rimColorHex,
          isSelected
        );
        compositeModel.position.set(posX, 0, posZ);

        // Add invisible hitbox proxy on Layer 1 for fast raycasting
        const hitGeo = new THREE.BoxGeometry(2.6, 2.6, 2.2);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        disposables.push(hitGeo, hitMat);
        const hitBox = new THREE.Mesh(hitGeo, hitMat);
        hitBox.position.y = 1.2;
        hitBox.layers.set(1);
        hitBox.userData = {
          nodeId: node.id,
          label: node.data.label,
          layerIndex: layerDef.index,
          layerTitle: layerDef.title,
          category: node.data.category,
          statusText: statusSummary,
          statusHex: statusHexString,
        };
        compositeModel.add(hitBox);
        pickableObjects.push(hitBox);

        // Add floating high-sharpness spec placard above the 3D node
        const labelTex = createLabelTexture(
          renderer,
          node.data.label,
          statusSummary,
          `${layerDef.shortLabel.toUpperCase()} · ${node.data.category.toUpperCase()}`,
          layerDef.accentHex,
          simStateRef.current.showNistOverlay ? nistEval.statusHex : undefined
        );
        disposables.push(labelTex);

        const placardGeo = new THREE.PlaneGeometry(3.4, 1.28);
        const placardMat = new THREE.MeshBasicMaterial({
          map: labelTex,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        disposables.push(placardGeo, placardMat);
        const placardMesh = new THREE.Mesh(placardGeo, placardMat);
        placardMesh.position.set(0, 2.65, 0);
        compositeModel.add(placardMesh);

        lGroup.add(compositeModel);
        nodeWorldPositions.set(node.id, {
          layerIndex: layerDef.index,
          localPos: new THREE.Vector3(posX, 1.0, posZ),
        });
      });

      scene.add(lGroup);
      layerGroups.push(lGroup);
    });

    // Build Inter-Layer 3D Data Conduits & Animated Packet Streams
    const conduitGroup = new THREE.Group();
    scene.add(conduitGroup);
    const packets: PacketInstance[] = [];

    // Connect Base Layer (Layer 0) -> Layer 1 -> Layer 2 with vertical architectural power/trust spine conduits
    const spinePoints = DFD_3D_LAYERS.map(
      (l) => new THREE.Vector3(-11.2, l.baseY * simStateRef.current.layerSpread, -6.8)
    );
    const spineCurve = new THREE.CatmullRomCurve3(spinePoints);
    const spineGeo = new THREE.TubeGeometry(spineCurve, 40, 0.08, 8, false);
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.3,
    });
    disposables.push(spineGeo, spineMat);
    conduitGroup.add(new THREE.Mesh(spineGeo, spineMat));

    // Build 3D tubes for every DFD Edge (plus parent-group containment links from Layer 0/1 to child nodes)
    const all3dLinks: Array<{
      id: string;
      sourceId: string;
      targetId: string;
      colorHex: number;
      isInfrastructureLink?: boolean;
    }> = [];

    edges.forEach((edge) => {
      const isCrit = edge.data?.dqViolations && edge.data.dqViolations.length > 0;
      const isEncrypted = edge.data?.encryption && edge.data.encryption !== 'None';
      const colorHex = isCrit ? 0xef4444 : isEncrypted ? 0x10b981 : 0x6366f1;
      all3dLinks.push({
        id: edge.id,
        sourceId: edge.source,
        targetId: edge.target,
        colorHex,
      });
    });

    // Also link parentId group nodes (Layer 0/1) up to their hosted nodes (Layer 2/3/4) so Base/First layer links are visible!
    nodes.forEach((n) => {
      if (n.parentId && nodeWorldPositions.has(n.parentId) && nodeWorldPositions.has(n.id)) {
        all3dLinks.push({
          id: `hosting-${n.parentId}-${n.id}`,
          sourceId: n.parentId,
          targetId: n.id,
          colorHex: 0x8b5cf6,
          isInfrastructureLink: true,
        });
      }
    });

    // Link synthesized Base Layer VPC to Layer 1 / Layer 2 nodes if no explicit infra links exist
    if (nodeWorldPositions.has('__synth_base_vpc')) {
      const layer1Or2Nodes = [...(layerBuckets[1] || []), ...(layerBuckets[2] || [])].slice(0, 3);
      layer1Or2Nodes.forEach((targetNode) => {
        if (nodeWorldPositions.has(targetNode.id)) {
          all3dLinks.push({
            id: `base-feed-${targetNode.id}`,
            sourceId: '__synth_base_vpc',
            targetId: targetNode.id,
            colorHex: 0x64748b,
            isInfrastructureLink: true,
          });
        }
      });
    }

    const packetGeo = new THREE.SphereGeometry(0.18, 12, 12);
    disposables.push(packetGeo);

    interface ConduitRecord {
      mesh: THREE.Mesh;
      sourceLayer: number;
      targetLayer: number;
      sourcePos: THREE.Vector3;
      targetPos: THREE.Vector3;
    }
    const conduitRecords: ConduitRecord[] = [];

    all3dLinks.forEach((link, idx) => {
      const srcInfo = nodeWorldPositions.get(link.sourceId);
      const tgtInfo = nodeWorldPositions.get(link.targetId);
      if (!srcInfo || !tgtInfo) return;

      const spread = simStateRef.current.layerSpread;
      const startY = DFD_3D_LAYERS[srcInfo.layerIndex].baseY * spread + srcInfo.localPos.y;
      const endY = DFD_3D_LAYERS[tgtInfo.layerIndex].baseY * spread + tgtInfo.localPos.y;

      const p0 = new THREE.Vector3(srcInfo.localPos.x, startY, srcInfo.localPos.z);
      const p3 = new THREE.Vector3(tgtInfo.localPos.x, endY, tgtInfo.localPos.z);
      const midY = (startY + endY) / 2 + (srcInfo.layerIndex === tgtInfo.layerIndex ? 1.8 : 0);
      const p1 = new THREE.Vector3(
        THREE.MathUtils.lerp(p0.x, p3.x, 0.3),
        midY,
        THREE.MathUtils.lerp(p0.z, p3.z, 0.3)
      );
      const p2 = new THREE.Vector3(
        THREE.MathUtils.lerp(p0.x, p3.x, 0.7),
        midY,
        THREE.MathUtils.lerp(p0.z, p3.z, 0.7)
      );

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const tubeGeo = new THREE.TubeGeometry(
        curve,
        24,
        link.isInfrastructureLink ? 0.045 : 0.075,
        8,
        false
      );
      const tubeMat = new THREE.MeshStandardMaterial({
        color: link.colorHex,
        emissive: link.colorHex,
        emissiveIntensity: link.isInfrastructureLink ? 0.25 : 0.55,
        metalness: 0.4,
        roughness: 0.3,
        transparent: true,
        opacity: link.isInfrastructureLink ? 0.45 : 0.85,
      });
      disposables.push(tubeGeo, tubeMat);

      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      conduitGroup.add(tubeMesh);
      conduitRecords.push({
        mesh: tubeMesh,
        sourceLayer: srcInfo.layerIndex,
        targetLayer: tgtInfo.layerIndex,
        sourcePos: srcInfo.localPos,
        targetPos: tgtInfo.localPos,
      });

      // Spawn animated data packet along this conduit
      const pktMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: link.colorHex,
        emissiveIntensity: 1.2,
        roughness: 0.1,
      });
      disposables.push(pktMat);
      const pktMesh = new THREE.Mesh(packetGeo, pktMeshMaterialFallback(pktMat));
      conduitGroup.add(pktMesh);

      packets.push({
        mesh: pktMesh,
        curve,
        progress: (idx * 0.23) % 1,
        speed: link.isInfrastructureLink ? 0.22 : 0.38,
        sourceLayer: srcInfo.layerIndex,
        targetLayer: tgtInfo.layerIndex,
      });
    });

    function pktMeshMaterialFallback(mat: THREE.MeshStandardMaterial) {
      return mat;
    }

    // Pre-warm shaders on hardware WebGL
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting setup (restricted to Layer 1 hitboxes & throttled)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastHoverTime = 0;

    const handlePointerMove = (e: MouseEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 50) return;
      lastHoverTime = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickableObjects, false);
      if (hits.length > 0) {
        const data = hits[0].object.userData;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredNodeInfo({
          id: data.nodeId,
          label: data.label,
          layerTitle: data.layerTitle,
          category: data.category,
          statusText: data.statusText,
          statusHex: data.statusHex,
        });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredNodeInfo(null);
      }
    };

    const handleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickableObjects, false);
      if (hits.length > 0) {
        const hitData = hits[0].object.userData;
        if (hitData.nodeId && !String(hitData.nodeId).startsWith('__synth_')) {
          onSelectNode(hitData.nodeId);
        }
      }
    };

    renderer.domElement.addEventListener('mousemove', handlePointerMove);
    renderer.domElement.addEventListener('click', handleClick);

    // Resize listener
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Software-WebGL-safe frame scheduler
    let frameId = 0;
    let isDisposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (isDisposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const state = simStateRef.current;

      // 1. Smoothly damp each Layer's vertical position and visibility scale
      layerGroups.forEach((lGroup, idx) => {
        const targetY = DFD_3D_LAYERS[idx].baseY * state.layerSpread;
        lGroup.position.y = THREE.MathUtils.damp(lGroup.position.y, targetY, 6, delta);

        let isLayerActive = true;
        if (state.activeLayer !== null) {
          if (state.stackMode === 'progressive') {
            isLayerActive = idx <= state.activeLayer;
          } else {
            isLayerActive = idx === state.activeLayer;
          }
        }

        const targetScale = isLayerActive ? 1.0 : 0.001;
        const nextScale = THREE.MathUtils.damp(lGroup.scale.x, targetScale, 8, delta);
        lGroup.scale.setScalar(nextScale);
        lGroup.visible = nextScale > 0.02;
      });

      // 2. Update conduits & animated packets based on active layer visibility
      conduitRecords.forEach((rec) => {
        let visible = true;
        if (state.activeLayer !== null) {
          if (state.stackMode === 'progressive') {
            visible = rec.sourceLayer <= state.activeLayer && rec.targetLayer <= state.activeLayer;
          } else {
            visible = rec.sourceLayer === state.activeLayer || rec.targetLayer === state.activeLayer;
          }
        }
        rec.mesh.visible = visible;
      });

      packets.forEach((pkt) => {
        let visible = true;
        if (state.activeLayer !== null) {
          if (state.stackMode === 'progressive') {
            visible = pkt.sourceLayer <= state.activeLayer && pkt.targetLayer <= state.activeLayer;
          } else {
            visible = pkt.sourceLayer === state.activeLayer || pkt.targetLayer === state.activeLayer;
          }
        }
        pkt.mesh.visible = visible;
        if (visible) {
          pkt.progress = (pkt.progress + delta * pkt.speed * state.packetSpeed) % 1;
          pkt.curve.getPointAt(pkt.progress, _vec3);
          pkt.mesh.position.copy(_vec3);
        }
      });

      // 3. Smooth Camera Preset Choreography
      if (cameraPresetRef.current.active) {
        _targetCamPos.copy(cameraPresetRef.current.pos);
        _targetLookAt.copy(cameraPresetRef.current.target);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 5, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 5, delta);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 6, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 6, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 6, delta);

        if (camera.position.distanceTo(_targetCamPos) < 0.15) {
          cameraPresetRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('mousemove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handleClick);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [nodes, edges, layerBuckets, showNistOverlay, onSelectNode]);

  const currentLayerDef = activeLayer !== null ? DFD_3D_LAYERS[activeLayer] : null;

  return (
    <div className="relative h-full w-full bg-[#030712] overflow-hidden select-none">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="h-full w-full" />

      {/* Minimal Top-Left Spec Header & Active Layer Indicator (No backdrop-blur over WebGL) */}
      <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-[#090D16] px-4 py-2.5 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-indigo-400">
            <Box className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white tracking-tight">
                3D Layered Data Flow Simulator
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-xs font-mono text-indigo-300 font-medium">
                {systemName}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {currentLayerDef ? (
                <span className="text-slate-200 font-medium">
                  {currentLayerDef.title} — <span className="text-slate-400">{currentLayerDef.subtitle}</span>
                </span>
              ) : (
                <span>
                  Full 5-Layer Enterprise Stack (Base Substrate → Trust Zones → Sources → Operations → Child Sinks)
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="h-5 w-px bg-slate-800 mx-1" />

        {/* Multi-Flow Perspective Switcher inside 3D Simulator */}
        {onChangeFlowMode && (
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1 border border-slate-800">
            {ENTERPRISE_FLOW_MODES.map((fm) => {
              const isCurrent = activeFlowMode === fm.id;
              return (
                <button
                  key={fm.id}
                  type="button"
                  onClick={() => onChangeFlowMode(fm.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    isCurrent
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title={fm.subtitle}
                >
                  {fm.shortLabel}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleNistOverlay}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
            showNistOverlay
              ? 'border-emerald-400 bg-emerald-700 text-white'
              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
          title="Toggle NIST SP 800-53 Rev 5 Control Severity Colors on 3D Models"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{showNistOverlay ? 'NIST 3D Overlay: ON' : 'NIST 3D Overlay'}</span>
        </button>

        <button
          type="button"
          onClick={onExit3dMode}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
          title="Return to 2D Interactive DFD Canvas"
        >
          <X className="w-3.5 h-3.5 text-slate-400" />
          <span>2D Canvas</span>
        </button>
      </div>

      {/* Hovered 3D Node Inspection Callout (Top-Right, Zero Center Occlusion) */}
      {hoveredNodeInfo && (
        <div className="absolute top-4 right-4 z-20 max-w-xs rounded-xl border border-slate-700 bg-[#090D16] px-3.5 py-2.5 shadow-2xl text-xs pointer-events-none">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-indigo-400">
              {hoveredNodeInfo.layerTitle.split('·')[0]}
            </span>
            <span
              className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white"
              style={{ backgroundColor: hoveredNodeInfo.statusHex }}
            >
              {hoveredNodeInfo.category}
            </span>
          </div>
          <div className="font-bold text-white text-sm truncate">{hoveredNodeInfo.label}</div>
          <div className="text-[11px] font-mono text-slate-400 mt-0.5">
            {hoveredNodeInfo.statusText}
          </div>
          <div className="text-[10px] text-indigo-300 mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            <span>Click 3D model to inspect contract &amp; controls</span>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div
        className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(940px,94vw)] transition-transform duration-300"
        style={{
          transform: isDockCollapsed
            ? 'translate(-50%, calc(100% - 28px))'
            : 'translate(-50%, 0)',
        }}
      >
        {/* Collapse / Expand Zen Mode Handle */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setIsDockCollapsed((prev) => !prev)}
            className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700 bg-[#090D16] px-3.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition cursor-pointer shadow-lg"
          >
            {isDockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-indigo-400" />
                <span>Show 3D Layer Controls (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                <span>Hide Controls (H)</span>
              </>
            )}
          </button>
        </div>

        {/* Main Horizontal Control Dock */}
        <div className="rounded-2xl border border-slate-800 bg-[#090D16] p-3 shadow-2xl space-y-2.5">
          {/* Row 1: Layer-by-Layer Sequencer Buttons (All | Base | 1st | 2nd | 3rd | 4th) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsAutoStepping(false);
                  setActiveLayer(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  activeLayer === null
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                All 5 Layers
              </button>

              {DFD_3D_LAYERS.map((layer) => {
                const count = (layerBuckets[layer.index] || []).length;
                const isSelected = activeLayer === layer.index;
                const isIncludedInStack =
                  activeLayer !== null &&
                  stackMode === 'progressive' &&
                  layer.index <= activeLayer;

                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => {
                      setIsAutoStepping(false);
                      setActiveLayer(layer.index);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'border-white/60 bg-slate-800 text-white shadow-sm'
                        : isIncludedInStack
                        ? 'border-indigo-500/40 bg-indigo-950/50 text-indigo-200'
                        : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-sm shrink-0"
                      style={{ backgroundColor: layer.accentHex }}
                    />
                    <span>{layer.shortLabel}</span>
                    <span className="font-mono text-[10px] opacity-75">({count})</span>
                  </button>
                );
              })}
            </div>

            {/* Auto-Step Simulation & Mode Toggle */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsAutoStepping((prev) => !prev)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                  isAutoStepping
                    ? 'border-amber-500/60 bg-amber-600 text-white'
                    : 'border-indigo-500/40 bg-indigo-950/70 text-indigo-200 hover:bg-indigo-900'
                }`}
                title="Automatically step through Base Layer -> First Layer -> Second Layer -> Third Layer -> Fourth Layer"
              >
                {isAutoStepping ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Step</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Simulate Layer-by-Layer</span>
                  </>
                )}
              </button>

              <div className="flex items-center rounded-lg bg-slate-900 p-0.5 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setStackMode('progressive')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                    stackMode === 'progressive'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Progressive Stack: Builds from Base Layer up to the selected layer"
                >
                  Stack Build-Up
                </button>
                <button
                  type="button"
                  onClick={() => setStackMode('isolate')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                    stackMode === 'isolate'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                  title="Isolate Layer: Shows only the selected layer"
                >
                  Isolate Layer
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: Exploded Separation Slider, Packet Speed & Camera View Presets */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800/80 text-xs">
            {/* Exploded View Separation Slider */}
            <div className="flex items-center gap-2.5">
              <span className="text-slate-400 font-medium flex items-center gap-1 whitespace-nowrap">
                <Layers className="w-3.5 h-3.5 text-indigo-400" />
                <span>Layer Separation:</span>
              </span>
              <input
                type="range"
                min={0.55}
                max={1.9}
                step={0.05}
                value={layerSpread}
                onChange={(e) => setLayerSpread(parseFloat(e.target.value))}
                className="w-28 accent-indigo-500 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-[11px] text-slate-300 w-10">
                {layerSpread.toFixed(2)}x
              </span>
            </div>

            {/* Packet Flow Speed Slider */}
            <div className="flex items-center gap-2.5">
              <span className="text-slate-400 font-medium flex items-center gap-1 whitespace-nowrap">
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                <span>Flow Velocity:</span>
              </span>
              <input
                type="range"
                min={0}
                max={2.5}
                step={0.25}
                value={packetSpeed}
                onChange={(e) => setPacketSpeed(parseFloat(e.target.value))}
                className="w-24 accent-emerald-500 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-[11px] text-slate-300 w-9">
                {packetSpeed.toFixed(1)}x
              </span>
            </div>

            {/* Camera Angle Presets */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 text-[11px] mr-1">Camera:</span>
              <button
                type="button"
                onClick={() => triggerCameraPreset('iso')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-[11px] font-medium transition cursor-pointer whitespace-nowrap"
              >
                Isometric 3D
              </button>
              <button
                type="button"
                onClick={() => triggerCameraPreset('front')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-[11px] font-medium transition cursor-pointer whitespace-nowrap"
              >
                Layer Elevation
              </button>
              <button
                type="button"
                onClick={() => triggerCameraPreset('top')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-[11px] font-medium transition cursor-pointer whitespace-nowrap"
              >
                Top-Down Plan
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
