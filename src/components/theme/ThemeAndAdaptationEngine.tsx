import React, { useState, useEffect, useCallback } from 'react';
import {
  Monitor,
  Tablet,
  Smartphone,
  Maximize,
  Palette,
  Check,
  Copy,
  X,
  Sliders,
  FolderOpen,
  Plus,
  Shield,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { StakeholderPersona } from '../../types/dfd';
import { LayeringViewMode, TaxonomyLayerId } from '../canvas/LayeringViewSwitcher';
import { STAKEHOLDER_PERSONA_CONFIGS } from '../canvas/FlowDisplayDropdown';

export type EcosystemThemeId = 'technoscope' | 'bharat' | 'hybrid';

export type ForcedAdaptationMode = 'auto' | 'Mobile' | 'Tablet' | 'Monitor' | 'Ultrawide';

export interface ThemeTokenSwatch {
  name: string;
  cssVar: string;
  hex: string;
  role: string;
}

export interface EcosystemThemeConfig {
  id: EcosystemThemeId;
  label: string;
  shortCode: 'TS' | 'BH' | 'HY';
  tagline: string;
  badgeColor: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  canvasHex: string;
  surfaceHex: string;
  elevatedHex: string;
  borderHex: string;
  textPrimaryHex: string;
  textSecondaryHex: string;
  swatches: ThemeTokenSwatch[];
}

export const ECOSYSTEM_THEMES: Record<EcosystemThemeId, EcosystemThemeConfig> = {
  technoscope: {
    id: 'technoscope',
    label: 'Technoscope',
    shortCode: 'TS',
    tagline: 'Cyber Neon & Deep Navy',
    badgeColor: '#00d2ff',
    primaryHex: '#00d2ff',
    secondaryHex: '#ff6a00',
    accentHex: '#ffa347',
    canvasHex: '#071526',
    surfaceHex: '#0e233d',
    elevatedHex: '#153257',
    borderHex: '#1d426d',
    textPrimaryHex: '#f0f9ff',
    textSecondaryHex: '#8ba5c2',
    swatches: [
      { name: 'Cyan Primary', cssVar: '--color-technoscope-cyan', hex: '#00d2ff', role: 'Primary Action' },
      { name: 'Electric Orange', cssVar: '--color-technoscope-orange', hex: '#ff6a00', role: 'Secondary Action' },
      { name: 'Navy Canvas', cssVar: '--color-technoscope-navy-canvas', hex: '#071526', role: 'Void Substrate' },
      { name: 'Navy Surface', cssVar: '--color-technoscope-navy-surface', hex: '#0e233d', role: 'Card Surface' },
      { name: 'Navy Elevated', cssVar: '--color-technoscope-navy-elevated', hex: '#153257', role: 'Floating Tray' },
      { name: 'Navy Border', cssVar: '--color-technoscope-navy-border', hex: '#1d426d', role: 'Structural Hairline' },
    ],
  },
  bharat: {
    id: 'bharat',
    label: 'Bharat',
    shortCode: 'BH',
    tagline: 'Sovereign Saffron, Chakra Navy & Tiranga Green',
    badgeColor: '#ff7722',
    primaryHex: '#ff7722',
    secondaryHex: '#138808',
    accentHex: '#0088cc',
    canvasHex: '#061325',
    surfaceHex: '#0f2347',
    elevatedHex: '#183363',
    borderHex: '#234780',
    textPrimaryHex: '#f8fafc',
    textSecondaryHex: '#94b4d8',
    swatches: [
      { name: 'Sovereign Saffron', cssVar: '--color-bharat-saffron', hex: '#ff7722', role: 'Primary Action' },
      { name: 'Tiranga Green', cssVar: '--color-bharat-green', hex: '#138808', role: 'Compliance & Trust' },
      { name: 'Chakra Navy Deep', cssVar: '--color-bharat-navy-deep', hex: '#061325', role: 'Void Substrate' },
      { name: 'Chakra Surface', cssVar: '--color-bharat-navy-surface', hex: '#0f2347', role: 'Card Surface' },
      { name: 'Chakra Elevated', cssVar: '--color-bharat-navy-elevated', hex: '#183363', role: 'Floating Tray' },
      { name: 'Bharat Cyan', cssVar: '--color-bharat-cyan', hex: '#0088cc', role: 'Telemetry Accent' },
    ],
  },
  hybrid: {
    id: 'hybrid',
    label: 'Hybrid',
    shortCode: 'HY',
    tagline: 'Telemetry Mesh & Unified Fusion',
    badgeColor: '#22a915',
    primaryHex: '#00d2ff',
    secondaryHex: '#ff7722',
    accentHex: '#138808',
    canvasHex: '#06101e',
    surfaceHex: '#0a1c33',
    elevatedHex: '#122a4c',
    borderHex: '#1a3c69',
    textPrimaryHex: '#f0f9ff',
    textSecondaryHex: '#8ba5c2',
    swatches: [
      { name: 'Hybrid Cyan', cssVar: '--color-hybrid-cyan', hex: '#00d2ff', role: 'Primary Action' },
      { name: 'Hybrid Saffron', cssVar: '--color-hybrid-saffron', hex: '#ff7722', role: 'Secondary Action' },
      { name: 'Hybrid Green', cssVar: '--color-hybrid-green', hex: '#138808', role: 'Governance Accent' },
      { name: 'Fusion Canvas', cssVar: '--color-hybrid-canvas', hex: '#06101e', role: 'Void Substrate' },
      { name: 'Fusion Surface', cssVar: '--color-hybrid-surface', hex: '#0a1c33', role: 'Card Surface' },
      { name: 'Fusion Elevated', cssVar: '--color-hybrid-elevated', hex: '#122a4c', role: 'Floating Tray' },
    ],
  },
};

export type ViewportBracket =
  | 'Ultrawide 4K / Monitor'
  | 'Desktop Monitor'
  | 'Tablet'
  | 'Mobile Smartphone';

export interface ScreenAdaptationTelemetry {
  width: number;
  height: number;
  dpr: number;
  bracket: ViewportBracket;
  shortBracket: 'Ultrawide' | 'Monitor' | 'Tablet' | 'Mobile';
  isMobile: boolean;
  isTablet: boolean;
  isUltrawide: boolean;
  forcedMode: ForcedAdaptationMode;
  isForced: boolean;
  setForcedMode: (mode: ForcedAdaptationMode) => void;
  forceResyncAdaptation: () => void;
}

export function resolveViewportBracket(
  width: number,
  forcedMode: ForcedAdaptationMode = 'auto'
): {
  bracket: ViewportBracket;
  shortBracket: 'Ultrawide' | 'Monitor' | 'Tablet' | 'Mobile';
  isMobile: boolean;
  isTablet: boolean;
  isUltrawide: boolean;
} {
  if (forcedMode === 'Mobile') {
    return {
      bracket: 'Mobile Smartphone',
      shortBracket: 'Mobile',
      isMobile: true,
      isTablet: false,
      isUltrawide: false,
    };
  }
  if (forcedMode === 'Tablet') {
    return {
      bracket: 'Tablet',
      shortBracket: 'Tablet',
      isMobile: false,
      isTablet: true,
      isUltrawide: false,
    };
  }
  if (forcedMode === 'Monitor') {
    return {
      bracket: 'Desktop Monitor',
      shortBracket: 'Monitor',
      isMobile: false,
      isTablet: false,
      isUltrawide: false,
    };
  }
  if (forcedMode === 'Ultrawide') {
    return {
      bracket: 'Ultrawide 4K / Monitor',
      shortBracket: 'Ultrawide',
      isMobile: false,
      isTablet: false,
      isUltrawide: true,
    };
  }

  if (width >= 1680) {
    return {
      bracket: 'Ultrawide 4K / Monitor',
      shortBracket: 'Ultrawide',
      isMobile: false,
      isTablet: false,
      isUltrawide: true,
    };
  }
  if (width >= 1024) {
    return {
      bracket: 'Desktop Monitor',
      shortBracket: 'Monitor',
      isMobile: false,
      isTablet: false,
      isUltrawide: width >= 1440,
    };
  }
  if (width >= 640) {
    return {
      bracket: 'Tablet',
      shortBracket: 'Tablet',
      isMobile: false,
      isTablet: true,
      isUltrawide: false,
    };
  }
  return {
    bracket: 'Mobile Smartphone',
    shortBracket: 'Mobile',
    isMobile: true,
    isTablet: false,
    isUltrawide: false,
  };
}

/**
 * Automatic High-DPI & Viewport Screen Adaptation Hook with Forced Override Support
 * Automatically observes window, visualViewport, and root element ResizeObserver,
 * while allowing users to force a specific adaptation profile if automatic detection is constrained.
 */
export function useScreenAdaptation(): ScreenAdaptationTelemetry {
  const [forcedMode, setForcedModeState] = useState<ForcedAdaptationMode>(() => {
    try {
      const saved = localStorage.getItem('pentaflow_forced_adaptation') as ForcedAdaptationMode | null;
      if (
        saved &&
        (saved === 'auto' ||
          saved === 'Mobile' ||
          saved === 'Tablet' ||
          saved === 'Monitor' ||
          saved === 'Ultrawide')
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });

  const readLiveMetrics = useCallback(() => {
    if (typeof window === 'undefined') {
      return { w: 1440, h: 900, dpr: 1 };
    }
    const rootEl = document.documentElement;
    const w = Math.round(
      window.visualViewport?.width || rootEl?.clientWidth || window.innerWidth || 1440
    );
    const h = Math.round(
      window.visualViewport?.height || rootEl?.clientHeight || window.innerHeight || 900
    );
    const dpr = Math.round((window.devicePixelRatio || 1) * 10) / 10;
    return { w, h, dpr };
  }, []);

  const [metrics, setMetrics] = useState<{ w: number; h: number; dpr: number }>(() =>
    readLiveMetrics()
  );

  const setForcedMode = useCallback((nextMode: ForcedAdaptationMode) => {
    setForcedModeState(nextMode);
    try {
      localStorage.setItem('pentaflow_forced_adaptation', nextMode);
    } catch {
      // ignore storage errors
    }
    // Dispatch resize event so any canvas / Dagre / ReactFlow viewport recalculates immediately
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 50);
    }
  }, []);

  const forceResyncAdaptation = useCallback(() => {
    const fresh = readLiveMetrics();
    setMetrics(fresh);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('resize'));
    }
  }, [readLiveMetrics]);

  useEffect(() => {
    let timeoutId: number | null = null;

    const updateViewport = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        setMetrics(readLiveMetrics());
      }, 40);
    };

    window.addEventListener('resize', updateViewport, { passive: true });
    window.addEventListener('orientationchange', updateViewport, { passive: true });
    window.visualViewport?.addEventListener('resize', updateViewport, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.documentElement) {
      resizeObserver = new ResizeObserver(() => {
        updateViewport();
      });
      resizeObserver.observe(document.documentElement);
    }

    return () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
      resizeObserver?.disconnect();
    };
  }, [readLiveMetrics]);

  const resolved = resolveViewportBracket(metrics.w, forcedMode);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute(
        'data-screen-adaptation',
        forcedMode === 'auto' ? `auto-${resolved.shortBracket.toLowerCase()}` : `forced-${forcedMode.toLowerCase()}`
      );
    }
  }, [forcedMode, resolved.shortBracket]);

  return {
    width: metrics.w,
    height: metrics.h,
    dpr: metrics.dpr,
    bracket: resolved.bracket,
    shortBracket: resolved.shortBracket,
    isMobile: resolved.isMobile,
    isTablet: resolved.isTablet,
    isUltrawide: resolved.isUltrawide,
    forcedMode,
    isForced: forcedMode !== 'auto',
    setForcedMode,
    forceResyncAdaptation,
  };
}

/**
 * Helper to render the appropriate viewport bracket icon
 */
const renderBracketIcon = (
  shortBracket: 'Ultrawide' | 'Monitor' | 'Tablet' | 'Mobile',
  className = 'w-3.5 h-3.5 text-[var(--sys-action-primary)] shrink-0'
) => {
  if (shortBracket === 'Ultrawide') return <Maximize className={className} />;
  if (shortBracket === 'Monitor') return <Monitor className={className} />;
  if (shortBracket === 'Tablet') return <Tablet className={className} />;
  return <Smartphone className={className} />;
};

/**
 * Full-Screen Ecosystem Token & Screen Adaptation Inspector Modal
 */
export const AdaptationTokenInspectorModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  telemetry: ScreenAdaptationTelemetry;
  activeTheme: EcosystemThemeId;
  onSelectTheme: (theme: EcosystemThemeId) => void;
}> = ({ isOpen, onClose, telemetry, activeTheme, onSelectTheme }) => {
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const currentTheme = ECOSYSTEM_THEMES[activeTheme];

  const handleCopyToken = useCallback((value: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(value);
    }
    setCopiedToken(value);
    setTimeout(() => setCopiedToken(null), 1800);
  }, []);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-4xl rounded-t-2xl sm:rounded-2xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-surface)] text-[var(--sys-text-primary)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)]">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5 text-[var(--sys-action-primary)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--sys-text-primary)]">
                Ecosystem Theme Palette &amp; Screen Adaptation Engine
              </h2>
              <p className="text-xs text-[var(--sys-text-secondary)]">
                Automatic High-DPI Viewport Telemetry + Force Screen Adaptiveness Override
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-surface)] hover:bg-[var(--sys-bg-elevated)] text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)] transition cursor-pointer"
            title="Close Inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-6">
          {/* 01. Automatic & Forced Screen Adaptation Controls */}
          <div className="rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[var(--sys-text-primary)] flex items-center gap-2">
                  <span>01. Screen Adaptiveness Mode</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                      telemetry.isForced
                        ? 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                        : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {telemetry.isForced
                      ? `FORCED OVERRIDE: ${telemetry.forcedMode.toUpperCase()}`
                      : `AUTOMATIC (${telemetry.shortBracket.toUpperCase()})`}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--sys-text-secondary)] mt-0.5">
                  Screen adaptiveness runs automatically via ResizeObserver. If automatic screen adaptiveness is not responding in your container, force a specific viewport profile below.
                </p>
              </div>
              <button
                type="button"
                onClick={telemetry.forceResyncAdaptation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-surface)] hover:bg-[var(--sys-bg-elevated)] text-xs font-semibold text-[var(--sys-action-primary)] transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Force Re-Sync Now</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto Detect', sub: `Live (${telemetry.width}×${telemetry.height})` },
                  { id: 'Mobile', label: 'Force Mobile', sub: '< 640px Layout' },
                  { id: 'Tablet', label: 'Force Tablet', sub: '640–1023px Layout' },
                  { id: 'Monitor', label: 'Force Monitor', sub: '1024–1679px Layout' },
                  { id: 'Ultrawide', label: 'Force Ultrawide', sub: '1680px+ 4K Layout' },
                ] as const
              ).map((opt) => {
                const isSelected = telemetry.forcedMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => telemetry.setForcedMode(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-[var(--sys-action-primary)] bg-[var(--sys-bg-elevated)] text-[var(--sys-text-primary)] shadow-sm'
                        : 'border-[var(--sys-border-subtle)] bg-[var(--sys-bg-surface)]/60 text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)]'
                    }`}
                  >
                    <div className="text-xs font-bold flex items-center justify-between">
                      <span>{opt.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[var(--sys-action-primary)]" />}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--sys-text-secondary)] mt-0.5">
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4-Column Screen Adaptation Metric Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] p-3.5">
              <div className="text-xs text-[var(--sys-text-secondary)]">Active Profile</div>
              <div className="text-sm font-bold text-[var(--sys-text-primary)] mt-1">
                {telemetry.bracket}
              </div>
              <div className="text-[11px] font-mono text-[var(--sys-action-primary)] mt-0.5">
                {telemetry.isForced ? 'Forced Profile Active' : 'Automatic Detection'}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] p-3.5">
              <div className="text-xs text-[var(--sys-text-secondary)]">Live Dimensions</div>
              <div className="text-sm font-mono tabular-nums font-bold text-[var(--sys-text-primary)] mt-1">
                {telemetry.width}px × {telemetry.height}px
              </div>
              <div className="text-[11px] font-mono text-[var(--sys-text-secondary)] mt-0.5">
                ResizeObserver + VisualViewport
              </div>
            </div>

            <div className="rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] p-3.5">
              <div className="text-xs text-[var(--sys-text-secondary)]">Retina / OLED Scale</div>
              <div className="text-sm font-mono tabular-nums font-bold text-[var(--sys-action-primary)] mt-1">
                {telemetry.dpr}x DevicePixelRatio
              </div>
              <div className="text-[11px] font-mono text-[var(--sys-text-secondary)] mt-0.5">
                High-DPI Vector &amp; Canvas
              </div>
            </div>

            <div className="rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] p-3.5">
              <div className="text-xs text-[var(--sys-text-secondary)]">Touch Target Standard</div>
              <div className="text-sm font-mono tabular-nums font-bold text-[var(--sys-action-secondary)] mt-1">
                Min 44px × 44px
              </div>
              <div className="text-[11px] font-mono text-[var(--sys-text-secondary)] mt-0.5">
                WCAG AA Touch-First UX
              </div>
            </div>
          </div>

          {/* Ecosystem Theme Selector Cards */}
          <div>
            <div className="text-xs font-semibold text-[var(--sys-text-secondary)] mb-2.5">
              02. Ecosystem Theme Presets (100% Element Coverage)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(Object.keys(ECOSYSTEM_THEMES) as EcosystemThemeId[]).map((tKey) => {
                const tCfg = ECOSYSTEM_THEMES[tKey];
                const isSelected = activeTheme === tKey;
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => onSelectTheme(tKey)}
                    className={`min-h-[44px] text-left p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-[var(--sys-action-primary)] bg-[var(--sys-bg-elevated)] ring-1 ring-[var(--sys-action-primary)]'
                        : 'border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] hover:bg-[var(--sys-bg-elevated)]/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[var(--sys-text-primary)]">
                          {tCfg.label} ({tCfg.shortCode})
                        </span>
                        {isSelected && (
                          <span className="text-[11px] font-mono font-bold text-[var(--sys-action-primary)] flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--sys-text-secondary)] mt-1">
                        {tCfg.tagline}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {tCfg.swatches.map((s) => (
                        <span
                          key={s.cssVar}
                          className="h-5 flex-1 rounded border border-white/15"
                          style={{ backgroundColor: s.hex }}
                          title={`${s.name}: ${s.hex}`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6-Column Color Token Swatches for Active Theme */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold text-[var(--sys-text-secondary)]">
                03. Active {currentTheme.label} Semantic Token Swatches (Click to Copy Hex)
              </span>
              {copiedToken && (
                <span className="text-xs font-mono text-[var(--sys-action-primary)]">
                  Copied {copiedToken}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {currentTheme.swatches.map((swatch) => (
                <button
                  key={swatch.cssVar}
                  type="button"
                  onClick={() => handleCopyToken(swatch.hex)}
                  className="min-h-[44px] group text-left rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] hover:border-[var(--sys-action-primary)] p-2.5 transition cursor-pointer flex flex-col justify-between"
                  title={`Copy ${swatch.hex} (${swatch.cssVar})`}
                >
                  <div
                    className="h-10 w-full rounded-lg border border-white/10 mb-2 flex items-center justify-end p-1.5"
                    style={{ backgroundColor: swatch.hex }}
                  >
                    <Copy className="w-3 h-3 text-white opacity-0 group-hover:opacity-100 drop-shadow transition" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[var(--sys-text-primary)] truncate">
                      {swatch.name}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--sys-action-primary)]">
                      {swatch.hex}
                    </div>
                    <div className="text-[10px] text-[var(--sys-text-secondary)] truncate mt-0.5">
                      {swatch.role}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Bottom-Left Overlaying Theme Switcher Icon with Nested Automatic & Forced Screen Adaptiveness Controls
 */
export const EcosystemThemeSwitcher: React.FC<{
  activeTheme: EcosystemThemeId;
  onSelectTheme: (theme: EcosystemThemeId) => void;
  telemetry?: ScreenAdaptationTelemetry;
  compact?: boolean;
}> = ({ activeTheme, onSelectTheme, telemetry }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const themeOrder: EcosystemThemeId[] = ['technoscope', 'bharat', 'hybrid'];
  const currentCfg = ECOSYSTEM_THEMES[activeTheme];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleShiftNextTheme = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextIdx = (themeOrder.indexOf(activeTheme) + 1) % themeOrder.length;
    onSelectTheme(themeOrder[nextIdx]);
  };

  return (
    <>
      <div
        ref={containerRef}
        className="fixed bottom-10 left-4 z-50 select-none"
        role="group"
        aria-label="Ecosystem Theme & Screen Adaptation Switcher"
      >
        {/* Drop-Up Selection Menu (Theme Presets + Screen Adaptiveness Auto / Force Controls) */}
        {isOpen && (
          <div
            className="absolute bottom-full left-0 mb-2.5 w-76 rounded-2xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-elevated)]/95 p-3 shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-150 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 1. Theme Selection Section */}
            <div>
              <div className="flex items-center justify-between px-1 pb-2 mb-1.5 border-b border-[var(--sys-border-subtle)]">
                <span className="text-[11px] font-bold text-[var(--sys-text-primary)] flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[var(--sys-action-primary)]" />
                  <span>Ecosystem Theme</span>
                </span>
                <button
                  type="button"
                  onClick={handleShiftNextTheme}
                  className="px-2 py-0.5 rounded-md bg-[var(--sys-bg-surface)] hover:bg-[var(--sys-action-primary)] text-[10px] font-mono font-semibold text-[var(--sys-action-primary)] hover:text-[#06101e] border border-[var(--sys-border-subtle)] transition cursor-pointer"
                  title="Cycle / Shift to next theme preset"
                >
                  Shift ↻
                </button>
              </div>

              <div className="space-y-1">
                {themeOrder.map((themeKey) => {
                  const cfg = ECOSYSTEM_THEMES[themeKey];
                  const isSelected = activeTheme === themeKey;
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => {
                        onSelectTheme(themeKey);
                      }}
                      className={`min-h-[42px] w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-left transition cursor-pointer border ${
                        isSelected
                          ? 'bg-[var(--sys-bg-surface)] border-[var(--sys-action-primary)] text-[var(--sys-text-primary)] shadow-sm'
                          : 'border-transparent hover:bg-[var(--sys-bg-surface)]/70 text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                            style={{ backgroundColor: cfg.badgeColor }}
                          />
                          <span className="text-xs font-bold text-[var(--sys-text-primary)]">
                            {cfg.label}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--sys-action-primary)]">
                            {cfg.shortCode}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--sys-text-secondary)] truncate pl-4 mt-0.5">
                          {cfg.tagline}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {cfg.swatches.slice(0, 3).map((s) => (
                          <span
                            key={s.cssVar}
                            className="w-2.5 h-4 rounded-xs border border-white/15"
                            style={{ backgroundColor: s.hex }}
                          />
                        ))}
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[var(--sys-action-primary)] ml-1" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Screen Adaptiveness Section (Automatic by default + Force Usage Override) */}
            {telemetry && (
              <div className="pt-2 border-t border-[var(--sys-border-subtle)] space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-[var(--sys-text-primary)] flex items-center gap-1.5">
                    {renderBracketIcon(telemetry.shortBracket)}
                    <span>Screen Adaptiveness</span>
                  </span>
                  <span
                    className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                      telemetry.isForced
                        ? 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                        : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {telemetry.isForced ? `FORCED: ${telemetry.forcedMode}` : 'AUTO'}
                  </span>
                </div>

                {/* Live Telemetry Readout + Force Re-Sync */}
                <div className="flex items-center justify-between rounded-xl bg-[var(--sys-bg-canvas)]/90 border border-[var(--sys-border-subtle)] px-2.5 py-1.5 text-[11px]">
                  <div className="font-mono text-[var(--sys-text-secondary)]">
                    <span className="text-[var(--sys-text-primary)] font-semibold">
                      {telemetry.shortBracket}
                    </span>{' '}
                    · {telemetry.width}×{telemetry.height} · {telemetry.dpr}x DPI
                  </div>
                  <button
                    type="button"
                    onClick={telemetry.forceResyncAdaptation}
                    className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[var(--sys-action-primary)] hover:underline cursor-pointer"
                    title="Force re-sync screen adaptiveness and layout dimensions"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync</span>
                  </button>
                </div>

                {/* Force Usage Selector when Automatic Screen Adaptiveness needs Override */}
                <div className="space-y-1">
                  <div className="text-[10px] text-[var(--sys-text-secondary)] px-1 flex items-center justify-between">
                    <span>Force Usage Override:</span>
                    {telemetry.isForced && (
                      <button
                        type="button"
                        onClick={() => telemetry.setForcedMode('auto')}
                        className="text-[10px] font-mono text-emerald-400 hover:underline cursor-pointer"
                      >
                        Reset to Auto
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'auto', label: 'Auto' },
                        { id: 'Mobile', label: 'Mobile' },
                        { id: 'Tablet', label: 'Tablet' },
                        { id: 'Monitor', label: 'Monitor' },
                        { id: 'Ultrawide', label: '4K' },
                      ] as const
                    ).map((modeOpt) => {
                      const active = telemetry.forcedMode === modeOpt.id;
                      return (
                        <button
                          key={modeOpt.id}
                          type="button"
                          onClick={() => telemetry.setForcedMode(modeOpt.id)}
                          className={`py-1.5 px-1 rounded-lg text-[10px] font-mono font-bold border transition cursor-pointer text-center ${
                            active
                              ? modeOpt.id === 'auto'
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                : 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-[var(--sys-bg-surface)] border-[var(--sys-border-subtle)] text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)]'
                          }`}
                          title={
                            modeOpt.id === 'auto'
                              ? 'Automatic screen adaptiveness'
                              : `Force ${modeOpt.label} screen adaptiveness profile`
                          }
                        >
                          {modeOpt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsInspectorOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[var(--sys-bg-surface)] hover:bg-[var(--sys-bg-canvas)] border border-[var(--sys-border-subtle)] text-[11px] font-semibold text-[var(--sys-action-primary)] transition cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Open Full Adaptation &amp; Token Inspector</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Floating Bottom-Left Overlay Icon Trigger + Screen Adaptiveness Status + Quick Shift */}
        <div className="inline-flex items-center rounded-2xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-elevated)]/95 p-1 shadow-2xl backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className={`min-h-[40px] min-w-[40px] flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              isOpen
                ? 'bg-[var(--sys-action-primary)] text-[#06101e]'
                : 'bg-[var(--sys-bg-surface)] hover:bg-[var(--sys-bg-canvas)] text-[var(--sys-text-primary)]'
            }`}
            title={`Theme Switcher (${currentCfg.label}) & Screen Adaptiveness (${
              telemetry?.isForced ? `Forced: ${telemetry.forcedMode}` : `Auto: ${telemetry?.shortBracket || 'Monitor'}`
            })`}
          >
            <Palette
              className={`w-4 h-4 shrink-0 ${
                isOpen ? 'text-[#06101e]' : 'text-[var(--sys-action-primary)]'
              }`}
            />
            <span
              className="w-2 h-2 rounded-full shrink-0 border border-black/20"
              style={{
                backgroundColor: isOpen ? '#06101e' : currentCfg.badgeColor,
              }}
            />
            <span className="font-mono text-[11px] tracking-tight">
              {currentCfg.shortCode}
            </span>
            {telemetry && (
              <span
                className={`inline-flex items-center gap-1 pl-1.5 ml-0.5 border-l text-[10px] font-mono ${
                  isOpen
                    ? 'border-[#06101e]/30 text-[#06101e]'
                    : telemetry.isForced
                    ? 'border-[var(--sys-border-subtle)] text-amber-300'
                    : 'border-[var(--sys-border-subtle)] text-[var(--sys-text-secondary)]'
                }`}
              >
                {telemetry.isForced ? `⚡${telemetry.shortBracket}` : telemetry.shortBracket}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleShiftNextTheme}
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] font-mono font-semibold text-[var(--sys-text-secondary)] hover:text-[var(--sys-action-primary)] hover:bg-[var(--sys-bg-surface)] transition cursor-pointer"
            title="Quick Shift to Next Theme (Technoscope ➔ Bharat ➔ Hybrid)"
          >
            ↻
          </button>
        </div>
      </div>

      {telemetry && (
        <AdaptationTokenInspectorModal
          isOpen={isInspectorOpen}
          onClose={() => setIsInspectorOpen(false)}
          telemetry={telemetry}
          activeTheme={activeTheme}
          onSelectTheme={onSelectTheme}
        />
      )}
    </>
  );
};

/**
 * Legacy export kept for backwards compatibility if referenced, now delegates to AdaptationTokenInspectorModal
 */
export const LiveDeviceDetectionBeacon: React.FC<{
  telemetry: ScreenAdaptationTelemetry;
  activeTheme: EcosystemThemeId;
  onSelectTheme: (theme: EcosystemThemeId) => void;
}> = () => {
  return null;
};

/**
 * Sticky Bottom Glass Bar for Mobile Smartphones (<640px or when Forced Mobile is active)
 * Allows instant 44px touch-target switching between Technoscope, Bharat, and Hybrid themes
 */
export const MobileStickyThemeGlassBar: React.FC<{
  activeTheme: EcosystemThemeId;
  onSelectTheme: (theme: EcosystemThemeId) => void;
  onOpenMobileDrawer: () => void;
  forceVisible?: boolean;
}> = ({ activeTheme, onSelectTheme, onOpenMobileDrawer, forceVisible }) => {
  return (
    <div
      className={`${
        forceVisible ? 'flex' : 'sm:hidden flex'
      } fixed bottom-0 inset-x-0 z-40 items-center justify-between gap-1.5 px-3 py-2 border-t border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)]/90 backdrop-blur-xl shadow-2xl`}
    >
      <div className="flex items-center gap-1 flex-1">
        {(Object.keys(ECOSYSTEM_THEMES) as EcosystemThemeId[]).map((tKey) => {
          const cfg = ECOSYSTEM_THEMES[tKey];
          const isSelected = activeTheme === tKey;
          return (
            <button
              key={tKey}
              type="button"
              onClick={() => onSelectTheme(tKey)}
              className={`min-h-[44px] flex-1 flex items-center justify-center gap-1.5 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                isSelected
                  ? 'bg-[var(--sys-action-primary)] text-[#06101e] shadow-sm'
                  : 'bg-[var(--sys-bg-surface)] text-[var(--sys-text-secondary)] border border-[var(--sys-border-subtle)]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: isSelected ? '#06101e' : cfg.badgeColor }}
              />
              <span>{cfg.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenMobileDrawer}
        className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-elevated)] text-[var(--sys-text-primary)] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
        title="Open Mobile Workspace Controls"
      >
        <Sliders className="w-4 h-4 text-[var(--sys-action-primary)]" />
      </button>
    </div>
  );
};

/**
 * Slide-Over Drawer with Backdrop Blur for Mobile / Tablet Quick Controls
 */
export const MobileAdaptationDrawer: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  activeTheme: EcosystemThemeId;
  onSelectTheme: (theme: EcosystemThemeId) => void;
  stakeholderPersona: StakeholderPersona;
  onChangeStakeholderPersona: (p: StakeholderPersona) => void;
  layeringViewMode: LayeringViewMode;
  onChangeLayeringViewMode: (m: LayeringViewMode) => void;
  activeTaxonomyLayer: TaxonomyLayerId;
  onChangeTaxonomyLayer: (l: TaxonomyLayerId) => void;
  onOpenCreateFlow: () => void;
  onOpenFlowDirectory: () => void;
  onOpenLlmConfig: () => void;
  onToggleGovernance: () => void;
  isGovernanceActive: boolean;
  flowCount: number;
  telemetry?: ScreenAdaptationTelemetry;
}> = ({
  isOpen,
  onClose,
  activeTheme,
  onSelectTheme,
  stakeholderPersona,
  onChangeStakeholderPersona,
  layeringViewMode,
  onChangeLayeringViewMode,
  onOpenCreateFlow,
  onOpenFlowDirectory,
  onOpenLlmConfig,
  onToggleGovernance,
  isGovernanceActive,
  flowCount,
  telemetry,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-md animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm h-full bg-[var(--sys-bg-surface)] border-l border-[var(--sys-border-subtle)] text-[var(--sys-text-primary)] p-5 overflow-y-auto flex flex-col justify-between gap-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--sys-border-subtle)] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--sys-text-primary)]">
                Workspace &amp; Theme Controls
              </h3>
              <p className="text-xs text-[var(--sys-text-secondary)]">
                Touch-First 44px Adaptive Drawer
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] text-[var(--sys-text-secondary)] hover:text-[var(--sys-text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Theme Switcher */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--sys-text-secondary)]">
              Ecosystem Theme Preset
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(ECOSYSTEM_THEMES) as EcosystemThemeId[]).map((tKey) => {
                const cfg = ECOSYSTEM_THEMES[tKey];
                const isSelected = activeTheme === tKey;
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => onSelectTheme(tKey)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--sys-action-primary)] text-[#06101e] border-[var(--sys-action-primary)]'
                        : 'bg-[var(--sys-bg-canvas)] text-[var(--sys-text-primary)] border-[var(--sys-border-subtle)]'
                    }`}
                  >
                    {cfg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Screen Adaptiveness Force Override inside Mobile/Tablet Drawer */}
          {telemetry && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-[var(--sys-text-secondary)]">
                  Screen Adaptiveness (Auto / Force)
                </label>
                <span className="text-[10px] font-mono text-[var(--sys-action-primary)]">
                  {telemetry.isForced ? `Forced: ${telemetry.forcedMode}` : `Auto (${telemetry.shortBracket})`}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'Mobile', label: 'Mobile' },
                    { id: 'Tablet', label: 'Tablet' },
                    { id: 'Monitor', label: 'Monitor' },
                    { id: 'Ultrawide', label: '4K' },
                  ] as const
                ).map((modeOpt) => {
                  const active = telemetry.forcedMode === modeOpt.id;
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => telemetry.setForcedMode(modeOpt.id)}
                      className={`min-h-[38px] rounded-lg text-[10px] font-mono font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-[var(--sys-action-primary)] text-[#06101e] border-[var(--sys-action-primary)]'
                          : 'bg-[var(--sys-bg-canvas)] text-[var(--sys-text-secondary)] border-[var(--sys-border-subtle)]'
                      }`}
                    >
                      {modeOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Flow Actions */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--sys-text-secondary)]">
              Flows &amp; Governance
            </label>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  onOpenCreateFlow();
                  onClose();
                }}
                className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[var(--sys-action-primary)] text-[#06101e] font-bold text-xs px-4 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Structured Flow</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenFlowDirectory();
                  onClose();
                }}
                className="min-h-[44px] flex items-center justify-between rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] px-4 text-xs font-semibold text-[var(--sys-text-primary)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-[var(--sys-action-primary)]" />
                  <span>Flow Directory &amp; Templates</span>
                </span>
                <span className="font-mono text-[var(--sys-action-primary)]">{flowCount}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleGovernance();
                  onClose();
                }}
                className="min-h-[44px] flex items-center justify-between rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] px-4 text-xs font-semibold text-[var(--sys-text-primary)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[var(--sys-action-secondary)]" />
                  <span>DAMA-DMBOK2 Governance Radar</span>
                </span>
                <span className="font-mono text-xs text-[var(--sys-text-secondary)]">
                  {isGovernanceActive ? 'Active' : 'Open'}
                </span>
              </button>
            </div>
          </div>

          {/* Stakeholder Persona */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--sys-text-secondary)]">
              Stakeholder View Persona
            </label>
            <div className="space-y-1.5">
              {(Object.keys(STAKEHOLDER_PERSONA_CONFIGS) as StakeholderPersona[]).map((key) => {
                const cfg = STAKEHOLDER_PERSONA_CONFIGS[key];
                const isSelected = stakeholderPersona === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onChangeStakeholderPersona(key)}
                    className={`min-h-[44px] w-full text-left px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'border-[var(--sys-action-primary)] bg-[var(--sys-bg-elevated)] text-[var(--sys-text-primary)]'
                        : 'border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] text-[var(--sys-text-secondary)]'
                    }`}
                  >
                    <span>{cfg.label}</span>
                    {isSelected && <Check className="w-4 h-4 text-[var(--sys-action-primary)]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Layering View */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[var(--sys-text-secondary)]">
              5-Layer Projection Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'standard', label: 'Standard' },
                  { id: 'colored_zones', label: 'Zones' },
                  { id: 'isometric_stack', label: 'Isometric' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeLayeringViewMode(m.id)}
                  className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    layeringViewMode === m.id
                      ? 'border-[var(--sys-action-primary)] bg-[var(--sys-action-primary)] text-[#06101e] font-bold'
                      : 'border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] text-[var(--sys-text-secondary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Engine Settings Footer Button */}
        <button
          type="button"
          onClick={() => {
            onOpenLlmConfig();
            onClose();
          }}
          className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-xl border border-[var(--sys-border-subtle)] bg-[var(--sys-bg-canvas)] text-xs font-semibold text-[var(--sys-text-primary)] cursor-pointer"
        >
          <Sliders className="w-4 h-4 text-[var(--sys-action-primary)]" />
          <span>Configure Local LLM Engine</span>
        </button>
      </div>
    </div>
  );
};
