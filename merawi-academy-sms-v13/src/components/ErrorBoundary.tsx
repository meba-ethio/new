import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { reportError } from '@/lib/errors';

export default class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, `${this.props.label ?? 'App'} render: ${info.componentStack?.split('\n')[1]?.trim() ?? ''}`);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-[50vh] flex items-center justify-center p-6">
        <div className="max-w-sm text-center bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
          <h2 className="font-semibold text-slate-900 mb-1">Something went wrong</h2>
          <p className="text-sm text-slate-500 mb-4">This page hit an unexpected problem. It has been reported to the administrator.</p>
          <div className="flex gap-2 justify-center">
            <button onClick={() => this.setState({ failed: false })} className="px-4 py-2 rounded-lg text-sm font-semibold border border-slate-200 hover:bg-slate-50">Try again</button>
            <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500">Reload page</button>
          </div>
        </div>
      </div>
    );
  }
}
