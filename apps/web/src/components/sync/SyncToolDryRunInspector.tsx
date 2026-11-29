import { useState } from 'react';
import { X, Play, Code, Clock, CheckCircle2, AlertCircle, Copy, Check } from 'lucide-react';
import { SyncDryRunTrace } from '@velcine/db';
import { cn } from '../../lib/utils';

interface SyncToolDryRunInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  traces: SyncDryRunTrace[];
  onSimulateTool?: (toolName: string, args: Record<string, unknown>) => void;
}

export function SyncToolDryRunInspector({
  isOpen,
  onClose,
  traces,
  onSimulateTool,
}: SyncToolDryRunInspectorProps) {
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeTrace = traces.find(t => t.id === selectedTraceId) || traces[0] || null;

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-4xl h-[85vh] max-h-[800px] flex flex-col bg-[#0D0F14] border border-white/10 rounded-2xl shadow-2xl overflow-hidden text-[#F4F1EA]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#12151C]/80">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#F59E0B]/20 border border-[#F59E0B]/30 text-[#F59E0B]">
              <Code size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">
                  Sync Tool Dry-Run Inspector
                </h3>
                <span className="text-[10px] font-mono-numbers px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  DEVELOPER / POWER USER
                </span>
              </div>
              <p className="text-xs text-[#8E95A5]">
                Inspect real-time tool execution traces, JSON payloads, and LLM reasoning telemetry
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Trace History Rail */}
          <div className="w-72 border-r border-white/10 bg-[#08090C]/50 flex flex-col">
            <div className="p-3 border-b border-white/5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8E95A5]">
                Execution Traces ({traces.length})
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {traces.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#8E95A5]">
                  No tool execution traces recorded yet. Ask Sync AI a question to trigger a tool call.
                </div>
              ) : (
                traces.map((trace) => {
                  const isSelected = activeTrace?.id === trace.id;
                  return (
                    <button
                      key={trace.id}
                      type="button"
                      onClick={() => setSelectedTraceId(trace.id)}
                      className={cn(
                        'w-full text-left p-2.5 rounded-xl text-xs transition-all cursor-pointer border',
                        isSelected
                          ? 'bg-[#1A1D26] border-[#F59E0B]/40 text-[#F4F1EA] shadow-md'
                          : 'bg-white/[0.02] border-white/5 text-[#8E95A5] hover:bg-white/5 hover:text-[#F4F1EA]'
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-[11px] font-semibold text-[#F59E0B]">
                          {trace.toolName}
                        </span>
                        <span className="flex items-center gap-1 font-mono-numbers text-[10px] text-[#8E95A5]">
                          <Clock size={10} />
                          {trace.latencyMs}ms
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8E95A5] truncate mb-1">
                        &quot;{trace.inputPrompt}&quot;
                      </p>
                      <div className="flex items-center gap-1 text-[10px]">
                        <span className="px-1.5 py-0.2 rounded bg-white/5 text-[#8E95A5] uppercase font-mono">
                          {trace.provider}
                        </span>
                        <span className="text-emerald-400 flex items-center gap-0.5">
                          <CheckCircle2 size={10} /> 200 OK
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Trace Inspector Details */}
          <div className="flex-1 flex flex-col overflow-y-auto p-6 bg-[#0B0D13]">
            {activeTrace ? (
              <div className="space-y-6">
                {/* Meta Summary Banner */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-white/[0.02] border border-white/5">
                  <div>
                    <span className="text-[10px] text-[#8E95A5] uppercase font-mono">Tool Invoked</span>
                    <p className="font-mono text-xs font-bold text-[#F59E0B]">{activeTrace.toolName}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#8E95A5] uppercase font-mono">Provider & Model</span>
                    <p className="font-mono text-xs font-semibold text-[#F4F1EA]">{activeTrace.provider} / {activeTrace.model}</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#8E95A5] uppercase font-mono">Execution Latency</span>
                    <p className="font-mono-numbers text-xs font-semibold text-emerald-400">{activeTrace.latencyMs} ms</p>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#8E95A5] uppercase font-mono">Timestamp</span>
                    <p className="font-mono-numbers text-xs text-[#8E95A5]">{new Date(activeTrace.timestamp).toLocaleTimeString()}</p>
                  </div>
                </div>

                {/* Input Arguments JSON */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#8E95A5]">
                      Tool Input Arguments
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(JSON.stringify(activeTrace.toolArguments, null, 2), 'args')}
                      className="flex items-center gap-1 text-[11px] text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      {copiedKey === 'args' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      <span>{copiedKey === 'args' ? 'Copied' : 'Copy JSON'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 font-mono text-xs text-amber-200/90 overflow-x-auto leading-relaxed">
                    {JSON.stringify(activeTrace.toolArguments, null, 2)}
                  </pre>
                </div>

                {/* Tool Execution Result JSON */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#8E95A5]">
                      Tool Execution Result
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(JSON.stringify(activeTrace.toolResult, null, 2), 'res')}
                      className="flex items-center gap-1 text-[11px] text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      {copiedKey === 'res' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      <span>{copiedKey === 'res' ? 'Copied' : 'Copy JSON'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 font-mono text-xs text-emerald-300/90 overflow-x-auto leading-relaxed max-h-48">
                    {JSON.stringify(activeTrace.toolResult, null, 2)}
                  </pre>
                </div>

                {/* Raw LLM Payload */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#8E95A5]">
                      Raw Provider Response Payload
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(JSON.stringify(activeTrace.rawResponse, null, 2), 'raw')}
                      className="flex items-center gap-1 text-[11px] text-[#8E95A5] hover:text-[#F4F1EA] cursor-pointer"
                    >
                      {copiedKey === 'raw' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                      <span>{copiedKey === 'raw' ? 'Copied' : 'Copy JSON'}</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#08090C] border border-white/10 font-mono text-[11px] text-[#8E95A5] overflow-x-auto leading-relaxed max-h-44">
                    {JSON.stringify(activeTrace.rawResponse, null, 2)}
                  </pre>
                </div>

                {/* Action Bar */}
                {onSimulateTool && (
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onSimulateTool(activeTrace.toolName, activeTrace.toolArguments)}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F59E0B] text-[#08090C] font-semibold text-xs hover:bg-amber-400 transition-all cursor-pointer shadow-lg shadow-amber-500/20 active:scale-95"
                    >
                      <Play size={14} />
                      <span>Re-Run Tool With Arguments</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-[#8E95A5]">
                <AlertCircle size={32} className="mb-2 text-[#8E95A5]/60" />
                <p className="text-sm">Select an execution trace on the left to inspect its payloads.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
