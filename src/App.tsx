import React, { useState, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { AlertReminder } from './components/AlertReminder';
import { SyncNotification } from './components/SyncNotification';
import { CloudSyncModal } from './components/CloudSyncModal';
import { Cloud, LogIn, LogOut, ShieldAlert, Loader2 } from 'lucide-react';

const DashboardView = lazy(() => import('./components/DashboardView').then((m) => ({ default: m.DashboardView })));
const ProductionView = lazy(() => import('./components/ProductionView').then((m) => ({ default: m.ProductionView })));
const SalesView = lazy(() => import('./components/SalesView').then((m) => ({ default: m.SalesView })));
const BillingView = lazy(() => import('./components/BillingView').then((m) => ({ default: m.BillingView })));
const ExpensesView = lazy(() => import('./components/ExpensesView').then((m) => ({ default: m.ExpensesView })));
const CashView = lazy(() => import('./components/CashView').then((m) => ({ default: m.CashView })));
const WarehouseView = lazy(() => import('./components/WarehouseView').then((m) => ({ default: m.WarehouseView })));
const PricesView = lazy(() => import('./components/PricesView').then((m) => ({ default: m.PricesView })));
const CustomersView = lazy(() => import('./components/CustomersView').then((m) => ({ default: m.CustomersView })));
const ProductsView = lazy(() => import('./components/ProductsView').then((m) => ({ default: m.ProductsView })));
const AlertsView = lazy(() => import('./components/AlertsView').then((m) => ({ default: m.AlertsView })));
const FinancialStudyView = lazy(() => import('./components/FinancialStudyView').then((m) => ({ default: m.FinancialStudyView })));
const UsersView = lazy(() => import('./components/UsersView').then((m) => ({ default: m.UsersView })));

const ViewLoadingFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-[350px] p-8 space-y-3">
    <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
    <p className="text-xs text-gray-500 font-semibold tracking-wide">Cargando módulo...</p>
  </div>
);

const AuthGate: React.FC = () => {
  const { accessStatus, accessDeniedReason, retryAccessCheck } = useApp();
  const { user, signInWithGoogle, signInWithRedirectGoogle, signOut } = useAuth();
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isRedirecting, setIsRedirecting] = useState<boolean>(false);

  const handleSignIn = async () => {
    if (isSigningIn) return;
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      const code = err?.code || '';
      const msg = String(err?.message || '');
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes (pop-ups) para este sitio en la barra de direcciones o usa el botón de redirección abajo.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Se cerró la ventana de inicio de sesión antes de completar.');
      } else if (code === 'auth/cancelled-popup-request') {
        setAuthError('Ya había un inicio de sesión en curso. Inténtalo de nuevo.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase Auth. Agrégalo en Firebase Console > Authentication > Settings > Authorized domains.`
        );
      } else if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
        setAuthError(
          'Error de red al conectar con Google (auth/network-request-failed). Si estás dentro de WhatsApp, abre la app directamente en Chrome o Safari. También puedes usar el inicio por redirección.'
        );
      } else if (msg.includes('INTERNAL ASSERTION FAILED')) {
        setAuthError(
          'La ventana de acceso de Google no pudo completarse porque el navegador bloqueó o interrumpió el pop-up. Usa el botón de redirección para iniciar sesión.'
        );
      } else {
        setAuthError(msg || 'No se pudo iniciar sesión con Google.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleRedirectSignIn = async () => {
    if (isRedirecting) return;
    setIsRedirecting(true);
    setAuthError(null);
    try {
      await signInWithRedirectGoogle();
    } catch (err: any) {
      setAuthError(err?.message || 'Error al iniciar sesión por redirección.');
      setIsRedirecting(false);
    }
  };

  if (accessStatus === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 max-w-sm w-full text-center space-y-3">
          <Loader2 className="w-8 h-8 text-amber-600 animate-spin mx-auto" />
          <div className="space-y-1">
            <h2 className="text-sm font-black text-gray-900">Dulcería TATAO</h2>
            <p className="text-xs text-gray-500">Conectando y sincronizando datos con Firebase Firestore...</p>
          </div>
        </div>
      </div>
    );
  }

  if (accessStatus === 'unauthenticated') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-lg max-w-md w-full p-6 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-600 text-white flex items-center justify-center mx-auto shadow-sm">
            <Cloud className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-black text-gray-900 tracking-tight">Dulcería TATAO</h1>
            <p className="text-xs text-gray-600 leading-relaxed">
              Inicia sesión con tu cuenta de Google autorizada para acceder al sistema contable y
              mantener todos tus datos sincronizados en tiempo real con Firebase Firestore.
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 text-left space-y-1">
              <p className="font-bold">Aviso de inicio de sesión:</p>
              <p>{authError}</p>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isSigningIn || isRedirecting}
              className="w-full py-2.5 px-4 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>{isSigningIn ? 'Conectando...' : 'Acceder con Google (Ventana emergente)'}</span>
            </button>

            <button
              type="button"
              onClick={handleRedirectSignIn}
              disabled={isSigningIn || isRedirecting}
              className="w-full py-2 px-4 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              {isRedirecting ? (
                <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
              ) : (
                <LogIn className="w-4 h-4 text-amber-600" />
              )}
              <span>{isRedirecting ? 'Redirigiendo...' : 'Acceder mediante Redirección (Ideal para Móviles / WhatsApp)'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessStatus === 'denied') {
    const isOfflineDeny = accessDeniedReason === 'offline_verification';
    const denyHeading = isOfflineDeny
      ? 'Sin conexión para verificar acceso'
      : 'Acceso no autorizado';

    const renderDenyDetails = () => {
      if (accessDeniedReason === 'unverified_email') {
        return (
          <>
            La cuenta <strong className="text-gray-900">{user?.email}</strong> no tiene el correo
            electrónico verificado en Google. Verifica tu correo o inicia sesión con otra cuenta
            autorizada.
          </>
        );
      }
      if (accessDeniedReason === 'inactive') {
        return (
          <>
            La cuenta <strong className="text-gray-900">{user?.email}</strong> está registrada pero
            se encuentra <strong>Inactiva</strong>. Solicita a un Administrador que la active en el
            módulo Usuarios.
          </>
        );
      }
      if (accessDeniedReason === 'offline_verification') {
        return (
          <>
            No se pudo consultar tus permisos para{' '}
            <strong className="text-gray-900">{user?.email}</strong> en Firebase Firestore por falta
            de conexión. Comprueba tu Internet e inténtalo de nuevo.
          </>
        );
      }
      return (
        <>
          La cuenta <strong className="text-gray-900">{user?.email}</strong> aún no aparece activa en
          los permisos sincronizados de Firebase Firestore. Si ya fue añadida en{' '}
          <strong>Usuarios</strong>, solicita al Administrador pulsar{' '}
          <strong>Sincronizar permisos</strong> desde su sesión.
        </>
      );
    };

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-rose-200 rounded-2xl shadow-lg max-w-md w-full p-6 space-y-4 text-center">
          <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-black text-gray-900">{denyHeading}</h2>
            <p className="text-xs text-gray-600 leading-relaxed">{renderDenyDetails()}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => retryAccessCheck()}
              className="flex-1 py-2 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Reintentar verificación</span>
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="flex-1 py-2 px-4 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Cambiar de cuenta</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <MainLayout />;
};

const MainLayout: React.FC = () => {
  const { currentModule } = useApp();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  const renderModuleView = () => {
    switch (currentModule) {
      case 'Panel':
        return <DashboardView />;
      case 'Producción':
        return <ProductionView />;
      case 'Ventas':
        return <SalesView />;
      case 'Facturación':
        return <BillingView />;
      case 'Gastos':
        return <ExpensesView />;
      case 'Caja':
        return <CashView />;
      case 'Almacén':
        return <WarehouseView />;
      case 'Precios':
        return <PricesView />;
      case 'Clientes':
        return <CustomersView />;
      case 'Productos':
      case 'Materiales':
      case 'Recetas':
        return <ProductsView />;
      case 'Alertas':
        return <AlertsView />;
      case 'Estudio':
        return <FinancialStudyView />;
      case 'Usuarios':
      case 'Ajustes':
        return <UsersView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 antialiased">
      {/* Sidebar (fijo en desktop, drawer en móvil) */}
      <Sidebar
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-64 min-w-0 transition-all duration-200">
        <Header onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)} />

        <main className="flex-1 p-2 sm:p-3.5 max-w-7xl w-full mx-auto">
          <Suspense fallback={<ViewLoadingFallback />}>
            {renderModuleView()}
          </Suspense>
        </main>

        {/* Floating and Periodic Alert Reminder */}
        <AlertReminder />

        {/* Notificaciones y Estado de Sincronización */}
        <SyncNotification />

        {/* Modal de Configuración y Sincronización en la Nube */}
        <CloudSyncModal />

        <footer className="py-2.5 px-4 bg-white border-t border-gray-200 text-center text-xs text-gray-500 font-medium">
          Dulcería TATAO &copy; 2026
        </footer>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppProvider>
          <AuthGate />
        </AppProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
