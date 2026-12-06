/**
 * Taxonomy Layering View Switcher & Projection Engine
 *
 * Allows switching the canvas between:
 *  1. `standard`: Canonical Freeform / Dagre Flow Layout
 *  2. `colored_zones`: Distinct Colored Taxonomy Swimlane Zones (Infrastructure, Data Sources, Process/Operations, Data Sinks, Perimeter/Architecture)
 *  3. `isometric_stack`: Stacked 3D-like Isometric Projection (`perspective + rotateX + rotateZ + translateZ`) organizing nodes by taxonomy stratum
 */

import React, { useState } from 'react';
import { CustomDfdNode, CustomDfdEdge } from '../../types/dfd';
import {
  Layers,
  LayoutGrid,
  Box,
  Columns3,
  ChevronDown,
  Server,
  Database,
  Cpu,
  HardDrive,
  Shield,
  Sparkles,
  Eye,
  RotateCcw,
} from 'lucide-react';

export type LayeringViewMode = 'standard' | 'colored_zones' | 'isometric_stack';

export type TaxonomyLayerId =
  | 'all'
  | 'perimeter'
  | 'source'
  | 'operation'
  | 'sink'
  | 'infra';

export interface TaxonomyLayerDescriptor {
  id: Exclude<TaxonomyLayerId, 'all'>;
  order: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  categoryMatch: string[];
  accentHex: string;
  bgTint: string;
  borderTint: string;
  textTint: string;
  badgeClass: string;
  elevationPx: number;
}

export const TAXONOMY_LAYER_DESCRIPTORS: TaxonomyLayerDescriptor[] = [
  {
    id: 'perimeter',
    order: 0,
    title: 'L0 · Perimeter & Security Architecture',
    shortTitle: 'L0 Perimeter',
    subtitle: 'Trust Boundaries, WAF, Zero-Trust Enclaves & Cross-Border Regimes',
    categoryMatch: ['Architecture'],
    accentHex: '#C4B5FD', // Dust Lilac
    bgTint: 'rgba(196, 181, 253, 0.08)',
    borderTint: 'rgba(196, 181, 253, 0.45)',
    textTint: '#C4B5FD',
    badgeClass: 'bg-[#C4B5FD]/15 text-[#C4B5FD] border-[#C4B5FD]/40',
    elevationPx: 64,
  },
  {
    id: 'source',
    order: 1,
    title: 'L1 · Data Sources & Ingress Channels',
    shortTitle: 'L1 Sources',
    subtitle: 'Trusted Apps, Portals, Partner APIs, IoT Scanners & Principal Cohorts',
    categoryMatch: ['Source'],
    accentHex: '#93C5FD', // Powder Cyan
    bgTint: 'rgba(147, 197, 253, 0.08)',
    borderTint: 'rgba(147, 197, 253, 0.45)',
    textTint: '#93C5FD',
    badgeClass: 'bg-[#93C5FD]/15 text-[#93C5FD] border-[#93C5FD]/40',
    elevationPx: 48,
  },
  {
    id: 'operation',
    order: 2,
    title: 'L2 · Operations, Privacy & AI Logic',
    shortTitle: 'L2 Operations',
    subtitle: 'Schema Validation, PII Tokenization, Consent Gates & AI/ML Inference',
    categoryMatch: ['Operations'],
    accentHex: '#FDE047', // Mineral Amber
    bgTint: 'rgba(253, 224, 71, 0.08)',
    borderTint: 'rgba(253, 224, 71, 0.45)',
    textTint: '#FDE047',
    badgeClass: 'bg-[#FDE047]/15 text-[#FDE047] border-[#FDE047]/40',
    elevationPx: 32,
  },
  {
    id: 'sink',
    order: 3,
    title: 'L3 · Data Sinks, Storage & TPRM',
    shortTitle: 'L3 Sinks',
    subtitle: 'Encrypted Databases, Analytics Lakes, SIEM Audit Vaults & 3P Processors',
    categoryMatch: ['Child'],
    accentHex: '#86EFAC', // Sage Calcite
    bgTint: 'rgba(134, 239, 172, 0.08)',
    borderTint: 'rgba(134, 239, 172, 0.45)',
    textTint: '#86EFAC',
    badgeClass: 'bg-[#86EFAC]/15 text-[#86EFAC] border-[#86EFAC]/40',
    elevationPx: 16,
  },
  {
    id: 'infra',
    order: 4,
    title: 'L4 · Infrastructure & Crypto Substrate',
    shortTitle: 'L4 Infra',
    subtitle: 'K8s Compute Clusters, Sovereign Cloud Regions, Kafka Mesh & FIPS HSMs',
    categoryMatch: ['Infra'],
    accentHex: '#7DD3FC', // Atmosphere Sky
    bgTint: 'rgba(125, 211, 252, 0.08)',
    borderTint: 'rgba(125, 211, 252, 0.45)',
    textTint: '#7DD3FC',
    badgeClass: 'bg-[#7DD3FC]/15 text-[#7DD3FC] border-[#7DD3FC]/40',
    elevationPx: 0,
  },
];

/**
 * Resolves the canonical taxonomy layer for any CustomDfdNode
 */
export function resolveNodeTaxonomyLayer(
  node: CustomDfdNode
): Exclude<TaxonomyLayerId, 'all'> {
  if (node.id.startsWith('taxonomy-zone-')) {
    const extracted = node.id.replace('taxonomy-zone-', '') as Exclude<TaxonomyLayerId, 'all'>;
    if (TAXONOMY_LAYER_DESCRIPTORS.some((d) => d.id === extracted)) {
      return extracted;
    }
  }

  const astLayer = node.data.pentaAst?.layer;
  if (astLayer && TAXONOMY_LAYER_DESCRIPTORS.some((d) => d.id === astLayer)) {
    return astLayer;
  }

  if (node.type === 'sourceNode' || node.data.category === 'Source') return 'source';
  if (node.type === 'operationNode' || node.data.category === 'Operations') return 'operation';
  if (node.type === 'childNode' || node.data.category === 'Child') return 'sink';
  if (node.data.category === 'Architecture' || /dmz|edge|perimeter|cross-border/i.test(node.data.label)) {
    return 'perimeter';
  }
  return 'infra';
}

/**
 * Projects nodes and edges into either:
 *  - `colored_zones`: Distinct horizontal/vertical colored taxonomy swimlanes
 *  - `isometric_stack`: Stacked 3D-like isometric tiered projection
 * Without mutating the underlying canonical node coordinates.
 */
export function projectGraphByTaxonomyLayering(
  nodes: CustomDfdNode[],
  edges: CustomDfdEdge[],
  viewMode: LayeringViewMode,
  activeLayerFilter: TaxonomyLayerId = 'all'
): { nodes: CustomDfdNode[]; edges: CustomDfdEdge[] } {
  if (viewMode === 'standard') {
    if (activeLayerFilter === 'all') {
      return { nodes, edges };
    }
    // Filter/spotlight by taxonomy layer in standard mode
    return {
      nodes: nodes.map((n) => {
        const layer = resolveNodeTaxonomyLayer(n);
        const isMatch = layer === activeLayerFilter;
        return {
          ...n,
          style: {
            ...n.style,
            opacity: isMatch ? 1 : 0.18,
            filter: isMatch ? 'none' : 'grayscale(65%)',
            transition: 'all 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
          },
        };
      }),
      edges,
    };
  }

  // Group content nodes (and convert existing group nodes into perimeter/infra cards so they appear inside their taxonomy zone)
  const buckets: Record<Exclude<TaxonomyLayerId, 'all'>, CustomDfdNode[]> = {
    perimeter: [],
    source: [],
    operation: [],
    sink: [],
    infra: [],
  };

  nodes.forEach((n) => {
    if (n.id.startsWith('taxonomy-zone-')) return;
    const layer = resolveNodeTaxonomyLayer(n);
    buckets[layer].push(n);
  });

  // Layout parameters for Taxonomy Zones vs Isometric 3D Stack
  const isIso = viewMode === 'isometric_stack';
  const bandSpacingY = isIso ? 210 : 225;
  const nodeSpacingX = isIso ? 295 : 285;
  const startX = 60;
  const startY = 50;

  const maxNodesInAnyBand = Math.max(
    3,
    ...Object.values(buckets).map((arr) => arr.length)
  );
  const bandWidth = Math.max(980, maxNodesInAnyBand * nodeSpacingX + 120);
  const bandHeight = isIso ? 175 : 185;

  const projectedZoneGroups: CustomDfdNode[] = [];
  const projectedChildNodes: CustomDfdNode[] = [];

  TAXONOMY_LAYER_DESCRIPTORS.forEach((desc, bandIdx) => {
    const bandNodes = buckets[desc.id];
    const zoneId = `taxonomy-zone-${desc.id}`;
    const bandY = startY + bandIdx * bandSpacingY;
    const isDimmed = activeLayerFilter !== 'all' && activeLayerFilter !== desc.id;

    // Create the colored taxonomy zone container node
    projectedZoneGroups.push({
      id: zoneId,
      type: 'group',
      position: {
        x: isIso ? startX + bandIdx * 28 : startX,
        y: bandY,
      },
      style: {
        width: bandWidth,
        height: bandHeight,
        backgroundColor: desc.bgTint,
        borderColor: desc.borderTint,
        borderWidth: 2,
        borderStyle: 'solid',
        borderRadius: 18,
        boxShadow: isIso
          ? `-14px 18px 34px rgba(2, 6, 23, 0.85), 0 0 26px ${desc.bgTint}, inset 0 1px 0 rgba(255,255,255,0.18)`
          : `0 10px 28px rgba(2, 6, 23, 0.55), inset 0 1px 0 rgba(255,255,255,0.1)`,
        opacity: isDimmed ? 0.22 : 1,
        transform: isIso
          ? `translate3d(0px, ${-desc.elevationPx * 0.35}px, ${desc.elevationPx}px)`
          : undefined,
        transition: 'all 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
      },
      data: {
        label: `${desc.title} (${bandNodes.length} Node${bandNodes.length === 1 ? '' : 's'})`,
        category: desc.categoryMatch[0] as CustomDfdNode['data']['category'],
        description: desc.subtitle,
        width: bandWidth,
        height: bandHeight,
        metadata: {
          securityZone: desc.shortTitle,
          infraType: isIso ? `Isometric Deck Z+${desc.elevationPx}px` : 'Taxonomy Swimlane Zone',
          statutoryMandate: desc.subtitle,
        },
      },
    });

    // Position each node inside its respective taxonomy band
    bandNodes.forEach((node, idx) => {
      // If a node was originally a 'group', render it as an operation/infra card inside its taxonomy swimlane so it doesn't nest groups
      const effectiveType =
        node.type === 'group'
          ? desc.id === 'perimeter'
            ? 'sourceNode'
            : 'childNode'
          : node.type;

      projectedChildNodes.push({
        ...node,
        type: effectiveType,
        parentId: zoneId,
        extent: 'parent',
        position: {
          x: 32 + idx * nodeSpacingX,
          y: 54,
        },
        style: {
          ...node.style,
          width: undefined,
          height: undefined,
          opacity: isDimmed ? 0.22 : 1,
          boxShadow: isIso
            ? `-8px 12px 22px rgba(0, 0, 0, 0.75), 0 0 14px ${desc.bgTint}`
            : `0 4px 14px rgba(0, 0, 0, 0.45)`,
          border: `1.5px solid ${desc.borderTint}`,
          borderRadius: 12,
          transition: 'all 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
        },
        data: {
          ...node.data,
          metadata: {
            ...node.data.metadata,
            securityZone: desc.shortTitle,
          },
        },
      });
    });
  });

  // Style edges to match source taxonomy layer color
  const nodeLayerMap = new Map<string, TaxonomyLayerDescriptor>();
  projectedChildNodes.forEach((n) => {
    const lId = resolveNodeTaxonomyLayer(n);
    const desc = TAXONOMY_LAYER_DESCRIPTORS.find((d) => d.id === lId);
    if (desc) nodeLayerMap.set(n.id, desc);
  });

  const projectedEdges: CustomDfdEdge[] = edges.map((e) => {
    const srcDesc = nodeLayerMap.get(e.source);
    const tgtDesc = nodeLayerMap.get(e.target);
    const isVisible =
      activeLayerFilter === 'all' ||
      srcDesc?.id === activeLayerFilter ||
      tgtDesc?.id === activeLayerFilter;

    return {
      ...e,
      animated: true,
      style: {
        ...e.style,
        stroke: srcDesc?.accentHex || '#6366f1',
        strokeWidth: isIso ? 2.4 : 2,
        opacity: isVisible ? 0.92 : 0.14,
      },
    };
  });

  return {
    nodes: [...projectedZoneGroups, ...projectedChildNodes],
    edges: projectedEdges,
  };
}

interface LayeringViewSwitcherProps {
  mode?: LayeringViewMode;
  viewMode?: LayeringViewMode;
  onChangeMode?: (nextMode: LayeringViewMode) => void;
  onChangeViewMode?: (nextMode: LayeringViewMode) => void;
  activeLayerFilter: TaxonomyLayerId;
  onChangeLayerFilter: (layer: TaxonomyLayerId) => void;
  nodeCountsByLayer?: Record<string, number>;
  compact?: boolean;
}

/**
 * Header Switcher Component for Taxonomy Layering View (`Standard` | `Colored Zones` | `Isometric 3D Stack`)
 */
export const LayeringViewSwitcher: React.FC<LayeringViewSwitcherProps> = ({
  mode,
  viewMode,
  onChangeMode,
  onChangeViewMode,
  activeLayerFilter,
  onChangeLayerFilter,
  nodeCountsByLayer,
  compact = false,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const resolvedMode: LayeringViewMode = viewMode ?? mode ?? 'standard';
  const handleSelectMode = (nextMode: LayeringViewMode) => {
    if (typeof onChangeViewMode === 'function') {
      onChangeViewMode(nextMode);
    } else if (typeof onChangeMode === 'function') {
      onChangeMode(nextMode);
    }
  };

  const getLayerIcon = (id: Exclude<TaxonomyLayerId, 'all'>) => {
    switch (id) {
      case 'perimeter':
        return <Shield className="w-3 h-3 text-[#C4B5FD]" />;
      case 'source':
        return <Database className="w-3 h-3 text-[#93C5FD]" />;
      case 'operation':
        return <Cpu className="w-3 h-3 text-[#FDE047]" />;
      case 'sink':
        return <HardDrive className="w-3 h-3 text-[#86EFAC]" />;
      case 'infra':
        return <Server className="w-3 h-3 text-[#7DD3FC]" />;
    }
  };

  return (
    <div className="relative flex items-center gap-1 rounded-xl bg-[#161B22] border border-[#30363D] px-1.5 py-1 shadow-inner">
      <div className="hidden xl:flex items-center gap-1 pr-1.5 border-r border-[#30363D] text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
        <Layers className="w-3.5 h-3.5 text-[#FB923C]" />
        <span>Layering View:</span>
      </div>

      {/* Mode 1: Standard Flow */}
      <button
        type="button"
        onClick={() => handleSelectMode('standard')}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
          resolvedMode === 'standard'
            ? 'bg-[#FB923C] text-[#0D1117] shadow-xs font-bold'
            : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#21262D]'
        }`}
        title="Standard Flow View (Preserves Custom & Dagre Coordinates)"
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>Standard</span>
      </button>

      {/* Mode 2: Distinct Colored Taxonomy Zones */}
      <button
        type="button"
        onClick={() => handleSelectMode('colored_zones')}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
          resolvedMode === 'colored_zones'
            ? 'bg-[#86EFAC] text-[#0D1117] shadow-xs font-bold'
            : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#21262D]'
        }`}
        title="Taxonomy Colored Zones View: Organizes nodes into 5 distinct chalk swimlanes (L0 Perimeter, L1 Sources, L2 Operations, L3 Sinks, L4 Infrastructure)"
      >
        <Columns3 className="w-3.5 h-3.5" />
        <span className="whitespace-nowrap">Colored Zones</span>
      </button>

      {/* Mode 3: Stacked 3D-like Isometric Projection */}
      <button
        type="button"
        onClick={() => handleSelectMode('isometric_stack')}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
          resolvedMode === 'isometric_stack'
            ? 'bg-[#C4B5FD] text-[#0D1117] shadow-xs font-bold'
            : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#21262D]'
        }`}
        title="Stacked 3D Isometric Projection: Tilts the live canvas into a stacked 5-layer isometric deck by taxonomy stratum"
      >
        <Box className="w-3.5 h-3.5" />
        <span className="whitespace-nowrap">Isometric Stack</span>
      </button>

      {/* Taxonomy Stratum Spotlight Dropdown */}
      <div className="relative border-l border-[#30363D] pl-1">
        <button
          type="button"
          onClick={() => setIsDropdownOpen((prev) => !prev)}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono font-medium transition cursor-pointer ${
            activeLayerFilter !== 'all'
              ? 'bg-[#FDE047]/15 text-[#FDE047] border border-[#FDE047]/40'
              : 'text-[#94A3B8] hover:bg-[#21262D] hover:text-[#F1F5F9]'
          }`}
          title="Filter or spotlight a specific taxonomy layer across the canvas"
        >
          <Eye className="w-3 h-3 text-[#FB923C]" />
          <span className="hidden md:inline">
            {activeLayerFilter === 'all'
              ? 'All 5 Strata'
              : TAXONOMY_LAYER_DESCRIPTORS.find((d) => d.id === activeLayerFilter)?.shortTitle}
          </span>
          <ChevronDown className="w-3 h-3 opacity-75" />
        </button>

        {isDropdownOpen && (
          <div
            className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-[#21262D] border border-[#30363D] shadow-2xl p-2 z-50 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 py-1.5 border-b border-[#30363D] mb-1">
              <span className="font-bold text-[#F1F5F9] text-[11px] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#FB923C]" />
                <span>5-Layer Taxonomy Spotlight</span>
              </span>
              {activeLayerFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeLayerFilter('all');
                    setIsDropdownOpen(false);
                  }}
                  className="text-[10px] text-[#FB923C] hover:text-[#FDE68A] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onChangeLayerFilter('all');
                setIsDropdownOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer mb-1 ${
                activeLayerFilter === 'all'
                  ? 'bg-[#161B22] text-[#F1F5F9] border border-[#FB923C]/50 font-semibold'
                  : 'text-[#94A3B8] hover:bg-[#161B22] hover:text-[#F1F5F9]'
              }`}
            >
              <span>Show All 5 Taxonomy Strata</span>
              <span className="text-[10px] font-mono text-[#FB923C]">100%</span>
            </button>

            <div className="space-y-1">
              {TAXONOMY_LAYER_DESCRIPTORS.map((desc) => {
                const isSelected = activeLayerFilter === desc.id;
                const count = nodeCountsByLayer ? nodeCountsByLayer[desc.id] : undefined;
                return (
                  <button
                    key={desc.id}
                    type="button"
                    onClick={() => {
                      onChangeLayerFilter(isSelected ? 'all' : desc.id);
                      setIsDropdownOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer border ${
                      isSelected
                        ? 'bg-[#161B22] border-[#FB923C] text-[#F1F5F9]'
                        : 'border-transparent hover:bg-[#161B22] text-[#94A3B8]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {getLayerIcon(desc.id)}
                      <div className="truncate">
                        <div className="font-semibold text-[11px] text-[#F1F5F9] truncate">
                          {desc.shortTitle}
                        </div>
                        <div className="text-[9.5px] text-[#94A3B8] truncate">
                          {desc.subtitle}
                        </div>
                      </div>
                    </div>
                    {count !== undefined && (
                      <span
                        className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${desc.badgeClass}`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
