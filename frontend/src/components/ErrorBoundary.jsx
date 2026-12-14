import React from 'react';

/**
 * Lightweight React error boundary protecting CloudWise UI views from unexpected
 * runtime or malformed-payload rendering errors with an explicit recovery action.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage:
        error?.message || 'An unexpected UI rendering error occurred.',
    };
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof this.props.onReset === 'function') {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <section className="panel error-fallback" role="alert">
          <h2>Something went wrong while rendering CloudWise</h2>
          <p className="muted-text">
            {this.state.errorMessage}
          </p>
          <div className="error-fallback-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={this.handleRecover}
            >
              Recover Dashboard
            </button>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
