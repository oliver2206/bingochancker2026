import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getFriendlyFirestoreError } from '../firebase';

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application error caught by ErrorBoundary:', error, info.componentStack);
  }

  override render() {
    if (this.state.error) {
      const friendly = getFriendlyFirestoreError(this.state.error);
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F7F7F5] p-6">
          <div className="w-full max-w-[480px] rounded-xl border border-[#DC2626]/30 bg-white p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
              <div>
                <h1 className="font-display text-lg font-bold text-[#141923]">
                  Something went wrong
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5C6470]">{friendly}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ error: null });
                window.location.reload();
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#141923] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242B38] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
