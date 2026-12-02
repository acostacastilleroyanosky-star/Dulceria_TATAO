import React, { useState, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { AlertReminder } from './components/AlertReminder';
import { SyncNotification } from './components/SyncNotification';
import { CloudSyncModal } from './components/CloudSyncModal';
import firebaseConfig from '../firebase-applet-config.json';
import {
  Cloud,
  Copy,
  Check,
  LogIn,
  LogOut,
  ShieldAlert,
  Loader2,
  Wifi,
  AlertTriangle,
} from 'lucide-react';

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

interface AuthProbeResult {
  label: string;
  host: string;
  reachable: boolean;
}

async function probeHostReachability(label: string, url: string, host: string): Promise<AuthProbeResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4000);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return { label, host, reachable: true };
  } catch {
    return { label, host, reachable: false };
  } finally {
    window.clearTimeout(timeout);
  }
}

const AuthGate: React.FC = () => {
  const { accessStatus, accessDeniedReason, retryAccessCheck } = useApp();
  const {
    user,
    redirectError,
    clearRedirectError,
    signInWithGoogle,
    signInWithRedirectGoogle,
    signOut,
  } = useAuth();
  const [authError, setAuthError] = useState<string | null>(null);
  const [isNetworkFailure, setIsNetworkFailure] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isRedirecting, setIsRedirecting] = useState<boolean>(false);
  const [isProbingNetwork, setIsProbingNetwork] = useState<boolean>(false);
  const [networkProbes, setNetworkProbes] = useState<AuthProbeResult[] | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  const isInAppBrowser =
    typeof navigator !== 'undefined' &&
    /(WhatsApp|FBAN|FBAV|Instagram|Line\/|Telegram|wv\))/i.test(navigator.userAgent);

  const runNetworkDiagnostic = async () => {
    if (isProbingNetwork) return;
    setIsProbingNetwork(true);
    try {
      const authDomain = firebaseConfig.authDomain || 'famous-dryad-c8p5g.firebaseapp.com';
      const results = await Promise.all([
        probeHostReachability('Portal Firebase Auth', `https://${authDomain}/__/auth/iframe`, authDomain),
        probeHostReachability(
          'API Identidad Google',
          'https://identitytoolkit.googleapis.com/',
          'identitytoolkit.googleapis.com'
        ),
        probeHostReachability('Inicio de sesión Google', 'https://accounts.google.com/', 'accounts.google.com'),
      ]);
      setNetworkProbes(results);
    } finally {
      setIsProbingNetwork(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const formatAuthErrorMessage = (code: string, msg: string): { text: string; isNet: boolean } => {
    if (code === 'auth/popup-blocked') {
      return {
        text: 'El navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio en la barra de direcciones o usa el botón de redirección.',
        isNet: false,
      };
    }
    if (code === 'auth/popup-closed-by-user') {
      return {
        text: 'Se cerró la ventana de inicio de sesión antes de completar el acceso.',
        isNet: false,
      };
    }
    if (code === 'auth/cancelled-popup-request') {
      return {
        text: 'Ya había un intento de inicio de sesión abierto. Inténtalo nuevamente.',
        isNet: false,
      };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        text: `Este dominio (${window.location.hostname}) aún no está autorizado en Firebase Console > Authentication > Settings > Authorized domains.`,
        isNet: false,
      };
    }
    if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
      return {
        text: `No se pudo conectar con los servidores de Google/Firebase (${code || 'auth/network-request-failed'}). Tu navegador cargó la app, pero tu red móvil, DNS privado o falta de VPN está bloqueando la conexión con Google/Firebase.`,
        isNet: true,
      };
    }
    if (msg.includes('INTERNAL ASSERTION FAILED')) {
      return {
        text: 'La ventana emergente de Google fue interrumpida por el navegador. Intenta nuevamente o usa el acceso por redirección.',
        isNet: false,
      };
    }
    return {
      text: `${msg || 'No se pudo iniciar sesión con Google.'}${code ? ` (${code})` : ''}`,
      isNet: false,
    };
  };

  const handleSignIn = async () => {
    if (isSigningIn) return;
    clearRedirectError();
    setAuthError(null);
    setIsNetworkFailure(false);
    setNetworkProbes(null);
    setIsSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      const code = err?.code || '';
      const msg = String(err?.message || '');
      const formatted = formatAuthErrorMessage(code, msg);
      setAuthError(formatted.text);
      setIsNetworkFailure(formatted.isNet);
      if (formatted.isNet) {
        void runNetworkDiagnostic();
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleRedirectSignIn = async () => {
    if (isRedirecting) return;
    clearRedirectError();
    setIsRedirecting(true);
    setAuthError(null);
    setIsNetworkFailure(false);
    setNetworkProbes(null);
    try {
      await signInWithRedirectGoogle();
    } catch (err: any) {
      const formatted = formatAuthErrorMessage(err?.code || '', String(err?.message || ''));
      setAuthError(formatted.text);
      setIsNetworkFailure(formatted.isNet);
      if (formatted.isNet) {
        void runNetworkDiagnostic();
      }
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

  const effectiveError =
    authError ||
    (redirectError ? formatAuthErrorMessage(redirectError.code || '', redirectError.message).text : null);
  const showNetworkDiagnostic =
    isNetworkFailure || redirectError?.code === 'auth/network-request-failed';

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

          {isInAppBrowser && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 text-left space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Navegador integrado detectado (WhatsApp / Redes)</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Estos visores suelen bloquear el acceso con Google. Abre esta página directamente en{' '}
                <strong>Chrome</strong> o <strong>Safari</strong> (menú ⋮ → Abrir en navegador).
              </p>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Enlace copiado' : 'Copiar enlace para Chrome / Safari'}</span>
              </button>
            </div>
          )}

          {effectiveError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 text-left space-y-2">
              <p className="font-bold">Aviso de inicio de sesión:</p>
              <p className="leading-relaxed">{effectiveError}</p>

              {showNetworkDiagnostic && (
                <div className="pt-2 border-t border-rose-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-rose-900 flex items-center gap-1">
                      <Wifi className="w-3.5 h-3.5" />
                      Diagnóstico de red móvil hacia Google/Firebase:
                    </span>
                    <button
                      type="button"
                      onClick={() => void runNetworkDiagnostic()}
                      disabled={isProbingNetwork}
                      className="text-[11px] font-semibold underline text-rose-900 hover:text-rose-700 cursor-pointer"
                    >
                      {isProbingNetwork ? 'Probando...' : 'Reprobar'}
                    </button>
                  </div>
                  {networkProbes ? (
                    <ul className="space-y-1 text-[11px]">
                      {networkProbes.map((p) => (
                        <li key={p.host} className="flex items-center justify-between gap-2">
                          <span className="truncate">{p.label}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold shrink-0 ${
                              p.reachable
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-200 text-rose-950'
                            }`}
                          >
                            {p.reachable ? 'Responde' : 'Bloqueado / Sin respuesta'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : isProbingNetwork ? (
                    <p className="text-[11px] text-rose-700">Comprobando conexión con Google y Firebase...</p>
                  ) : null}
                  <p className="text-[11px] text-rose-900 leading-relaxed pt-1">
                    Sugerencia: en datos móviles (LTE), prueba activar una <strong>VPN</strong>, cambiar a{' '}
                    <strong>Wi-Fi</strong> o desactivar DNS privado / bloqueadores de anuncios.
                  </p>
                </div>
              )}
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
              <span>{isRedirecting ? 'Redirigiendo...' : 'Acceder mediante Redirección (Alternativa móvil)'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyUrl}
              className="w-full py-1.5 px-3 text-gray-500 hover:text-gray-800 font-medium text-[11px] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Enlace copiado al portapapeles' : `Copiar enlace (${window.location.hostname})`}</span>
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
