import { useState } from 'react';
import { X, Clock, Search, Replace, Check } from 'lucide-react';

interface SubtitleEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyOffset: (offsetMs: number) => void;
  activeEngineId?: string;
  onSwitchToMovieBox?: () => void;
}

export function SubtitleEditorModal({
  isOpen,
  onClose,
  onApplyOffset,
  activeEngineId,
  onSwitchToMovieBox,
}: SubtitleEditorModalProps) {
  const [offsetMs, setOffsetMs] = useState<number>(0);
  const [searchWord, setSearchWord] = useState<string>('');
  const [replaceWord, setReplaceWord] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [sampleCues, setSampleCues] = useState<Array<{ id: string; time: string; text: string }>>([
    { id: '1', time: '00:01:20.000 --> 00:01:23.500', text: 'Look up in the sky!' },
    { id: '2', time: '00:01:24.000 --> 00:01:26.000', text: 'Welcome to VelCine Cinema theater.' },
    { id: '3', time: '00:01:27.500 --> 00:01:31.000', text: 'Enjoy the high-fidelity 4K stream.' },
  ]);

  if (!isOpen) return null;

  const handleQuickShift = (delta: number) => {
    const next = offsetMs + delta;
    setOffsetMs(next);
    onApplyOffset(next);
    setStatusMessage(`Offset adjusted to ${next > 0 ? `+${next}` : next} ms`);
  };

  const handleReplace = () => {
    if (!searchWord) return;
    let modified = 0;
    const updated = sampleCues.map((c) => {
      if (c.text.toLowerCase().includes(searchWord.toLowerCase())) {
        modified++;
        return {
          ...c,
          text: c.text.replace(new RegExp(searchWord, 'gi'), replaceWord),
        };
      }
      return c;
    });
    setSampleCues(updated);
    setStatusMessage(`Replaced ${modified} occurrence(s) of "${searchWord}" with "${replaceWord}"`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl glass-panel rounded-2xl p-6 flex flex-col gap-5 border border-white/10 shadow-2xl select-none">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B]">
              <Clock size={18} />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-bold text-[#F4F1EA]">Live Subtitle Editor</h3>
              <p className="text-xs text-[#8E95A5]">Millisecond sync tuning & text correction</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#8E95A5] hover:text-white transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {activeEngineId === 'cinema-embed' && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex flex-col gap-2">
            <p className="leading-relaxed">
              You&apos;re using <strong>Server 1</strong> — select your subtitle language AND pick a track
              under <strong>&apos;Versions&apos;</strong> inside the player&apos;s Audio &amp; Subtitles menu, OR switch to{' '}
              <strong>Server 2 (Multi-Audio)</strong> to use VelCine&apos;s custom Subtitle Editor &amp; Offset.
            </p>
            {onSwitchToMovieBox && (
              <button
                type="button"
                onClick={() => {
                  onSwitchToMovieBox();
                  onClose();
                }}
                className="self-start px-3 py-1.5 rounded-lg bg-[#E11D48] hover:bg-[#be123c] text-white font-semibold text-xs cursor-pointer transition-colors"
              >
                Switch to Server 2 (Direct)
              </button>
            )}
          </div>
        )}

        {/* Section 1: Timestamp Sync Shifter */}
        <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-white/5 border border-white/5">
          <label className="text-xs font-semibold text-[#F4F1EA] flex items-center justify-between">
            <span>Global Timing Offset</span>
            <span className="font-mono-numbers text-[#F59E0B] font-bold">
              {offsetMs > 0 ? `+${offsetMs}` : offsetMs} ms
            </span>
          </label>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleQuickShift(-250)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono-numbers text-[#F4F1EA] transition-colors cursor-pointer"
            >
              -250ms
            </button>
            <button
              type="button"
              onClick={() => handleQuickShift(-50)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono-numbers text-[#F4F1EA] transition-colors cursor-pointer"
            >
              -50ms
            </button>
            <button
              type="button"
              onClick={() => {
                setOffsetMs(0);
                onApplyOffset(0);
                setStatusMessage('Reset timing to 0ms');
              }}
              className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-[#8E95A5] transition-colors cursor-pointer text-center"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => handleQuickShift(50)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono-numbers text-[#F4F1EA] transition-colors cursor-pointer"
            >
              +50ms
            </button>
            <button
              type="button"
              onClick={() => handleQuickShift(250)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono-numbers text-[#F4F1EA] transition-colors cursor-pointer"
            >
              +250ms
            </button>
          </div>
        </div>

        {/* Section 2: Text Search & Replace */}
        <div className="flex flex-col gap-2 p-3.5 rounded-xl bg-white/5 border border-white/5">
          <label className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
            <Search size={13} /> Find & Replace in Cues
          </label>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <input
              type="text"
              placeholder="Search word (e.g., Cinema)..."
              value={searchWord}
              onChange={(e) => setSearchWord(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
            />
            <input
              type="text"
              placeholder="Replace with (e.g., 4K)..."
              value={replaceWord}
              onChange={(e) => setReplaceWord(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-black/40 border border-white/10 text-xs text-[#F4F1EA] focus:outline-none focus:border-[#E11D48]"
            />
          </div>
          <button
            type="button"
            onClick={handleReplace}
            className="mt-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-[#E11D48] hover:bg-[#be123c] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Replace size={13} /> Replace All
          </button>
        </div>

        {/* Cue Preview Window */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold text-[#8E95A5] uppercase tracking-wider">
            Active Cue Stream ({sampleCues.length} cues)
          </span>
          <div className="max-h-36 overflow-y-auto flex flex-col gap-1.5 p-2 rounded-lg bg-black/50 border border-white/10 font-mono-numbers text-xs">
            {sampleCues.map((c) => (
              <div key={c.id} className="p-1.5 rounded bg-white/5 border border-white/5">
                <div className="text-[10px] text-[#8E95A5]">{c.time}</div>
                <div className="text-[#F4F1EA] font-sans text-xs">{c.text}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Status Message */}
        {statusMessage && (
          <div className="text-xs text-[#10B981] flex items-center gap-1 font-mono-numbers">
            <Check size={14} /> {statusMessage}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F4F1EA] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
