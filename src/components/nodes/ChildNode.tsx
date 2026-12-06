import React, { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { Database, HardDrive, Server, ShieldCheck, Layers, FileSpreadsheet, Landmark, CreditCard, Lock } from 'lucide-react';
import { CustomDfdNode } from '../../types/dfd';
import { evaluateNodeNistOverlay } from '../../utils/nistOscalEngine';
import { getStakeholderVisibility } from '../canvas/FlowDisplayDropdown';

const getChildIcon = (label: string, tech?: string) => {
  const text = `${label} ${tech || ''}`.toLowerCase();
  if (text.includes('core') || text.includes('deposit') || text.includes('ledger') || text.includes('cif') || text.includes('fincen')) {
    return <Landmark className="w-4 h-4 text-emerald-400" />;
  }
  if (text.includes('card') || text.includes('scheme') || text.includes('visa') || text.includes('mastercard') || text.includes('debit')) {
    return <CreditCard className="w-4 h-4 text-teal-400" />;
  }
  if (text.includes('hsm') || text.includes('vault')) {
    return <Lock className="w-4 h-4 text-amber-400" />;
  }
  if (text.includes('lake') || text.includes('warehouse') || text.includes('analytics') || text.includes('risk')) {
    return <Layers className="w-4 h-4 text-emerald-400" />;
  }
  if (text.includes('db') || text.includes('postgres') || text.includes('sql') || text.includes('mongo') || text.includes('store')) {
    return <Database className="w-4 h-4 text-emerald-400" />;
  }
  return <HardDrive className="w-4 h-4 text-emerald-300" />;
};

export const ChildNode = memo(({ data, selected }: NodeProps<CustomDfdNode>) => {
  const metadata = data.metadata || {};
  const dq = data.dataQuality;
  const showNistOverlay = Boolean(data.showNistOverlay);
  const nistEval = evaluateNodeNistOverlay(data);
  const nistControls = nistEval.controls;
  const visibility = getStakeholderVisibility(data.stakeholderPersona);

  const statusColors = {
    PASS: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    WARN: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    CRITICAL: 'bg-rose-600/30 text-rose-300 border-rose-500/50 animate-pulse',
    UNCHECKED: 'bg-slate-800 text-slate-400 border-slate-700',
  };

  const worstStatus = dq?.rules?.some((r) => r.status === 'CRITICAL')
    ? 'CRITICAL'
    : dq?.rules?.some((r) => r.status === 'WARN')
    ? 'WARN'
    : dq?.rules?.length
    ? 'PASS'
    : 'UNCHECKED';

  return (
    <div
      className={`relative min-w-[220px] max-w-[270px] rounded-xl border bg-[#161B22]/95 px-3.5 py-3 shadow-xl transition-all duration-200 ${
        selected
          ? 'chalk-selection-halo border-[#FDE68A]'
          : showNistOverlay
          ? nistEval.cardBorderClass
          : 'border-[#30363D] hover:border-[#86EFAC]/60'
      }`}
    >
      {/* NIST 800-53 Severity Top Accent Bar when Overlay is Active */}
      {showNistOverlay && (
        <div
          className="absolute inset-x-0 top-0 h-1 rounded-t-xl"
          style={{ backgroundColor: nistEval.statusHex }}
        />
      )}

      {/* Category Tag Header */}
      <div className="flex items-center justify-between gap-1 mb-2">
        <div className="flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#86EFAC]/15 text-[#86EFAC] border border-[#86EFAC]/30">
            {getChildIcon(data.label, metadata.technology)}
          </span>
          <span className="text-[10px] font-semibold tracking-wider uppercase text-[#86EFAC]">
            L3 · Data Sink / Store
          </span>
        </div>

        <div className="flex items-center gap-1">
          {showNistOverlay ? (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-bold text-white shadow-xs font-mono tabular-nums"
              style={{ backgroundColor: nistEval.statusHex }}
              title={`NIST 800-53 Coverage: ${nistEval.severityLabel} (${nistEval.coverageScore}%) · ${nistEval.gapSummary}`}
            >
              <span>NIST {nistEval.severityLabel}</span>
              <span>·</span>
              <span>{nistEval.coverageScore}%</span>
            </span>
          ) : (
            <>
              {dq && (
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColors[worstStatus]}`}
                  title={`Data Quality Score: ${dq.score ?? 100}%\nWorst Status: ${worstStatus}`}
                >
                  DQ: {dq.score ?? 100}%
                </span>
              )}
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-[#86EFAC]/30 bg-[#86EFAC]/10 text-[#86EFAC]">
                Sink
              </span>
            </>
          )}
        </div>
      </div>

      {/* Main Node Label */}
      <div className="text-sm font-semibold text-[#F1F5F9] truncate" title={data.label}>
        {data.label}
      </div>

      {/* Tech / Downstream Storage specs */}
      {(visibility.showProtocolAndTech || visibility.showClassification) && (
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
          {visibility.showProtocolAndTech ? (
            <span className="truncate max-w-[130px] text-slate-300">
              {metadata.technology || 'Persistent Storage'}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-emerald-400/90">
              {metadata.encryptionAtRest || 'Encrypted Store'}
            </span>
          )}
          {visibility.showClassification && metadata.dataClassification && (
            <span className="text-[9px] font-mono text-slate-400 bg-slate-800 px-1 py-0.5 rounded">
              {metadata.dataClassification}
            </span>
          )}
        </div>
      )}

      {/* Statutory Mandate / Retention Line for Compliance Officer / Architect */}
      {visibility.showStatutoryMandates && (metadata.statutoryMandate || metadata.retentionPeriod) && (
        <div className="mt-1 text-[9px] font-mono text-emerald-300/90 truncate">
          {metadata.statutoryMandate || metadata.retentionPeriod}
        </div>
      )}

      {/* Automatic NIST SP 800-53 Rev 5 (OSCAL v1.4.0) Key Controls Strip */}
      {(visibility.showNistControls || showNistOverlay) && nistControls.length > 0 && (
        <div
          className={`mt-1.5 pt-1.5 border-t transition-colors ${
            showNistOverlay
              ? nistEval.severity === 'CRITICAL'
                ? 'border-rose-500/50 bg-rose-950/35 -mx-2 px-2 py-1.5 rounded-lg'
                : nistEval.severity === 'WARNING'
                ? 'border-amber-500/40 bg-amber-950/30 -mx-2 px-2 py-1.5 rounded-lg'
                : 'border-emerald-500/40 bg-emerald-950/25 -mx-2 px-2 py-1.5 rounded-lg'
              : 'border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[9px] font-mono">
            <span
              className={`uppercase tracking-wider shrink-0 font-semibold ${
                showNistOverlay
                  ? nistEval.severity === 'CRITICAL'
                    ? 'text-rose-300'
                    : nistEval.severity === 'WARNING'
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                  : 'text-slate-500'
              }`}
            >
              NIST 800-53:
            </span>
            <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5 truncate">
              {nistControls.map((ctrl, idx) => (
                <span
                  key={ctrl.id}
                  title={`NIST SP 800-53 Rev 5 (${ctrl.id} · ${ctrl.title})\nStatus: ${ctrl.status}\n${ctrl.evidence}`}
                  className={
                    ctrl.status === 'GAP'
                      ? 'text-rose-400 font-bold'
                      : ctrl.status === 'PARTIAL'
                      ? 'text-amber-300 font-semibold'
                      : showNistOverlay
                      ? 'text-emerald-300 font-semibold'
                      : 'text-cyan-300 font-medium'
                  }
                >
                  {ctrl.id}
                  {showNistOverlay && (
                    <span className="ml-0.5 text-[8px]">
                      {ctrl.status === 'GAP' ? '!' : ctrl.status === 'PARTIAL' ? '~' : '✓'}
                    </span>
                  )}
                  {idx < nistControls.length - 1 && (
                    <span className="text-slate-700 ml-1.5" aria-hidden="true">·</span>
                  )}
                </span>
              ))}
            </div>
          </div>
          {showNistOverlay && (
            <div
              className={`mt-1 text-[8.5px] font-mono truncate ${
                nistEval.severity === 'CRITICAL'
                  ? 'text-rose-300'
                  : nistEval.severity === 'WARNING'
                  ? 'text-amber-200'
                  : 'text-emerald-300'
              }`}
              title={nistEval.gapSummary}
            >
              {nistEval.gapSummary}
            </div>
          )}
        </div>
      )}

      {/* DQ Dimension Strip */}
      {visibility.showDqDimensions && dq?.rules && dq.rules.length > 0 && (
        <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] font-mono">
          {dq.rules.map((r, idx) => (
            <span
              key={idx}
              title={`${r.dimension}: ${r.ruleDescription}`}
              className={
                r.status === 'CRITICAL'
                  ? 'text-rose-400 font-semibold'
                  : r.status === 'WARN'
                  ? 'text-amber-300'
                  : 'text-slate-400'
              }
            >
              {r.dimension}
              {idx < (dq.rules?.length ?? 0) - 1 && (
                <span className="text-slate-700 ml-2" aria-hidden="true">·</span>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Connection Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-[#86EFAC] !border-2 !border-[#0D1117] hover:!scale-125 transition-transform"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-[#86EFAC] !border-2 !border-[#0D1117] hover:!scale-125 transition-transform"
      />
    </div>
  );
});

ChildNode.displayName = 'ChildNode';
