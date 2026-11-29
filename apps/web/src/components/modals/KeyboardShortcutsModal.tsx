import { X, Command } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: 'Playback Controls',
    items: [
      { key: 'Space / K', desc: 'Toggle play or pause' },
      { key: 'J', desc: 'Rewind 10 seconds' },
      { key: 'L', desc: 'Fast forward 10 seconds' },
      { key: '← / →', desc: 'Seek 5 seconds backward / forward' },
      { key: '↑ / ↓', desc: 'Increase / decrease volume by 10%' },
      { key: 'M', desc: 'Toggle audio mute' },
    ],
  },
  {
    title: 'Display & Subtitles',
    items: [
      { key: 'F', desc: 'Toggle cinema fullscreen (100dvh)' },
      { key: 'C', desc: 'Toggle subtitle captions' },
      { key: 'E', desc: 'Open Live Subtitle Editor' },
      { key: 'P', desc: 'Picture-in-Picture (PiP)' },
    ],
  },
  {
    title: 'AI & Discovery',
    items: [
      { key: 'Ctrl + Shift + R', desc: 'ML Surprise Me! (top unseen recommendation)' },
      { key: 'V', desc: 'Summon Sync Voice Orb / Concierge' },
      { key: '?', desc: 'Show / hide this shortcuts cheat sheet' },
    ],
  },
];

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="keyboard-shortcuts-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in select-none text-[var(--text-primary)]"
    >
      <div className="velcine-modal-in relative w-full max-w-xl max-h-[85vh] flex flex-col bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 text-[var(--text-primary)]">
              <Command size={18} />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                Cinema Keyboard Shortcuts
              </h3>
              <p className="text-xs text-[var(--text-muted)]">Theatrical hotkeys for power users</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="shortcuts-close-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Shortcuts List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {SHORTCUT_GROUPS.map((group, idx) => (
            <div key={idx} className="space-y-2.5">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </h4>
              <div className="grid grid-cols-1 gap-1.5">
                {group.items.map((item, itemIdx) => (
                  <div
                    key={itemIdx}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                  >
                    <span className="text-[var(--text-muted)]">{item.desc}</span>
                    <kbd className="px-2 py-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--accent-amber)] font-semibold shadow-sm">
                      {item.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
