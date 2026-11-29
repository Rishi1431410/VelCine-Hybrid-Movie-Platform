import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

interface ToastNotificationsProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastNotifications({ toasts, onDismiss }: ToastNotificationsProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-24 sm:bottom-6 left-4 sm:left-6 right-4 sm:right-auto z-50 flex flex-col gap-2.5 sm:max-w-sm pointer-events-none select-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            'relative overflow-hidden pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl glass-hud-floating shadow-2xl border transition-all duration-300 velcine-modal-in',
            toast.type === 'success' && 'border-emerald-500/40 bg-[#0A0F0D]/95 text-emerald-300',
            toast.type === 'error' && 'border-rose-500/40 bg-[#0F0A0B]/95 text-rose-300',
            toast.type === 'info' && 'border-[#F59E0B]/40 bg-[#0F0D0A]/95 text-amber-300'
          )}
        >
          <div className="mt-0.5 shrink-0">
            {toast.type === 'success' && <CheckCircle2 size={16} className="text-emerald-400" />}
            {toast.type === 'error' && <AlertCircle size={16} className="text-rose-400" />}
            {toast.type === 'info' && <Info size={16} className="text-[#F59E0B]" />}
          </div>

          <div className="flex-1 pr-2">
            <h4 className="text-xs font-semibold text-[#F4F1EA]">{toast.title}</h4>
            {toast.description && (
              <p className="text-[11px] text-[#8E95A5] mt-0.5 leading-tight">{toast.description}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="text-[#8E95A5] hover:text-[#F4F1EA] p-0.5 rounded cursor-pointer transition-colors"
          >
            <X size={14} />
          </button>

          <div
            aria-hidden="true"
            className={cn(
              'velcine-toast-progress absolute bottom-0 left-0 right-0 h-0.5',
              toast.type === 'success'
                ? 'bg-emerald-400/75'
                : toast.type === 'error'
                  ? 'bg-rose-400/75'
                  : 'bg-[#F59E0B]/80'
            )}
          />
        </div>
      ))}
    </div>
  );
}
