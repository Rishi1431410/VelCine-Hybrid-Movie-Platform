import { X, RotateCcw, Type } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface SubtitleStyleSettings {
  fontSize: 'sm' | 'md' | 'lg';
  color: 'white' | 'yellow' | 'cyan';
  bgOpacity: number;
  offsetMs: number;
}

interface LiveSubtitleCustomizerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SubtitleStyleSettings;
  onChangeSettings: (settings: SubtitleStyleSettings) => void;
}

export function LiveSubtitleCustomizer({
  isOpen,
  onClose,
  settings,
  onChangeSettings,
}: LiveSubtitleCustomizerProps) {
  if (!isOpen) return null;

  return (
    <div className="absolute bottom-20 left-8 z-40 w-80 p-4 rounded-2xl bg-[#08090C]/95 backdrop-blur-xl border border-white/10 shadow-2xl text-[#F4F1EA] animate-fade-in select-none">
      <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
        <div className="flex items-center gap-2">
          <Type size={16} className="text-[#E11D48]" />
          <h4 className="font-editorial text-sm font-bold text-[#F4F1EA]">
            Subtitle Customizer
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[#8E95A5] hover:text-[#F4F1EA] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="space-y-3.5 text-xs">
        {/* Font Size */}
        <div>
          <span className="text-[10px] font-mono text-[#8E95A5] uppercase">Font Size</span>
          <div className="flex items-center gap-1.5 mt-1">
            {(['sm', 'md', 'lg'] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => onChangeSettings({ ...settings, fontSize: size })}
                className={cn(
                  'flex-1 py-1 rounded-lg text-xs font-mono capitalize transition-all cursor-pointer',
                  settings.fontSize === size
                    ? 'bg-[#E11D48] text-white font-semibold'
                    : 'bg-white/5 text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                {size === 'sm' ? '14px' : size === 'md' ? '18px' : '24px'}
              </button>
            ))}
          </div>
        </div>

        {/* Text Color */}
        <div>
          <span className="text-[10px] font-mono text-[#8E95A5] uppercase">Color</span>
          <div className="flex items-center gap-2 mt-1">
            {(
              [
                { id: 'white', label: 'White', color: '#F4F1EA' },
                { id: 'yellow', label: 'Yellow', color: '#FDE047' },
                { id: 'cyan', label: 'Cyan', color: '#38BDF8' },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onChangeSettings({ ...settings, color: c.id })}
                className={cn(
                  'flex-1 py-1 px-2 rounded-lg text-xs font-medium border flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                  settings.color === c.id
                    ? 'border-white text-[#F4F1EA] bg-white/15'
                    : 'border-white/5 text-[#8E95A5] hover:text-[#F4F1EA]'
                )}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                <span>{c.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Sync Offset Slider (±500ms) */}
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono text-[#8E95A5] uppercase">Timing Offset</span>
            <span className="font-mono-numbers text-[11px] text-amber-400">
              {settings.offsetMs > 0 ? `+${settings.offsetMs}` : settings.offsetMs}ms
            </span>
          </div>
          <input
            type="range"
            min={-1000}
            max={1000}
            step={50}
            value={settings.offsetMs}
            onChange={(e) => onChangeSettings({ ...settings, offsetMs: Number(e.target.value) })}
            className="w-full mt-1.5 accent-[#E11D48] cursor-pointer"
          />
        </div>

        {/* Reset */}
        <div className="pt-2 border-t border-white/5 flex justify-end">
          <button
            type="button"
            onClick={() => onChangeSettings({ fontSize: 'md', color: 'white', bgOpacity: 0.5, offsetMs: 0 })}
            className="text-[10px] font-mono text-[#8E95A5] hover:text-[#F4F1EA] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw size={10} />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>
    </div>
  );
}
