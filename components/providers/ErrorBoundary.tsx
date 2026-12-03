"use client";

import * as React from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(error: Error) {
    console.error("Application ErrorBoundary:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4">
          <Card className="max-w-md w-full text-center flex flex-col items-center gap-3 p-6">
            <h1 className="text-[19px] font-semibold leading-[1.45]">
              Something went wrong
            </h1>
            <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
              Your local data and account remain safe. Reload to continue.
            </p>
            <Button
              variant="primary"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.reload();
              }}
              className="mt-2"
            >
              Try again
            </Button>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
