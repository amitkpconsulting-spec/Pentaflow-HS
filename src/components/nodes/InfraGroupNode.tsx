import React, { memo } from 'react';
import { NodeProps } from '@xyflow/react';
import { Shield, Network, Lock, Server, Cloud, Container } from 'lucide-react';
import { CustomDfdNode } from '../../types/dfd';
import { evaluateNodeNistOverlay } from '../../utils/nistOscalEngine';
import { getStakeholderVisibility } from '../canvas/FlowDisplayDropdown';

const getGroupIcon = (label: string, category: string) => {
  const text = label.toLowerCase();
  if (text.includes('pci') || text.includes('vault') || text.includes('secure') || text.includes('air-gap')) {
    return <Lock className="w-4 h-4 text-purple-400" />;
  }
  if (text.includes('dmz') || text.includes('firewall') || text.includes('zone')) {
    return <Shield className="w-4 h-4 text-indigo-400" />;
  }
  if (text.includes('k8s') || text.includes('cluster') || text.includes('container')) {
    return <Container className="w-4 h-4 text-sky-400" />;
  }
  if (text.includes('cloud') || text.includes('vpc') || text.includes('aws') || text.includes('azure')) {
    return <Cloud className="w-4 h-4 text-blue-400" />;
  }
  return <Network className="w-4 h-4 text-purple-400" />;
};

export const InfraGroupNode = memo(({ data, selected }: NodeProps<CustomDfdNode>) => {
  const metadata = data.metadata || {};
  const isArchitecture = data.category === 'Architecture';
  const showNistOverlay = Boolean(data.showNistOverlay);
  const nistEval = evaluateNodeNistOverlay(data);
  const nistControls = nistEval.controls;
  const visibility = getStakeholderVisibility(data.stakeholderPersona);

  return (
    <div
      className={`group relative h-full w-full rounded-2xl border-2 border-dashed transition-all duration-200 ${
        selected
          ? 'chalk-selection-halo border-[#FDE68A] bg-[#161B22]/40'
          : showNistOverlay
          ? nistEval.severity === 'CRITICAL'
            ? 'border-rose-500/75 bg-rose-950/15 ring-1 ring-rose-500/30'
            : nistEval.severity === 'WARNING'
            ? 'border-amber-500/75 bg-amber-950/15 ring-1 ring-amber-500/30'
            : 'border-emerald-500/65 bg-emerald-950/15 ring-1 ring-emerald-500/25'
          : isArchitecture
          ? 'border-[#C4B5FD]/40 bg-[#161B22]/35 hover:border-[#C4B5FD]/70'
          : 'border-[#7DD3FC]/35 bg-[#161B22]/30 hover:border-[#7DD3FC]/65'
      }`}
      style={{
        width: '100%',
        height: '100%',
        minWidth: 260,
        minHeight: 160,
      }}
    >
      {/* Group Header Banner */}
      <div className="flex items-center justify-between border-b border-[#30363D] bg-[#161B22]/90 px-4 py-2.5 rounded-t-2xl">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg border ${
              isArchitecture
                ? 'bg-[#C4B5FD]/15 text-[#C4B5FD] border-[#C4B5FD]/30'
                : 'bg-[#7DD3FC]/15 text-[#7DD3FC] border-[#7DD3FC]/30'
            }`}
          >
            {getGroupIcon(data.label, data.category)}
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tracking-wide uppercase text-[#F1F5F9]">
                {data.label}
              </span>
              <span
                className={`text-[10px] font-mono ${
                  isArchitecture ? 'text-[#C4B5FD]' : 'text-[#7DD3FC]'
                }`}
              >
                · {isArchitecture ? 'L0 Perimeter Zone' : 'L4 Infra Substrate'}
              </span>
            </div>
            {visibility.showInfraDetails && metadata.securityZone && (
              <span className="text-[10px] text-[#94A3B8] font-mono">
                Zone: {metadata.securityZone}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(visibility.showNistControls || showNistOverlay) && nistControls.length > 0 && (
            <span
              className={`text-[9.5px] font-mono ${
                showNistOverlay
                  ? nistEval.severity === 'CRITICAL'
                    ? 'text-rose-300 font-bold'
                    : nistEval.severity === 'WARNING'
                    ? 'text-amber-300 font-bold'
                    : 'text-emerald-300 font-bold'
                  : 'text-cyan-300'
              }`}
              title={`NIST SP 800-53 Rev 5 Boundary Controls: ${nistControls
                .map((c) => `${c.id} (${c.title})`)
                .join(', ')}`}
            >
              NIST {nistControls.map((c) => c.id).join(' · ')}
            </span>
          )}
          {showNistOverlay && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold text-white shadow-xs font-mono tabular-nums"
              style={{ backgroundColor: nistEval.statusHex }}
              title={`Boundary NIST 800-53 Status: ${nistEval.severityLabel} (${nistEval.coverageScore}%)`}
            >
              <span>{nistEval.severityLabel}</span>
              <span>·</span>
              <span>{nistEval.coverageScore}%</span>
            </span>
          )}
          {!showNistOverlay && visibility.showInfraDetails && metadata.infraType && (
            <span className="text-[10px] font-mono text-slate-400">
              · {metadata.infraType}
            </span>
          )}
        </div>
      </div>

      {/* Subtle Grid Watermark / Background Texture */}
      <div className="pointer-events-none absolute inset-0 opacity-5 bg-[radial-gradient(#a855f7_1px,transparent_1px)] [background-size:16px_16px]" />
    </div>
  );
});

InfraGroupNode.displayName = 'InfraGroupNode';
