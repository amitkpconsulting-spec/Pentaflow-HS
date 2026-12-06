import React, { useState } from 'react';
import {
  EnterpriseArchitectureSuiteReport,
  ModernArchitectureAttributeId,
  ZACHMAN_COLUMNS,
  ZACHMAN_ROWS,
  ZachmanCell,
} from '../../utils/enterpriseArchitectureFrameworksEngine';
import {
  X,
  Layers,
  Compass,
  Grid,
  BookOpen,
  Cloud,
  Activity,
  Database,
  Network,
  GitBranch,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Crosshair,
} from 'lucide-react';

interface EnterpriseArchitectureFrameworksModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: EnterpriseArchitectureSuiteReport;
  onApplyModernAttribute: (
    attributeId: ModernArchitectureAttributeId | 'all_modern_stack'
  ) => void;
  onSelectNodeOnCanvas?: (nodeId: string) => void;
}

export const EnterpriseArchitectureFrameworksModal: React.FC<
  EnterpriseArchitectureFrameworksModalProps
> = ({
  isOpen,
  onClose,
  report,
  onApplyModernAttribute,
  onSelectNodeOnCanvas,
}) => {
  const [activeTab, setActiveTab] = useState<
    'modern' | 'zachman' | 'togaf' | 'dama'
  >('modern');
  const [selectedZachmanCell, setSelectedZachmanCell] =
    useState<ZachmanCell | null>(() => report.zachmanMatrix[12] || report.zachmanMatrix[0] || null);

  if (!isOpen) return null;

  const getModernAttrIcon = (id: ModernArchitectureAttributeId) => {
    switch (id) {
      case 'cloud_native':
        return <Cloud className="w-4 h-4 text-sky-400" />;
      case 'realtime_streaming':
        return <Activity className="w-4 h-4 text-emerald-400" />;
      case 'elt_integration':
        return <Database className="w-4 h-4 text-amber-400" />;
      case 'data_fabric':
        return <Network className="w-4 h-4 text-purple-400" />;
      case 'loosely_coupled':
        return <GitBranch className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-150">
      <div className="relative flex flex-col w-full max-w-6xl max-h-[90vh] rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-300">
              <Compass className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">
                Enterprise &amp; Modern Data Architecture Frameworks Studio
              </h2>
              <p className="text-xs text-slate-400">
                Zachman 36-Cell Ontology · TOGAF Standard (BDAA &amp; ADM) · DAMA-DMBOK2 · Modern Data Architecture (ELT &amp; Data Fabric)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Summary Telemetry Strip */}
            <div className="hidden md:flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
              <span>
                Zachman: <strong className="text-sky-300">{report.zachmanScore}%</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                TOGAF: <strong className="text-amber-300">{report.togafScore}%</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                DAMA-DMBOK2: <strong className="text-emerald-300">{report.damaScore}%</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Modern Stack: <strong className="text-indigo-300">{report.modernArchitectureScore}%</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              title="Close Architecture Frameworks Studio"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/50 px-6 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('modern')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'modern'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>1. Modern Data Architecture (5 Pillars)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('zachman')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'zachman'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>2. The Zachman Framework (36-Cell Matrix)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('togaf')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'togaf'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3. TOGAF Standard (BDAA &amp; ADM)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('dama')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'dama'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>4. DAMA-DMBOK2 (11 Knowledge Areas)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onApplyModernAttribute('all_modern_stack')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/25 transition cursor-pointer"
            title="Inject all 5 Modern Data Architecture capabilities (Cloud-Native K8s, Real-Time Kafka/CDC, ELT Lakehouse, Data Fabric, and Loosely Coupled Event Broker) into the live Data Flow"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Apply Full Modern Data Architecture Stack</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* =================================================================
              TAB 1: LEVERAGING A MODERN DATA ARCHITECTURE (5 ATTRIBUTES)
             ================================================================= */}
          {activeTab === 'modern' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="max-w-3xl">
                  <h3 className="text-sm font-bold text-white">
                    Leveraging a Modern Data Architecture (AI, ML, IoT, ELT &amp; Data Fabric)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Evaluate and inject the 5 foundational attributes of contemporary data architectures—Cloud-Native Design, Real-Time Data Streaming, ELT Data Integration, Data Fabric Architecture, and Loosely Coupled Architecture—directly into your active Data Flow Diagram.
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-slate-400">Modern Readiness</div>
                  <div className="text-xl font-bold text-indigo-300">
                    {report.modernArchitectureScore}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {report.modernAttributes.map((attr) => (
                  <div
                    key={attr.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3 hover:border-slate-700 transition"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-950 border border-slate-800">
                            {getModernAttrIcon(attr.id)}
                          </span>
                          <div>
                            <h4 className="text-xs font-bold text-white">
                              {attr.title}
                            </h4>
                            <p className="text-[11px] text-slate-400">
                              {attr.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 font-mono tabular-nums text-xs shrink-0">
                          <span
                            className={
                              attr.adopted ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-semibold'
                            }
                          >
                            {attr.score}% · {attr.adopted ? 'Active' : 'Ready to Inject'}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">
                        {attr.description}
                      </p>

                      <div className="rounded-lg bg-slate-950/80 border border-slate-800/80 p-2.5 space-y-1 text-[11px]">
                        <div className="font-semibold text-slate-300">
                          Architectural Signals &amp; Benefits:
                        </div>
                        {attr.detectedSignals.map((sig, idx) => (
                          <div key={idx} className="flex items-center gap-1.5 text-slate-400">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{sig}</span>
                          </div>
                        ))}
                        <div className="text-indigo-300 pt-1">
                          Benefit: {attr.architecturalBenefit}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-400">
                        Updates @xyflow/react AST &amp; 5-Layer Taxonomy
                      </span>
                      <button
                        type="button"
                        onClick={() => onApplyModernAttribute(attr.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-xs font-semibold text-slate-100 hover:text-white border border-slate-700 hover:border-indigo-500 transition cursor-pointer"
                      >
                        <span>{attr.blueprintActionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: THE ZACHMAN FRAMEWORK (36-CELL MATRIX ONTOLOGY)
             ================================================================= */}
          {activeTab === 'zachman' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
                <div className="max-w-3xl">
                  <h3 className="text-sm font-bold text-white">
                    The Zachman Framework — 36-Cell Enterprise Architecture Ontology
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Classifies and organizes your active Data Flow across the 6 Stakeholder Perspectives (Rows) and 6 Interrogatives: What, How, Where, Who, When, and Why (Columns). Click any cell to inspect its live artifacts and focus corresponding canvas nodes.
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-slate-400">Ontology Coverage</div>
                  <div className="text-xl font-bold text-sky-300">
                    36 / 36 Cells ({report.zachmanScore}%)
                  </div>
                </div>
              </div>

              {/* Selected Cell Inspector Banner */}
              {selectedZachmanCell && (
                <div className="rounded-xl border border-sky-500/40 bg-slate-900/90 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-sky-300">
                        Cell #{selectedZachmanCell.cellNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-white">
                        {selectedZachmanCell.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-400 uppercase">
                        {selectedZachmanCell.colId.toUpperCase()} ×{' '}
                        {
                          ZACHMAN_ROWS.find((r) => r.id === selectedZachmanCell.rowId)
                            ?.perspective
                        }
                      </span>
                    </div>

                    {selectedZachmanCell.mappedNodeIds.length > 0 && onSelectNodeOnCanvas && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectNodeOnCanvas(selectedZachmanCell.mappedNodeIds[0]);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>
                          Inspect Mapped Node on Canvas ({selectedZachmanCell.mappedNodeIds.length})
                        </span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-300">
                    {selectedZachmanCell.summary}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-sky-200">
                    <span className="text-slate-400">Active Artifacts:</span>
                    {selectedZachmanCell.artifacts.map((art, idx) => (
                      <React.Fragment key={idx}>
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span>{art}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* 6x6 Matrix Grid */}
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-900">
                      <th className="p-3 font-semibold text-slate-300 w-44 border-r border-slate-800">
                        Perspective \ Interrogative
                      </th>
                      {ZACHMAN_COLUMNS.map((col) => (
                        <th
                          key={col.id}
                          className="p-3 border-r border-slate-800 last:border-r-0 min-w-[165px]"
                        >
                          <div
                            className="font-mono font-bold text-xs"
                            style={{ color: col.color }}
                          >
                            {col.question}
                          </div>
                          <div className="text-[10px] font-normal text-slate-400">
                            {col.focus}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ZACHMAN_ROWS.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-slate-800/80 last:border-b-0"
                      >
                        <td className="p-3 bg-slate-900/60 border-r border-slate-800 align-top">
                          <div className="font-semibold text-slate-200 text-xs">
                            R{row.rowNumber}. {row.perspective}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                            {row.stakeholder}
                          </div>
                        </td>
                        {ZACHMAN_COLUMNS.map((col) => {
                          const cell = report.zachmanMatrix.find(
                            (c) => c.rowId === row.id && c.colId === col.id
                          );
                          if (!cell) return <td key={col.id} />;
                          const isSelected =
                            selectedZachmanCell?.cellNumber === cell.cellNumber;
                          return (
                            <td
                              key={col.id}
                              onClick={() => setSelectedZachmanCell(cell)}
                              className={`p-2.5 border-r border-slate-800/80 last:border-r-0 align-top cursor-pointer transition ${
                                isSelected
                                  ? 'bg-sky-950/60 ring-1 ring-inset ring-sky-400'
                                  : 'hover:bg-slate-900/80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="font-mono text-[10px] text-slate-400">
                                  #{cell.cellNumber}
                                </span>
                                <span className="text-[10px] font-mono text-emerald-400">
                                  {cell.artifacts.length} items
                                </span>
                              </div>
                              <div className="font-semibold text-slate-100 text-[11px] leading-snug mb-1">
                                {cell.title}
                              </div>
                              <div className="text-[10px] text-slate-400 line-clamp-2">
                                {cell.artifacts.slice(0, 2).join(' · ')}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 3: THE TOGAF STANDARD (BDAA DOMAINS & ADM CYCLE)
             ================================================================= */}
          {activeTab === 'togaf' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="max-w-3xl">
                  <h3 className="text-sm font-bold text-white">
                    The TOGAF Standard — Enterprise Architecture Methodology (BDAA &amp; ADM Cycle)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Comprehensive approach to designing, planning, implementing, and governing your enterprise architecture across Business, Data, Application, and Technology domains.
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-slate-400">TOGAF ADM Alignment</div>
                  <div className="text-xl font-bold text-amber-300">
                    {report.togafScore}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.togafDomains.map((dom) => (
                  <div
                    key={dom.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono text-amber-300">
                          {dom.admPhase}
                        </div>
                        <h4 className="text-xs font-bold text-white mt-0.5">
                          {dom.name}
                        </h4>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-bold text-emerald-400">
                        {dom.score}% · {dom.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {dom.summary}
                    </p>

                    <div className="space-y-1 text-[11px]">
                      <div className="font-semibold text-slate-300">
                        TOGAF ADM Deliverables &amp; Artifacts:
                      </div>
                      {dom.deliverables.map((del, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 text-slate-400">
                          <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>{del}</span>
                        </div>
                      ))}
                    </div>

                    {dom.mappedNodeLabels.length > 0 && (
                      <div className="pt-2 border-t border-slate-800/80 text-[11px] font-mono text-slate-400">
                        Mapped Nodes: {dom.mappedNodeLabels.slice(0, 4).join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 4: DAMA-DMBOK2 (11 DATA MANAGEMENT KNOWLEDGE WHEEL AREAS)
             ================================================================= */}
          {activeTab === 'dama' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="max-w-3xl">
                  <h3 className="text-sm font-bold text-white">
                    DAMA-DMBOK2 — Data Management Body of Knowledge (2nd Edition)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Comprehensive evaluation of principles and practices across all 11 DAMA-DMBOK2 Knowledge Wheel Areas and the 6 Core Data Quality Dimensions.
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-xs text-slate-400">DAMA-DMBOK2 Maturity</div>
                  <div className="text-xl font-bold text-emerald-300">
                    {report.damaScore}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {report.damaKnowledgeAreas.map((ka) => (
                  <div
                    key={ka.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {ka.areaNumber.toString().padStart(2, '0')}. {ka.name}
                      </span>
                      <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400">
                        {ka.score}%
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-300">
                      {ka.principlesApplied.map((p, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span>{p}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-1.5 border-t border-slate-800/80 text-[10px] font-mono text-slate-400">
                      Controls: {ka.activeControls.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900/90 px-6 py-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span>Enterprise Ontology &amp; Modern Data Architecture Engine</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300">
              Composite Readiness: {report.overallEnterpriseScore}%
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
