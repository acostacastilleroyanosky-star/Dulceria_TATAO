import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  inline?: boolean;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function isModuleLoadError(message: string): boolean {
  return (
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed') ||
    message.includes('error loading dynamically imported module') ||
    message.includes('ChunkLoadError')
  );
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocurrió un error inesperado.',
    };
  }

  public componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && this.props.resetKey !== prevProps.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleRetry = () => {
    if (isModuleLoadError(this.state.errorMessage)) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const moduleError = isModuleLoadError(this.state.errorMessage);
      let friendlyMessage = moduleError
        ? 'No se pudo descargar este módulo desde el servidor. Puede deberse a una actualización reciente o a un corte breve de conexión.'
        : 'Ocurrió un error al sincronizar los datos con Firebase Firestore.';

      if (!moduleError) {
        try {
          const parsed = JSON.parse(this.state.errorMessage);
          if (parsed?.error) {
            friendlyMessage = parsed.path
              ? `${String(parsed.error)} (${String(parsed.path)})`
              : String(parsed.error);
          }
        } catch {
          if (this.state.errorMessage) {
            friendlyMessage = this.state.errorMessage;
          }
        }
      }

      const containerClass = this.props.inline
        ? 'min-h-[340px] flex items-center justify-center p-4'
        : 'min-h-screen bg-slate-50 flex items-center justify-center p-4';

      return (
        <div className={containerClass}>
          <div className="bg-white border border-rose-200 rounded-2xl shadow-lg max-w-md w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-black text-gray-900">
                {moduleError ? 'No se pudo cargar el módulo' : 'Error de conexión o permisos'}
              </h2>
              <p className="text-xs text-gray-600 break-words">{friendlyMessage}</p>
            </div>
            <div className="flex gap-2">
              {!moduleError && (
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="flex-1 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Reintentar
                </button>
              )}
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Recargar página</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
