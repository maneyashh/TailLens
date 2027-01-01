import { Component, type ErrorInfo, type ReactNode } from 'react'

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('TailLens UI error boundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="card rounded-[28px] p-10 text-center max-w-lg mx-auto my-12 space-y-4">
          <div className="font-display text-3xl text-[var(--text-primary)]">Something slipped out of view</div>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' })
              window.location.reload()
            }}
            className="px-4 py-2 rounded-full bg-[var(--brand)] text-[var(--on-brand)] text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            Reload TailLens
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
