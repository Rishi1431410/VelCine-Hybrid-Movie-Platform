import React from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  onResetHome?: () => void;
}

/** Global crash boundary preventing blank white/black screens on unexpected render failures. */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error || 'Unexpected theater error');
    return { hasError: true, errorMessage: msg };
  }

  componentDidCatch(error: unknown) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[VelCine ErrorBoundary]', error);
    }
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onResetHome) {
      this.props.onResetHome();
    } else if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        data-testid="velcine-error-boundary"
        className="min-h-screen w-full flex items-center justify-center p-6 bg-[var(--bg-canvas,#08090C)] text-[var(--text-primary,#F4F1EA)]"
      >
        <div className="max-w-md w-full rounded-3xl bg-[var(--bg-surface,#12151C)] border border-white/10 p-6 sm:p-8 text-center space-y-4 shadow-2xl velcine-modal-in">
          <div className="w-12 h-12 rounded-2xl bg-[#E11D48]/15 border border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center mx-auto">
            <AlertTriangle size={22} />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-editorial text-xl font-bold">
              {this.props.fallbackTitle || 'Theater Playback Interrupted'}
            </h2>
            <p className="text-xs text-[var(--text-muted,#8E95A5)] leading-relaxed">
              {this.state.errorMessage || 'An unexpected UI error occurred. Reload to restore your session safely.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition-transform"
            >
              <RotateCcw size={13} />
              <span>Reload View</span>
            </button>
            <button
              type="button"
              onClick={this.handleHome}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer active:scale-[0.97] transition-transform"
            >
              <Home size={13} />
              <span>Go Home</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
