import React, { useState, useRef, useEffect } from 'react';
import { StakeholderPersona } from '../../types/dfd';
import { EnterpriseFlowMode } from '../../utils/multiFlowPerspectiveEngine';
import { LayeringViewMode } from './LayeringViewSwitcher';
import {
  Users,
  ChevronDown,
  Box,
  Layers,
  Database,
  Scale,
  Server,
  Compass,
  ShieldCheck,
  Briefcase,
  Lock,
  Eye,
  Check,
  SlidersHorizontal,
} from 'lucide-react';

export interface StakeholderTaxonomyVisibility {
  persona: StakeholderPersona;
  label: string;
  shortLabel: string;
  roleBadge: string;
  description: string;
  visibleTags: string[];
  hiddenTags: string[];
  showProtocolAndTech: boolean;
  showClassification: boolean;
  showStatutoryMandates: boolean;
  showSlaAndCriticality: boolean;
  showNistControls: boolean;
  showDqDimensions: boolean;
  showDlqWarning: boolean;
  showInfraDetails: boolean;
  showQuickRemediationActions: boolean;
}

export const STAKEHOLDER_PERSONA_CONFIGS: Record<
  StakeholderPersona,
  StakeholderTaxonomyVisibility
> = {
  architect: {
    persona: 'architect',
    label: 'Architect (Full Technical Taxonomy)',
    shortLabel: 'Architect',
    roleBadge: 'EA / Data Architect',
    description:
      'Displays complete 5-layer taxonomy: ingress protocols, tech stack, schema contracts, SLAs, NIST 800-53 controls, and DAMA dimensions.',
    visibleTags: ['Protocols & Tech', 'Schemas', 'SLA/Latency', 'NIST 800-53', 'DAMA DQ', 'Infra Zones'],
    hiddenTags: [],
    showProtocolAndTech: true,
    showClassification: true,
    showStatutoryMandates: true,
    showSlaAndCriticality: true,
    showNistControls: true,
    showDqDimensions: true,
    showDlqWarning: true,
    showInfraDetails: true,
    showQuickRemediationActions: true,
  },
  compliance_officer: {
    persona: 'compliance_officer',
    label: 'Compliance Officer (DPDPA & DAMA Governance)',
    shortLabel: 'Compliance Officer',
    roleBadge: 'DPO / Reg Auditor',
    description:
      'Focuses on PII classification, DPDPA 2023 statutory mandates (Sec 6, 8, 9, 16), NIST 800-53 compliance controls, and DAMA DQ rules; hides low-level tech/protocol noise.',
    visibleTags: ['PII Classification', 'DPDPA Mandates', 'NIST 800-53', 'DAMA Rules', 'DLQ Risk'],
    hiddenTags: ['Raw Tech Stack', 'SLA Timers'],
    showProtocolAndTech: false,
    showClassification: true,
    showStatutoryMandates: true,
    showSlaAndCriticality: false,
    showNistControls: true,
    showDqDimensions: true,
    showDlqWarning: true,
    showInfraDetails: false,
    showQuickRemediationActions: true,
  },
  business_analyst: {
    persona: 'business_analyst',
    label: 'Business Analyst (Process, SLA & Lineage)',
    shortLabel: 'Business Analyst',
    roleBadge: 'BA / Product Owner',
    description:
      'Highlights business process types, operational SLAs, criticality, and flow lineage; hides cryptographic ciphers, NIST control IDs, and low-level DAMA rule strips.',
    visibleTags: ['Process Role', 'SLA & Cadence', 'Criticality', 'Health Score', 'Lineage Trace'],
    hiddenTags: ['NIST 800-53 IDs', 'Crypto Ciphers', 'Protocol Ports', 'DAMA Rule Strip'],
    showProtocolAndTech: false,
    showClassification: true,
    showStatutoryMandates: false,
    showSlaAndCriticality: true,
    showNistControls: false,
    showDqDimensions: false,
    showDlqWarning: true,
    showInfraDetails: false,
    showQuickRemediationActions: false,
  },
  security_engineer: {
    persona: 'security_engineer',
    label: 'Security Engineer (Zero-Trust, mTLS & NIST)',
    shortLabel: 'Security Eng',
    roleBadge: 'SecOps / Zero-Trust',
    description:
      'Emphasizes transport encryption (mTLS 1.3), trust boundaries, source trust status, and NIST SP 800-53 Rev 5 control gaps; hides business cadence & DAMA strips.',
    visibleTags: ['mTLS / Transport', 'Trust Zones', 'NIST 800-53', 'Crypto at Rest'],
    hiddenTags: ['Business SLA', 'DAMA Rule Strip'],
    showProtocolAndTech: true,
    showClassification: true,
    showStatutoryMandates: false,
    showSlaAndCriticality: false,
    showNistControls: true,
    showDqDimensions: false,
    showDlqWarning: false,
    showInfraDetails: true,
    showQuickRemediationActions: true,
  },
  executive_summary: {
    persona: 'executive_summary',
    label: 'Executive Summary (Minimal High-Signal)',
    shortLabel: 'Executive',
    roleBadge: 'CISO / Executive',
    description:
      'Ultra-clean boardroom density showing only node identity, taxonomy layer role, and top-level compliance health score.',
    visibleTags: ['Node Identity', 'Taxonomy Role', 'Overall Health %'],
    hiddenTags: ['Protocols', 'NIST IDs', 'Statutory Citations', 'DAMA Rules', 'SLAs'],
    showProtocolAndTech: false,
    showClassification: false,
    showStatutoryMandates: false,
    showSlaAndCriticality: false,
    showNistControls: false,
    showDqDimensions: false,
    showDlqWarning: false,
    showInfraDetails: false,
    showQuickRemediationActions: false,
  },
};

export function getStakeholderVisibility(
  persona?: StakeholderPersona
): StakeholderTaxonomyVisibility {
  return STAKEHOLDER_PERSONA_CONFIGS[persona || 'architect'] || STAKEHOLDER_PERSONA_CONFIGS.architect;
}

interface FlowDisplayDropdownProps {
  /** 2D vs 3D Simulator state */
  is3dSimMode: boolean;
  onChange3dSimMode: (is3d: boolean) => void;
  /** 2D Layering mode (standard, zones, isometric) */
  layeringViewMode: LayeringViewMode;
  onChangeLayeringViewMode: (mode: LayeringViewMode) => void;
  /** Active Flow Domain (data_flow = Data, regulatory_impact = Regulatory, it_architecture = Infrastructure) */
  activeFlowMode: EnterpriseFlowMode;
  onChangeFlowMode: (mode: EnterpriseFlowMode) => void;
  /** Active Stakeholder Persona */
  stakeholderPersona: StakeholderPersona;
  onChangeStakeholderPersona: (persona: StakeholderPersona) => void;
}

export const FlowDisplayDropdown: React.FC<FlowDisplayDropdownProps> = ({
  is3dSimMode,
  onChange3dSimMode,
  layeringViewMode,
  onChangeLayeringViewMode,
  activeFlowMode,
  onChangeFlowMode,
  stakeholderPersona,
  onChangeStakeholderPersona,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const activePersonaConfig = getStakeholderVisibility(stakeholderPersona);

  const dimensionBadge = is3dSimMode
    ? '3D WebGL'
    : layeringViewMode === 'isometric_stack'
    ? '2.5D Iso'
    : '2D';

  const domainBadge =
    activeFlowMode === 'regulatory_impact'
      ? 'Regulatory'
      : activeFlowMode === 'it_architecture'
      ? 'Infrastructure'
      : 'Data';

  const getPersonaIcon = (p: StakeholderPersona) => {
    switch (p) {
      case 'architect':
        return <Compass className="w-3.5 h-3.5 text-[#93C5FD]" />;
      case 'compliance_officer':
        return <Scale className="w-3.5 h-3.5 text-[#FDE047]" />;
      case 'business_analyst':
        return <Briefcase className="w-3.5 h-3.5 text-[#86EFAC]" />;
      case 'security_engineer':
        return <Lock className="w-3.5 h-3.5 text-[#7DD3FC]" />;
      case 'executive_summary':
        return <Eye className="w-3.5 h-3.5 text-[#C4B5FD]" />;
    }
  };

  return (
    <div ref={dropdownRef} className="relative flex items-center gap-1.5">
      {/* Unified "Flow Display" Dropdown Trigger */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer shadow-sm ${
          isOpen
            ? 'border-[#FB923C] bg-[#21262D] text-[#F1F5F9] ring-1 ring-[#FB923C]/40'
            : 'border-[#30363D] bg-[#161B22] hover:bg-[#21262D] text-[#F1F5F9]'
        }`}
        title="Flow Display Configuration: Switch 2D/3D Projection, Data/Regulatory/Infrastructure Perspective, and Stakeholder View Persona"
      >
        <SlidersHorizontal className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
        <span className="font-bold tracking-tight text-[#F1F5F9]">Flow Display:</span>
        <span className="text-[11px] font-mono text-[#93C5FD]">
          {dimensionBadge}
        </span>
        <span className="text-[#94A3B8]">·</span>
        <span
          className={`text-[11px] font-mono font-semibold ${
            activeFlowMode === 'regulatory_impact'
              ? 'text-[#FDE047]'
              : activeFlowMode === 'it_architecture'
              ? 'text-[#7DD3FC]'
              : 'text-[#86EFAC]'
          }`}
        >
          {domainBadge}
        </span>
        <span className="text-[#94A3B8]">·</span>
        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#F1F5F9]">
          <Users className="w-3 h-3 text-[#FB923C]" />
          <span>{activePersonaConfig.shortLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${
            isOpen ? 'rotate-180 text-[#FB923C]' : ''
          }`}
        />
      </button>

      {/* Quick Inline Stakeholder View Toggle Pills (Architect | Compliance | Business Analyst) */}
      <div className="hidden 2xl:flex items-center gap-0.5 rounded-xl bg-[#161B22] border border-[#30363D] p-1">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#94A3B8] px-1.5 flex items-center gap-1">
          <Users className="w-3 h-3 text-[#FB923C]" />
          Persona:
        </span>
        {(
          ['architect', 'compliance_officer', 'business_analyst'] as StakeholderPersona[]
        ).map((personaKey) => {
          const cfg = STAKEHOLDER_PERSONA_CONFIGS[personaKey];
          const isSelected = stakeholderPersona === personaKey;
          return (
            <button
              key={personaKey}
              type="button"
              onClick={() => onChangeStakeholderPersona(personaKey)}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-[#FB923C] text-[#0D1117] font-bold shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#21262D]'
              }`}
              title={`${cfg.label}: ${cfg.description}`}
            >
              {cfg.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Unified Flow Display Popover Menu */}
      {isOpen && (
        <div
          className="absolute left-0 top-full mt-2 w-[380px] sm:w-[420px] rounded-2xl bg-[#21262D] border border-[#30363D] shadow-2xl p-4 z-50 text-xs animate-in fade-in slide-in-from-top-1 space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#30363D] pb-2.5">
            <div>
              <div className="text-xs font-bold text-[#F1F5F9] flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#FB923C]" />
                <span>Flow Display &amp; Stakeholder View Controller</span>
              </div>
              <p className="text-[10px] text-[#94A3B8] mt-0.5">
                Configure spatial dimension (2D/3D), perspective lens, and persona information density.
              </p>
            </div>
          </div>

          {/* 1. Spatial Dimension: 2D vs 3D */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8] flex items-center justify-between">
              <span>1. Spatial Dimension (2D / 3D)</span>
              <span className="text-[#93C5FD]">{dimensionBadge}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onChange3dSimMode(false);
                  onChangeLayeringViewMode('standard');
                }}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                  !is3dSimMode && layeringViewMode !== 'isometric_stack'
                    ? 'bg-[#161B22] border-[#FB923C] text-[#F1F5F9] ring-1 ring-[#FB923C]/40'
                    : 'bg-[#0D1117] border-[#30363D] text-[#94A3B8] hover:border-[#94A3B8]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Layers className="w-4 h-4 text-[#93C5FD]" />
                  {!is3dSimMode && layeringViewMode !== 'isometric_stack' && (
                    <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                  )}
                </div>
                <div className="mt-1.5">
                  <div className="font-bold text-xs text-[#F1F5F9]">2D Canvas</div>
                  <div className="text-[10px] text-[#94A3B8]">Planar DAG view</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChange3dSimMode(false);
                  onChangeLayeringViewMode('isometric_stack');
                }}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                  !is3dSimMode && layeringViewMode === 'isometric_stack'
                    ? 'bg-[#161B22] border-[#FB923C] text-[#F1F5F9] ring-1 ring-[#FB923C]/40'
                    : 'bg-[#0D1117] border-[#30363D] text-[#94A3B8] hover:border-[#94A3B8]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Layers className="w-4 h-4 text-[#C4B5FD]" />
                  {!is3dSimMode && layeringViewMode === 'isometric_stack' && (
                    <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                  )}
                </div>
                <div className="mt-1.5">
                  <div className="font-bold text-xs text-[#F1F5F9]">2.5D Isometric</div>
                  <div className="text-[10px] text-[#94A3B8]">Stacked 5-Layer</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChange3dSimMode(true);
                  setIsOpen(false);
                }}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                  is3dSimMode
                    ? 'bg-[#161B22] border-[#FB923C] text-[#F1F5F9] ring-1 ring-[#FB923C]/40'
                    : 'bg-[#0D1117] border-[#30363D] text-[#94A3B8] hover:border-[#94A3B8]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Box className="w-4 h-4 text-[#7DD3FC]" />
                  {is3dSimMode && <Check className="w-3.5 h-3.5 text-[#86EFAC]" />}
                </div>
                <div className="mt-1.5">
                  <div className="font-bold text-xs text-[#F1F5F9]">3D Simulator</div>
                  <div className="text-[10px] text-[#94A3B8]">WebGL Layer Sim</div>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Flow Domain / Perspective Lens: Data, Regulatory, Infrastructure */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8] flex items-center justify-between">
              <span>2. Flow Perspective (Data · Regulatory · Infrastructure)</span>
              <span className="text-[#86EFAC]">{domainBadge}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onChangeFlowMode('data_flow')}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  activeFlowMode === 'data_flow'
                    ? 'bg-[#161B22] border-[#93C5FD] text-[#F1F5F9] ring-1 ring-[#93C5FD]/40'
                    : 'bg-[#0D1117] border-[#30363D] text-[#94A3B8] hover:border-[#94A3B8]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Database className="w-4 h-4 text-[#93C5FD]" />
                  {activeFlowMode === 'data_flow' && (
                    <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                  )}
                </div>
                <div className="font-bold text-xs mt-1.5 text-[#F1F5F9]">Data</div>
                <div className="text-[10px] text-[#94A3B8] line-clamp-1">
                  Logical Data Flow
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChangeFlowMode('regulatory_impact')}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  activeFlowMode === 'regulatory_impact'
                    ? 'bg-[#161B22] border-[#FDE047] text-[#F1F5F9] ring-1 ring-[#FDE047]/40'
                    : 'bg-[#0D1117] border-[#30363D] text-[#94A3B8] hover:border-[#94A3B8]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Scale className="w-4 h-4 text-[#FDE047]" />
                  {activeFlowMode === 'regulatory_impact' && (
                    <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                  )}
                </div>
                <div className="font-bold text-xs mt-1.5 text-[#F1F5F9]">Regulatory</div>
                <div className="text-[10px] text-[#94A3B8] line-clamp-1">
                  DPDPA &amp; NIST Impact
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChangeFlowMode('it_architecture')}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  activeFlowMode === 'it_architecture'
                    ? 'bg-[#161B22] border-[#7DD3FC] text-[#F1F5F9] ring-1 ring-[#7DD3FC]/40'
                    : 'bg-[#0D1117] border-[#30363D] text-[#94A3B8] hover:border-[#94A3B8]/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Server className="w-4 h-4 text-[#7DD3FC]" />
                  {activeFlowMode === 'it_architecture' && (
                    <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                  )}
                </div>
                <div className="font-bold text-xs mt-1.5 text-[#F1F5F9]">Infrastructure</div>
                <div className="text-[10px] text-[#94A3B8] line-clamp-1">
                  IT &amp; Cloud Substrate
                </div>
              </button>
            </div>
          </div>

          {/* 3. Stakeholder View Persona (Adjusts Node Information Density) */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#94A3B8] flex items-center justify-between">
              <span>3. Stakeholder View Persona (Node Density)</span>
              <span className="text-[#FB923C]">{activePersonaConfig.roleBadge}</span>
            </div>

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {(Object.keys(STAKEHOLDER_PERSONA_CONFIGS) as StakeholderPersona[]).map(
                (personaKey) => {
                  const cfg = STAKEHOLDER_PERSONA_CONFIGS[personaKey];
                  const isSelected = stakeholderPersona === personaKey;
                  return (
                    <button
                      key={personaKey}
                      type="button"
                      onClick={() => onChangeStakeholderPersona(personaKey)}
                      className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                        isSelected
                          ? 'bg-[#161B22] border-[#FB923C] ring-1 ring-[#FB923C]/40'
                          : 'bg-[#0D1117] border-[#30363D] hover:border-[#94A3B8]/50'
                      }`}
                    >
                      <div className="mt-0.5 p-1.5 rounded-lg bg-[#161B22] border border-[#30363D] shrink-0">
                        {getPersonaIcon(personaKey)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#F1F5F9] text-xs">{cfg.label}</span>
                          {isSelected && (
                            <span className="px-1.5 py-0.5 rounded bg-[#FB923C]/20 text-[#FB923C] text-[9px] font-mono font-bold shrink-0">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#94A3B8] mt-0.5 leading-snug">
                          {cfg.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 mt-1.5 text-[9.5px] font-mono">
                          <span className="text-[#86EFAC]">
                            {cfg.visibleTags.join(' · ')}
                          </span>
                          {cfg.hiddenTags.length > 0 && (
                            <span className="text-[#94A3B8]/60 line-through ml-1">
                              {cfg.hiddenTags.join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
