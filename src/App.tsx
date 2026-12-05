import React, { useState, Suspense, lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { AlertReminder } from './components/AlertReminder';
import { SyncNotification } from './components/SyncNotification';
import { CloudSyncModal } from './components/CloudSyncModal';
import { Loader2 } from 'lucide-react';
import { DashboardView } from './components/DashboardView';

const MODULE_RELOAD_GUARD_KEY = 'tatao_module_reload_ts';

function isDynamicImportError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('ChunkLoadError')
  );
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    const delays = [400, 1000];
    let lastError: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await factory();
      } catch (error) {
        lastError = error;
        const canRetry =
          attempt < delays.length &&
          isDynamicImportError(error) &&
          (typeof navigator === 'undefined' || navigator.onLine !== false);
        if (!canRetry) break;
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }

    if (isDynamicImportError(lastError) && typeof window !== 'undefined') {
      try {
        const lastReload = Number(window.sessionStorage.getItem(MODULE_RELOAD_GUARD_KEY) || '0');
        const now = Date.now();
        if (!lastReload || now - lastReload > 30000) {
          window.sessionStorage.setItem(MODULE_RELOAD_GUARD_KEY, String(now));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {
        // Ignore sessionStorage errors
      }
    }

    throw lastError;
  });
}

const ProductionView = lazyWithRetry(() => import('./components/ProductionView').then((m) => ({ default: m.ProductionView })));
const SalesView = lazyWithRetry(() => import('./components/SalesView').then((m) => ({ default: m.SalesView })));
const BillingView = lazyWithRetry(() => import('./components/BillingView').then((m) => ({ default: m.BillingView })));
const ExpensesView = lazyWithRetry(() => import('./components/ExpensesView').then((m) => ({ default: m.ExpensesView })));
const CashView = lazyWithRetry(() => import('./components/CashView').then((m) => ({ default: m.CashView })));
const WarehouseView = lazyWithRetry(() => import('./components/WarehouseView').then((m) => ({ default: m.WarehouseView })));
const PricesView = lazyWithRetry(() => import('./components/PricesView').then((m) => ({ default: m.PricesView })));
const CustomersView = lazyWithRetry(() => import('./components/CustomersView').then((m) => ({ default: m.CustomersView })));
const ProductsView = lazyWithRetry(() => import('./components/ProductsView').then((m) => ({ default: m.ProductsView })));
const AlertsView = lazyWithRetry(() => import('./components/AlertsView').then((m) => ({ default: m.AlertsView })));
const FinancialStudyView = lazyWithRetry(() => import('./components/FinancialStudyView').then((m) => ({ default: m.FinancialStudyView })));
const UsersView = lazyWithRetry(() => import('./components/UsersView').then((m) => ({ default: m.UsersView })));

const ViewLoadingFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center min-h-[350px] p-8 space-y-3">
    <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
    <p className="text-xs text-gray-500 font-semibold tracking-wide">Cargando módulo...</p>
  </div>
);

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
          <ErrorBoundary inline resetKey={currentModule}>
            <Suspense fallback={<ViewLoadingFallback />}>
              {renderModuleView()}
            </Suspense>
          </ErrorBoundary>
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
      <AppProvider>
        <MainLayout />
      </AppProvider>
    </ErrorBoundary>
  );
}
