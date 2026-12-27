import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  RotateCcw,
  Settings2,
  SkipForward,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { ErrorDiagnosis, ExecutionNode, TabKey } from '../../types';
import { useSwal } from './SweetAlert';

interface Props {
  reelId: number;
  title?: string;
  nodes: ExecutionNode[];
  failedNode?: string;
  errorMessage?: string;
  diagnosis?: ErrorDiagnosis | null;
  totalDurationMs?: number;
  theme: 'dark' | 'light';
  langUI: 'en' | 'bn';
  compact?: boolean;
  onRetry?: () => void;
  retrying?: boolean;
  onFixNavigate?: (tab: TabKey) => void;
}

// 2-row n8n S-curve node coordinates inside viewBox="0 0 880 250"
const NODE_POS: Array<{ x: number; y: number }> = [
  { x: 24, y: 24 },   // 01
  { x: 244, y: 24 },  // 02
  { x: 464, y: 24 },  // 03
  { x: 684, y: 24 },  // 04
  { x: 684, y: 146 }, // 05 (flows down from 04!)
  { x: 464, y: 146 }, // 06
  { x: 244, y: 146 }, // 07
  { x: 24, y: 146 },  // 08
];

const NODE_W = 172;
const NODE_H = 74;

function formatMs(ms: number): string {
  if (!ms || ms <= 0) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export const WorkflowNodeCanvas: React.FC<Props> = ({
  reelId,
  title,
  nodes,
  failedNode,
  errorMessage,
  diagnosis,
  totalDurationMs = 0,
  theme,
  langUI,
  compact = false,
  onRetry,
  retrying = false,
  onFixNavigate,
}) => {
  const swal = useSwal();
  const isLight = theme === 'light';

  // Auto-focus failed node first, then currently running node, else first node
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    const failed = nodes.find((n) => n.status === 'failed');
    if (failed) return failed.key;
    const running = nodes.find((n) => n.status === 'running');
    if (running) return running.key;
    return nodes[0]?.key || 'strategy_hook';
  });

  useEffect(() => {
    const failed = nodes.find((n) => n.status === 'failed');
    if (failed) {
      setSelectedKey(failed.key);
      return;
    }
    const running = nodes.find((n) => n.status === 'running');
    if (running) {
      setSelectedKey(running.key);
    }
  }, [reelId, failedNode, nodes.map((n) => `${n.key}:${n.status}`).join('|')]);

  const selectedNode = nodes.find((n) => n.key === selectedKey) || nodes[0];
  const hasError = Boolean(failedNode || nodes.some((n) => n.status === 'failed') || errorMessage);

  const statusColors = (status: ExecutionNode['status']) => {
    switch (status) {
      case 'completed':
        return {
          stroke: isLight ? '#059669' : '#10B981',
          bg: isLight ? '#ECFDF5' : '#0E1F1B',
          badgeBg: isLight ? '#D1FAE5' : '#064E3B',
          badgeText: isLight ? '#047857' : '#34D399',
          line: isLight ? '#059669' : '#10B981',
        };
      case 'running':
        return {
          stroke: isLight ? '#65A30D' : '#C8FF00',
          bg: isLight ? '#F7FEE7' : '#1A240E',
          badgeBg: isLight ? '#ECFCCB' : '#365314',
          badgeText: isLight ? '#4D7C0F' : '#C8FF00',
          line: isLight ? '#65A30D' : '#C8FF00',
        };
      case 'failed':
        return {
          stroke: isLight ? '#E11D48' : '#FB7185',
          bg: isLight ? '#FFF1F2' : '#2A1118',
          badgeBg: isLight ? '#FFE4E6' : '#881337',
          badgeText: isLight ? '#BE123C' : '#FDA4AF',
          line: isLight ? '#E11D48' : '#FB7185',
        };
      case 'skipped':
        return {
          stroke: isLight ? '#94A3B8' : '#475569',
          bg: isLight ? '#F8FAFC' : '#111622',
          badgeBg: isLight ? '#E2E8F0' : '#1E293B',
          badgeText: isLight ? '#475569' : '#94A3B8',
          line: isLight ? '#CBD5E1' : '#334155',
        };
      default:
        return {
          stroke: isLight ? '#CBD5E1' : '#263044',
          bg: isLight ? '#FFFFFF' : '#0E1320',
          badgeBg: isLight ? '#F1F5F9' : '#1E293B',
          badgeText: isLight ? '#64748B' : '#64748B',
          line: isLight ? '#CBD5E1' : '#263044',
        };
    }
  };

  // Build smooth n8n curved SVG connectors between sequential nodes i -> i+1
  const connectors = nodes.slice(0, -1).map((fromNode, idx) => {
    const toNode = nodes[idx + 1];
    const p1 = NODE_POS[idx];
    const p2 = NODE_POS[idx + 1];
    if (!p1 || !p2) return null;

    let d = '';
    if (idx < 3) {
      // Row 1: Left to Right
      const x1 = p1.x + NODE_W;
      const y1 = p1.y + NODE_H / 2;
      const x2 = p2.x;
      const y2 = p2.y + NODE_H / 2;
      d = `M ${x1} ${y1} C ${x1 + 24} ${y1}, ${x2 - 24} ${y2}, ${x2} ${y2}`;
    } else if (idx === 3) {
      // Turn: Node 04 bottom -> Node 05 top
      const x1 = p1.x + NODE_W / 2;
      const y1 = p1.y + NODE_H;
      const x2 = p2.x + NODE_W / 2;
      const y2 = p2.y;
      d = `M ${x1} ${y1} C ${x1} ${y1 + 24}, ${x2} ${y2 - 24}, ${x2} ${y2}`;
    } else {
      // Row 2: Right to Left (05 -> 06 -> 07 -> 08)
      const x1 = p1.x;
      const y1 = p1.y + NODE_H / 2;
      const x2 = p2.x + NODE_W;
      const y2 = p2.y + NODE_H / 2;
      d = `M ${x1} ${y1} C ${x1 - 24} ${y1}, ${x2 + 24} ${y2}, ${x2} ${y2}`;
    }

    const activeFlow = toNode.status === 'running' || (fromNode.status === 'completed' && toNode.status === 'completed');
    const isErrEdge = toNode.status === 'failed' || fromNode.status === 'failed';
    const strokeColor = isErrEdge
      ? isLight
        ? '#E11D48'
        : '#FB7185'
      : toNode.status === 'running'
      ? isLight
        ? '#65A30D'
        : '#C8FF00'
      : fromNode.status === 'completed'
      ? isLight
        ? '#059669'
        : '#10B981'
      : isLight
      ? '#CBD5E1'
      : '#2A344B';

    return {
      id: `edge-${reelId}-${idx}`,
      d,
      strokeColor,
      activeFlow,
      isErrEdge,
      isRunningEdge: toNode.status === 'running',
    };
  });

  const handleCopyDebug = () => {
    const report = {
      reel_id: reelId,
      title,
      failed_node: failedNode || null,
      error_message: errorMessage || null,
      diagnosis: diagnosis || null,
      nodes: nodes.map((n) => ({
        step: `${n.num} ${n.label}`,
        status: n.status,
        duration_ms: n.duration_ms,
        engine: n.engine,
        message: n.message,
      })),
    };
    navigator.clipboard?.writeText(JSON.stringify(report, null, 2));
    swal.toast(langUI === 'bn' ? 'ডিবাগ রিপোর্ট কপি হয়েছে ✓' : 'Debug report copied ✓', 'info');
  };

  return (
    <div className="space-y-3">
      {/* Error Alert Banner with Plain-Language Diagnosis + 1-Click Fix & Retry */}
      {hasError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-rose-400">
                    {diagnosis
                      ? langUI === 'bn'
                        ? diagnosis.title_bn
                        : diagnosis.title_en
                      : langUI === 'bn'
                      ? 'পাইপলাইন চলাকালে এরর হয়েছে'
                      : 'Workflow Stopped With Error'}
                  </span>
                  {failedNode && (
                    <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                      Node: {failedNode}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-200">
                  <Wrench className="mr-1 inline h-3 w-3 text-[#C8FF00]" />
                  {diagnosis
                    ? langUI === 'bn'
                      ? diagnosis.fix_bn
                      : diagnosis.fix_en
                    : errorMessage}
                </p>
                {errorMessage && (
                  <p className="mt-1.5 rounded-lg border border-rose-500/25 bg-[#0A0D14]/80 px-2.5 py-1.5 font-mono text-[10px] text-rose-300 break-all">
                    {errorMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {diagnosis?.fix_tab && onFixNavigate && (
                <button
                  type="button"
                  onClick={() => onFixNavigate(diagnosis.fix_tab)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:border-[#C8FF00]/60 cursor-pointer"
                >
                  <Settings2 className="h-3.5 w-3.5 text-[#C8FF00]" />
                  {langUI === 'bn' ? 'সমাধান করুন' : 'Fix in Settings'}
                </button>
              )}
              {onRetry && (
                <button
                  type="button"
                  disabled={retrying}
                  onClick={onRetry}
                  className="glow-lime inline-flex items-center gap-1.5 rounded-xl bg-[#C8FF00] px-3.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-[#d8ff40] disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
                  {langUI === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry Run'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* n8n-Style Interactive Dotted Workflow Canvas */}
      <div
        className="overflow-hidden rounded-2xl border border-slate-800 bg-[#0A0D14] p-3.5"
        style={{
          backgroundImage: isLight
            ? 'radial-gradient(#CBD5E1 1px, transparent 1px)'
            : 'radial-gradient(#1E293B 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 text-[11px] font-extrabold text-white">
            <span className="h-2 w-2 rounded-full bg-[#C8FF00]" />
            <span>{langUI === 'bn' ? 'লাইভ নোড-টু-নোড ওয়ার্কফ্লো (ক্লিক করে লগ দেখুন)' : 'Live Node-to-Node Workflow (Click Any Node to Inspect)'}</span>
          </div>
          <div className="flex items-center gap-2 text-[10px]">
            {totalDurationMs > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-[#10141F] px-2.5 py-0.5 font-mono font-bold text-slate-300">
                <Clock className="h-2.5 w-2.5 text-[#C8FF00]" /> {formatMs(totalDurationMs)}
              </span>
            )}
            <button
              type="button"
              onClick={handleCopyDebug}
              className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-[#10141F] px-2.5 py-0.5 font-bold text-slate-300 hover:border-[#C8FF00]/50 hover:text-[#C8FF00] cursor-pointer"
            >
              <Copy className="h-2.5 w-2.5" /> {langUI === 'bn' ? 'ডিবাগ কপি' : 'Copy Log'}
            </button>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 880 244" className="min-w-[680px] w-full h-auto select-none">
            <defs>
              <filter id={`n8nShadow-${reelId}`} x="-10%" y="-10%" width="120%" height="130%">
                <feDropShadow
                  dx="0"
                  dy="3"
                  stdDeviation="3"
                  floodColor={isLight ? '#0F172A' : '#000000'}
                  floodOpacity={isLight ? '0.09' : '0.45'}
                />
              </filter>
            </defs>

            {/* Curved Connectors Between Nodes */}
            {connectors.map(
              (edge) =>
                edge && (
                  <g key={edge.id}>
                    <path
                      id={edge.id}
                      d={edge.d}
                      fill="none"
                      stroke={edge.strokeColor}
                      strokeWidth={edge.isRunningEdge || edge.isErrEdge ? '2.8' : '2.2'}
                      strokeDasharray={edge.activeFlow || edge.isErrEdge ? '6 5' : 'none'}
                      className={edge.activeFlow ? 'animate-dash-flow' : ''}
                      opacity={edge.activeFlow || edge.isErrEdge ? '0.95' : '0.65'}
                    />
                    {edge.isRunningEdge && (
                      <circle r="4.5" fill={isLight ? '#65A30D' : '#C8FF00'}>
                        <animateMotion dur="1.4s" repeatCount="indefinite">
                          <mpath href={`#${edge.id}`} />
                        </animateMotion>
                      </circle>
                    )}
                    {!edge.isRunningEdge && edge.activeFlow && !edge.isErrEdge && (
                      <circle r="3" fill={edge.strokeColor} opacity="0.85">
                        <animateMotion dur="2.6s" repeatCount="indefinite">
                          <mpath href={`#${edge.id}`} />
                        </animateMotion>
                      </circle>
                    )}
                  </g>
                )
            )}

            {/* 8 Interactive n8n Nodes */}
            {nodes.map((nd, idx) => {
              const pos = NODE_POS[idx];
              if (!pos) return null;
              const col = statusColors(nd.status);
              const isSelected = nd.key === selectedKey;
              const durLabel = formatMs(nd.duration_ms);
              const statusBadge =
                nd.status === 'completed'
                  ? '✓ OK'
                  : nd.status === 'running'
                  ? '● RUN'
                  : nd.status === 'failed'
                  ? '✕ ERR'
                  : nd.status === 'skipped'
                  ? 'SKIP'
                  : 'WAIT';

              return (
                <g
                  key={nd.key}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => setSelectedKey(nd.key)}
                  filter={`url(#n8nShadow-${reelId})`}
                  className="cursor-pointer"
                >
                  {/* Selection Highlight Ring */}
                  {isSelected && (
                    <rect
                      x="-4"
                      y="-4"
                      width={NODE_W + 8}
                      height={NODE_H + 8}
                      rx="18"
                      fill="none"
                      stroke={col.stroke}
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* Node Card */}
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx="14"
                    fill={col.bg}
                    stroke={col.stroke}
                    strokeWidth={isSelected || nd.status === 'failed' || nd.status === 'running' ? '2.2' : '1.5'}
                  />

                  {/* Left & Right Connection Ports (n8n style) */}
                  <circle cx="0" cy={NODE_H / 2} r="4" fill={isLight ? '#FFFFFF' : '#0A0D14'} stroke={col.stroke} strokeWidth="1.8" />
                  <circle cx={NODE_W} cy={NODE_H / 2} r="4" fill={isLight ? '#FFFFFF' : '#0A0D14'} stroke={col.stroke} strokeWidth="1.8" />

                  {/* Node Number & Status Pill */}
                  <text
                    x="14"
                    y="22"
                    fill={isLight ? '#64748B' : '#94A3B8'}
                    fontSize="10"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {nd.num}
                  </text>

                  <rect x={NODE_W - 56} y="9" width="44" height="17" rx="8" fill={col.badgeBg} />
                  <text
                    x={NODE_W - 34}
                    y="20.5"
                    textAnchor="middle"
                    fill={col.badgeText}
                    fontSize="8.5"
                    fontWeight="900"
                    fontFamily="monospace"
                  >
                    {statusBadge}
                  </text>

                  {/* Node Title */}
                  <text
                    x="14"
                    y="45"
                    fill={isLight ? '#0F172A' : '#FFFFFF'}
                    fontSize="12.5"
                    fontWeight="800"
                  >
                    {langUI === 'bn' ? nd.bn : nd.label}
                  </text>

                  {/* Bottom Timing / Engine Subtitle */}
                  <text
                    x="14"
                    y="62"
                    fill={col.badgeText}
                    fontSize="9.5"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    {nd.engine ? nd.engine.slice(0, 15) : nd.agent.slice(0, 16)}
                  </text>
                  {durLabel && (
                    <text
                      x={NODE_W - 12}
                      y="62"
                      textAnchor="end"
                      fill={isLight ? '#475569' : '#94A3B8'}
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {durLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Selected Node Live Inspector Panel */}
      {selectedNode && !compact && (
        <div className="rounded-2xl border border-slate-800 bg-[#10141F] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {selectedNode.status === 'completed' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : selectedNode.status === 'failed' ? (
                <XCircle className="h-4 w-4 text-rose-400" />
              ) : selectedNode.status === 'running' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#C8FF00]" />
              ) : selectedNode.status === 'skipped' ? (
                <SkipForward className="h-4 w-4 text-slate-400" />
              ) : (
                <Clock className="h-4 w-4 text-slate-500" />
              )}
              <span className="font-mono text-xs font-extrabold text-[#C8FF00]">NODE {selectedNode.num}</span>
              <span className="text-xs font-extrabold text-white">
                {langUI === 'bn' ? selectedNode.bn : selectedNode.label}
              </span>
              {selectedNode.engine && (
                <span className="rounded-md border border-slate-800 bg-[#0A0D14] px-2 py-0.5 font-mono text-[10px] font-bold text-sky-400">
                  {selectedNode.engine}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
              {selectedNode.duration_ms > 0 && <span>⏱ {formatMs(selectedNode.duration_ms)}</span>}
              {selectedNode.timestamp && <span>{new Date(selectedNode.timestamp).toLocaleTimeString()}</span>}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-slate-800 bg-[#0A0D14] px-3.5 py-2.5 text-xs text-slate-200">
            <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C8FF00]" />
            <span className="break-words">{selectedNode.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};
