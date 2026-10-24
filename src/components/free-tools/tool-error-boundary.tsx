'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';

interface ToolErrorBoundaryState {
  hasError: boolean;
}

/**
 * Category-level boundary for public tools: a crash inside one tool's
 * client logic must never blank the page or leak stack traces. Offers a
 * reload (transient fetch failures) and keeps the public chrome intact.
 */
export class ToolErrorBoundary extends Component<{ children: ReactNode }, ToolErrorBoundaryState> {
  state: ToolErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ToolErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Client-side only; no PII, message body never contains tool input.
    console.error('[free-tool] crashed:', error.message, info.componentStack);
  }

  private reset = () => {
    this.setState({ hasError: false });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <section
          role="alert"
          className="mx-auto my-16 max-w-lg rounded-2xl border border-border bg-card p-8 text-center"
        >
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-6" aria-hidden />
          </span>
          <h2 className="mt-4 text-lg font-bold tracking-tight">This tool hit a snag</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            The tool could not finish running. Reloading usually fixes it — your other tools and
            pages are unaffected
          </p>
          <Button onClick={this.reset} className="mt-5 rounded-xl">
            Reload tool
          </Button>
        </section>
      );
    }
    return this.props.children;
  }
}
