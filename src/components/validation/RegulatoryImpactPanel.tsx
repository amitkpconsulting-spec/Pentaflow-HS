/**
 * Regulatory Impact Over Data & IT Architecture Inspector Panel
 *
 * Displays the real-time statutory and control impact assessment across:
 * 1. Data Flow Assets (Sources, Processing Operations, Storage Sinks)
 * 2. IT Architecture Components (Edge WAF/Ingress, Compute Pods, Service Mesh, KMS/HSM, Cross-Border Cloud Regions)
 * 3. Statutory Clauses (DPDP Act 2023 Sec 6/8/9/10/16, GDPR Art 6/28/32/44, ISO 27701, NIST SP 800-53 Rev 5)
 */

import React from 'react';
import {
  RegulatoryImpactReport,
  EnterpriseFlowMode,
  ENTERPRISE_FLOW_MODES,
} from '../../utils/multiFlowPerspectiveEngine';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Server,
  Database,
  Scale,
  Wrench,
  X,
  CheckCircle2,
  Globe,
  Cpu,
} from 'lucide-react';

interface RegulatoryImpactPanelProps {
  isOpen: boolean;
  onClose: () => void;
  report: RegulatoryImpactReport;
  activeFlowMode: EnterpriseFlowMode;
  onSwitchFlowMode: (mode: EnterpriseFlowMode) => void;
  onAutoRemediateRegulatoryGaps: () => void;
}

export const RegulatoryImpactPanel: React.FC<RegulatoryImpactPanelProps> = ({
  isOpen,
  onClose,
  report,
  activeFlowMode,
  onSwitchFlowMode,
  onAutoRemediateRegulatoryGaps,
}) => {
  if (!isOpen) return null;

  return (
    <div className="no-export absolute top-20 right-4 z-30 w-[min(560px,94vw)] max-h-[calc(100vh-120px)] flex flex-col rounded-2xl border border-slate-700/90 bg-slate-900/95 shadow-2xl backdrop-blur-md text-xs overflow-hidden animate-in fade-in slide-in-from-right-2">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 bg-slate-950/70">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400">
            <Scale className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Regulatory Impact over Data &amp; IT Architecture
            </h3>
            <p className="text-[11px] text-slate-400">
              Cross-layer statutory assessment (DPDPA 2023 · GDPR · NIST SP 800-53 Rev 5)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Multi-Flow Perspective Switcher Strip */}
      <div className="px-4 py-2.5 bg-slate-950/40 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-300">
          Active Flow Topology:
        </span>
        <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1 border border-slate-800">
          {ENTERPRISE_FLOW_MODES.map((fm) => {
            const isSelected = activeFlowMode === fm.id;
            return (
              <button
                key={fm.id}
                type="button"
                onClick={() => onSwitchFlowMode(fm.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {fm.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-4 gap-2 p-3.5 border-b border-slate-800 bg-slate-900/60">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-400 font-medium">Readiness Score</div>
          <div
            className={`text-lg font-mono tabular-nums font-bold mt-0.5 ${
              report.criticalGapCount > 0
                ? 'text-rose-400'
                : report.warningGapCount > 0
                ? 'text-amber-300'
                : 'text-emerald-400'
            }`}
          >
            {report.overallReadinessScore}%
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {report.compliantCount}/{report.items.length} Clauses Verified
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
            <Database className="w-3 h-3 text-indigo-400" />
            <span>Data Assets</span>
          </div>
          <div className="text-lg font-mono tabular-nums font-bold text-indigo-300 mt-0.5">
            {report.impactedDataNodeCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Sources · Ops · Sinks</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
            <Server className="w-3 h-3 text-cyan-400" />
            <span>IT Infra Nodes</span>
          </div>
          <div className="text-lg font-mono tabular-nums font-bold text-cyan-300 mt-0.5">
            {report.impactedItNodeCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">VPC · K8s · HSM</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5">
          <div className="text-[10px] text-slate-400 font-medium">Open Gaps</div>
          <div className="text-lg font-mono tabular-nums font-bold text-white mt-0.5">
            <span className="text-rose-400">{report.criticalGapCount}C</span>
            <span className="text-slate-600 mx-1">/</span>
            <span className="text-amber-300">{report.warningGapCount}W</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {report.crossBorderActive ? 'Cross-Border Active' : 'Domestic Sovereign'}
          </div>
        </div>
      </div>

      {/* Scrollable Clause-by-Clause Impact Matrix */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {report.items.map((item) => {
          const isCrit = item.severity === 'CRITICAL';
          const isWarn = item.severity === 'WARNING';

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-3 transition ${
                isCrit
                  ? 'border-rose-500/40 bg-rose-950/20'
                  : isWarn
                  ? 'border-amber-500/40 bg-amber-950/15'
                  : 'border-emerald-500/30 bg-slate-950/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                    <span className="text-amber-300 font-semibold">{item.clauseCode}</span>
                    <span>·</span>
                    <span className="text-indigo-300">NIST {item.nistMapping}</span>
                    <span>·</span>
                    <span>{item.domain}</span>
                  </div>
                  <div className="font-bold text-white text-xs mt-0.5">{item.title}</div>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                    isCrit
                      ? 'bg-[#EF4444] text-white'
                      : isWarn
                      ? 'bg-[#F59E0B] text-slate-950'
                      : 'bg-[#10B981] text-slate-950'
                  }`}
                >
                  {isCrit ? (
                    <ShieldAlert className="w-3 h-3" />
                  ) : isWarn ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  <span>{item.severity}</span>
                </span>
              </div>

              <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                {item.finding}
              </p>

              {/* Impacted Data Assets vs Impacted IT Architecture Components */}
              <div className="mt-2.5 pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10.5px]">
                <div>
                  <span className="text-slate-400 font-semibold block mb-0.5">
                    Impacted Data Flow Assets:
                  </span>
                  <span className="text-indigo-200 font-mono">
                    {item.impactedDataAssets.length > 0
                      ? item.impactedDataAssets.join(' · ')
                      : 'All Ingress & Storage Contracts'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block mb-0.5">
                    Impacted IT Architecture Nodes:
                  </span>
                  <span className="text-cyan-200 font-mono">
                    {item.impactedItComponents.join(' · ')}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Action Bar */}
      <div className="border-t border-slate-800 bg-slate-950 px-4 py-3 flex items-center justify-between gap-3">
        <div className="text-[11px] text-slate-400">
          {report.criticalGapCount + report.warningGapCount > 0 ? (
            <span>
              Auto-remediate statutory &amp; IT security gaps across active flow topology.
            </span>
          ) : (
            <span className="text-emerald-400 font-medium">
              All Data &amp; IT Regulatory Impact gates are compliant.
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onAutoRemediateRegulatoryGaps}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-lg shadow-amber-600/25 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <Wrench className="w-3.5 h-3.5" />
          <span>Mitigate Regulatory &amp; IT Gaps</span>
        </button>
      </div>
    </div>
  );
};
