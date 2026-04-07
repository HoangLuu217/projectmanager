import React, { Component, ReactNode } from 'react';

interface Props { children?: ReactNode; }
interface State { error: Error | null; }

export class DebugErrorBoundary extends Component<Props, State> {
  public state: State = { error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  public render() {
    if (this.state.error) {
      return (
        <div style={{ padding: '2rem', color: '#b91c1c', backgroundColor: '#fef2f2', fontFamily: 'monospace', zIndex: 9999, position: 'relative' }}>
          <h2>Frontend Render Crash:</h2>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: '1rem' }}>
            {this.state.error.message}
            {'\n\n'}
            {this.state.error.stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
