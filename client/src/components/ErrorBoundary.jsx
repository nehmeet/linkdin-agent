import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-screen bg-gray-50 text-center p-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-4">Something went wrong</h1>
          {import.meta.env.MODE === 'development' && (
            <pre className="bg-red-50 text-red-800 p-4 rounded-lg max-w-3xl overflow-auto text-left mb-6 font-mono text-sm border border-red-200 shadow-inner">
              {this.state.error?.message || this.state.error?.toString()}
            </pre>
          )}
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            className="px-6 py-3 bg-linkedin text-white font-medium rounded-lg hover:bg-linkedin-dark transition-colors shadow-sm"
          >
            Try Again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
