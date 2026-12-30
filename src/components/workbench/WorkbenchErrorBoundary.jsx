import React from 'react'
import { AppIcon } from '../ui/AppIcon'
import { HudButton } from '../ui/HudButton'

export class WorkbenchErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error || 'Unknown error'),
    }
  }

  componentDidCatch(error) {
    if (typeof console !== 'undefined' && console.error) {
      console.error(`[WorkbenchErrorBoundary:${this.props.name || 'module'}]`, error)
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' })
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' })
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }
    const mode = this.props.mode === 'widget' ? 'widget' : 'main'
    const label = this.props.name || (mode === 'widget' ? 'Widget' : 'Workbench')
    return (
      <div className={`wb-error-card is-${mode}`} role="alert">
        <div className="wb-error-hd">
          <AppIcon name="info" size={14} style={{ color: 'var(--warn)', flex: 'none' }} />
          <b>{label}</b>
        </div>
        <p className="wb-error-msg">{this.state.message || 'Render failed'}</p>
        <HudButton size="xs" icon="refresh" onClick={this.handleRetry}>
          重试 / Retry
        </HudButton>
      </div>
    )
  }
}
