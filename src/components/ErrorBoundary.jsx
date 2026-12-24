import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorCount: 0,
    };
  }

  static getDerivedStateFromError(_error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState((prevState) => ({
      error,
      errorInfo,
      errorCount: prevState.errorCount + 1,
    }));

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('Error caught by boundary:', error, errorInfo);
    }
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 to-orange-50 p-4">
          <div className="bg-white rounded-xl border border-red-200 shadow-lg max-w-md w-full p-8">
            <div className="flex items-center justify-center w-12 h-12 mx-auto mb-4 rounded-full bg-red-100">
              <AlertCircle size={24} className="text-red-600" />
            </div>

            <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100 text-center mb-2">
              Something went wrong
            </h1>

            <p className="text-sm text-gray-600 dark:text-gray-300 text-center mb-4">
              We encountered an unexpected error. Please try refreshing the page or contact support if the problem persists.
            </p>

            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs mb-4">
                <summary className="font-semibold text-gray-700 cursor-pointer mb-2">
                  Error Details (Development Only)
                </summary>
                <pre className="overflow-auto max-h-40 text-gray-600 dark:text-gray-300 whitespace-pre-wrap break-words">
                  {this.state.error.toString()}
                  {'\n\n'}
                  {this.state.errorInfo?.componentStack}
                </pre>
              </details>
            )}

            <div className="flex items-center gap-3 mt-6">
              <button
                onClick={this.handleReset}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm"
              >
                <RefreshCw size={16} />
                Try Again
              </button>
              <button
                onClick={() => (window.location.href = '/')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-gray-600 dark:text-gray-300 text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                Go Home
              </button>
            </div>

            {this.state.errorCount > 2 && (
              <p className="text-xs text-amber-600 text-center mt-4 bg-amber-50 p-2 rounded">
                Multiple errors detected. Try clearing your browser cache or opening in an incognito window.
              </p>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
