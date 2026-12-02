import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { User } from 'firebase/auth';
import {
  buildAllowedEmails,
  checkUserAccess,
  executePendingSyncOperation,
  fetchAllFirestoreFromServer,
  isPrimaryAdminEmail,
  reconcileAuthorizedUsersInFirestore,
  replaceAllFirestoreData,
  seedFirestoreIfNeeded,
  subscribeToFirestoreData,
  UserAccessDenyReason,
} from '../lib/firestoreStore';
import {
  applyPendingOpsOverlay,
  createPendingOperation,
  isTransientNetworkError,
  LAST_CONFIRMED_SYNC_KEY,
  loadPendingQueue,
  loadServerVersions,
  PendingSyncOperation,
  savePendingQueue,
  saveServerVersions,
  ServerDocMeta,
  SyncOperationPayload,
} from '../lib/syncQueue';
import type { AppData } from '../types';
import type {
  AccessStatus,
  EnqueueSyncOpFn,
  LogAuditoriaFn,
  ShowToastFn,
  UserRole,
} from './appContextTypes';
import { gatherOfficialInitialDataset, normalizeData } from './appDataNormalizer';

interface UseCloudSyncParams {
  user: User | null;
  authLoading: boolean;
  dataRef: MutableRefObject<AppData>;
  setData: Dispatch<SetStateAction<AppData>>;
  currentUserRole: UserRole | null;
  setCurrentUserRole: Dispatch<SetStateAction<UserRole | null>>;
  showToast: ShowToastFn;
  logAuditoria: LogAuditoriaFn;
  setFatalError: Dispatch<SetStateAction<Error | null>>;
}

export function useCloudSync({
  user,
  authLoading,
  dataRef,
  setData,
  currentUserRole,
  setCurrentUserRole,
  showToast,
  logAuditoria,
  setFatalError,
}: UseCloudSyncParams) {
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('loading');
  const [accessDeniedReason, setAccessDeniedReason] = useState<
    UserAccessDenyReason | 'offline_verification' | null
  >(null);
  const [accessCheckNonce, setAccessCheckNonce] = useState<number>(0);
  const [isFirestoreReady, setIsFirestoreReady] = useState<boolean>(false);
  const [hasServerRecetas, setHasServerRecetas] = useState<boolean>(false);
  const [hasServerAlmacen, setHasServerAlmacen] = useState<boolean>(false);
  const [hasServerUsuarios, setHasServerUsuarios] = useState<boolean>(false);
  const hasAutoReconciledUsersRef = useRef<boolean>(false);

  const retryAccessCheck = () => {
    setAccessDeniedReason(null);
    setAccessCheckNonce((n) => n + 1);
  };

  // Cloud Sync & Persistent Queue State
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [lastCloudSync, setLastCloudSync] = useState<Date | null>(() => {
    try {
      const s = localStorage.getItem(LAST_CONFIRMED_SYNC_KEY);
      return s ? new Date(s) : null;
    } catch {
      return null;
    }
  });
  const [pendingSyncOps, setPendingSyncOps] = useState<PendingSyncOperation[]>(() => loadPendingQueue());
  const pendingQueueRef = useRef<PendingSyncOperation[]>(pendingSyncOps);
  const serverVersionsRef = useRef<Record<string, ServerDocMeta>>(loadServerVersions());
  const isFlushingQueueRef = useRef<boolean>(false);
  const flushQueuedWhileRunningRef = useRef<boolean>(false);

  const [autoSyncWarning, setAutoSyncWarning] = useState<{
    active: boolean;
    secondsLeft: number;
  } | null>(null);
  const [isAutoSyncEnabled, setIsAutoSyncEnabledState] = useState<boolean>(true);
  const [isCloudSyncModalOpen, setIsCloudSyncModalOpen] = useState<boolean>(false);

  const setIsAutoSyncEnabled = (enabled: boolean) => {
    setIsAutoSyncEnabledState(enabled);
  };

  const updatePendingQueue = (next: PendingSyncOperation[]) => {
    pendingQueueRef.current = next;
    setPendingSyncOps(next);
    const res = savePendingQueue(next);
    if (!res.ok) {
      console.error('Critical sync queue persistence failure:', res.error);
      showToast(
        'error',
        'Error crítico: No se pudo guardar la cola de operaciones pendientes de forma segura. Comprueba el almacenamiento local o permisos del navegador.',
        10000
      );
    }
  };

  const mergeServerVersions = (docMetas: Record<string, ServerDocMeta>) => {
    if (!docMetas || Object.keys(docMetas).length === 0) return;
    const merged = { ...serverVersionsRef.current, ...docMetas };
    serverVersionsRef.current = merged;
    saveServerVersions(merged);
  };

  const recordConfirmedCloudSync = (date = new Date()) => {
    setLastCloudSync(date);
    try {
      localStorage.setItem(LAST_CONFIRMED_SYNC_KEY, date.toISOString());
    } catch {}
  };

  const getAllowedEmails = () => buildAllowedEmails(dataRef.current.usuariosAutorizados || []);

  // Persistent Queue Processor with Conflict Detection & Recovery
  async function flushSyncQueueInternal(
    forceOpIds?: Set<string>
  ): Promise<{ synced: number; conflicts: number; failed: number }> {
    if (!user?.email) return { synced: 0, conflicts: 0, failed: 0 };
    if (isFlushingQueueRef.current) {
      flushQueuedWhileRunningRef.current = true;
      return { synced: 0, conflicts: 0, failed: 0 };
    }

    const initialQueue = pendingQueueRef.current;
    if (initialQueue.length === 0) return { synced: 0, conflicts: 0, failed: 0 };

    isFlushingQueueRef.current = true;
    setIsSyncing(true);
    let synced = 0;
    let conflicts = 0;
    let failed = 0;

    try {
      let currentQueue = [...pendingQueueRef.current];
      const allowed = getAllowedEmails();

      for (const candidate of initialQueue) {
        // Conflicts wait for explicit user decision unless forced by resolveSyncConflict
        if (candidate.status === 'conflict' && !forceOpIds?.has(candidate.id)) {
          conflicts++;
          continue;
        }

        const nowIso = new Date().toISOString();
        currentQueue = currentQueue.map((item) =>
          item.id === candidate.id ? { ...item, status: 'syncing', updatedAt: nowIso } : item
        );
        updatePendingQueue(currentQueue);

        try {
          const res = await executePendingSyncOperation(
            candidate,
            allowed,
            Boolean(forceOpIds?.has(candidate.id))
          );

          if (res.ok) {
            mergeServerVersions(res.updatedMetas);
            currentQueue = pendingQueueRef.current.filter((item) => item.id !== candidate.id);
            updatePendingQueue(currentQueue);
            synced++;
            setIsFirestoreReady(true);
          } else {
            conflicts++;
            currentQueue = pendingQueueRef.current.map((item) =>
              item.id === candidate.id
                ? {
                    ...item,
                    status: 'conflict',
                    updatedAt: new Date().toISOString(),
                    attempts: item.attempts + 1,
                    lastAttemptAt: new Date().toISOString(),
                    lastError: res.conflict.reason,
                    conflictInfo: res.conflict,
                  }
                : item
            );
            updatePendingQueue(currentQueue);
            logAuditoria(
              'Modificación',
              'Sincronización',
              `Conflicto detectado en "${candidate.label}"`,
              res.conflict.reason
            );
            showToast(
              'error',
              `Conflicto detectado en "${candidate.label}": otro equipo modificó el registro. Abre Firestore para resolverlo.`,
              7000
            );
          }
        } catch (err) {
          failed++;
          const transient = isTransientNetworkError(err);
          if (transient) setIsFirestoreReady(false);
          const errMsg = transient
            ? 'Sin conexión con Firestore. En espera de reintento automático.'
            : err instanceof Error
            ? err.message
            : 'Error sincronizando operación';

          currentQueue = pendingQueueRef.current.map((item) =>
            item.id === candidate.id
              ? {
                  ...item,
                  status: 'failed',
                  updatedAt: new Date().toISOString(),
                  attempts: item.attempts + 1,
                  lastAttemptAt: new Date().toISOString(),
                  lastError: errMsg,
                }
              : item
          );
          updatePendingQueue(currentQueue);

          if (!transient) {
            console.error('Persistent queue operation failed:', err);
            if (candidate.payload.kind === 'usuario_sync') {
              showToast(
                'error',
                `No se pudo guardar en Firestore el acceso de ${candidate.payload.usuario.email}: ${errMsg}`,
                7000
              );
            }
          }
          // Stop FIFO flush if offline so later dependent operations wait
          if (transient) break;
        }
      }

      if (pendingQueueRef.current.length === 0 && synced > 0) {
        recordConfirmedCloudSync(new Date());
      }
    } finally {
      isFlushingQueueRef.current = false;
      setIsSyncing(false);
      if (flushQueuedWhileRunningRef.current && pendingQueueRef.current.length > 0 && user?.email) {
        flushQueuedWhileRunningRef.current = false;
        queueMicrotask(() => {
          void flushSyncQueueInternal();
        });
      } else {
        flushQueuedWhileRunningRef.current = false;
      }
    }

    return { synced, conflicts, failed };
  }

  // Firestore Auth Gate + Seed + Real-Time Listener
  useEffect(() => {
    if (authLoading) {
      setAccessStatus('loading');
      setAccessDeniedReason(null);
      return;
    }

    if (!user || !user.email) {
      setAccessStatus('unauthenticated');
      setAccessDeniedReason(null);
      setCurrentUserRole(null);
      setIsFirestoreReady(false);
      setHasServerRecetas(false);
      setHasServerAlmacen(false);
      setHasServerUsuarios(false);
      hasAutoReconciledUsersRef.current = false;
      return;
    }

    let isMounted = true;
    let unsubscribe: (() => void) | null = null;
    let retryTimer: number | null = null;
    let offlineVerificationPending = false;
    const userEmail = user.email.trim().toLowerCase();
    const isEmailVerified = user.emailVerified !== false;
    const isAdminUser = isPrimaryAdminEmail(userEmail);

    const isOfflineOrNetworkError = (err: unknown): boolean => {
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      return (
        msg.includes('client is offline') ||
        msg.includes('unavailable') ||
        msg.includes('could not reach') ||
        msg.includes('network') ||
        msg.includes('timeout')
      );
    };

    const attachRealtimeListeners = () => {
      if (unsubscribe || !isMounted) return;
      unsubscribe = subscribeToFirestoreData(
        userEmail,
        isAdminUser,
        (patch, syncMeta) => {
          if (!isMounted) return;
          mergeServerVersions(syncMeta.docMetas);

          setData((prev) => {
            const merged = normalizeData({ ...prev, ...patch });
            // Preserve unsynced local operations so incoming snapshots never silently overwrite them
            const withPending = applyPendingOpsOverlay(merged, pendingQueueRef.current);
            dataRef.current = withPending;
            return withPending;
          });

          if (!syncMeta.fromCache) {
            if (Object.prototype.hasOwnProperty.call(patch, 'recetas')) {
              setHasServerRecetas(true);
            }
            if (Object.prototype.hasOwnProperty.call(patch, 'almacen')) {
              setHasServerAlmacen(true);
            }
            if (Object.prototype.hasOwnProperty.call(patch, 'usuariosAutorizados')) {
              setHasServerUsuarios(true);
            }
            setIsFirestoreReady(true);
            if (!syncMeta.hasPendingWrites && pendingQueueRef.current.length === 0) {
              recordConfirmedCloudSync(new Date());
            }
          }
        },
        (err, path) => {
          if (!isMounted) return;
          const msg = err.message.toLowerCase();
          if (msg.includes('permission')) {
            showToast(
              'error',
              `Permisos pendientes o insuficientes al leer "${path}" en Firestore. Un Administrador debe sincronizar los permisos en Usuarios.`,
              7000
            );
          } else {
            setFatalError(err);
          }
        }
      );
    };

    async function initFirestoreSession() {
      let accessConfirmed = false;
      setAccessStatus('loading');
      setAccessDeniedReason(null);
      setIsSyncing(true);
      try {
        const access = await checkUserAccess(userEmail, isEmailVerified);
        if (!isMounted) return;

        if (!access.authorized || !access.rol) {
          setAccessDeniedReason(access.reason || 'not_registered');
          setAccessStatus('denied');
          setCurrentUserRole(null);
          setIsFirestoreReady(false);
          setIsSyncing(false);
          return;
        }

        accessConfirmed = true;
        setCurrentUserRole(access.rol);
        setAccessDeniedReason(null);
        setAccessStatus('authorized');
        logAuditoria('Acceso / Login', 'Sistema', 'Inicio de sesión exitoso en la aplicación', `Rol: ${access.rol}`);

        if (isAdminUser) {
          const seedResult = await seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail);
          if (seedResult.offline && isMounted) {
            setIsFirestoreReady(false);
            showToast(
              'info',
              'Firestore sin respuesta (modo local activo). Las operaciones se guardan en cola persistente para sincronizarse al reconectar.',
              7000
            );
            if (retryTimer === null) {
              retryTimer = window.setTimeout(() => {
                retryTimer = null;
                if (isMounted && isAdminUser) {
                  seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail)
                    .then((res) => {
                      if (res.seeded && isMounted) {
                        showToast('success', 'Base de datos sincronizada con Firebase Firestore.');
                      }
                    })
                    .catch(() => {});
                }
              }, 8000);
            }
          } else if (seedResult.seeded && isMounted) {
            showToast('success', 'Base de datos migrada y sincronizada en Firebase Firestore.');
          }
        }

        if (!isMounted) return;
        attachRealtimeListeners();

        // Recover any operations left pending from a previous interrupted session
        if (pendingQueueRef.current.length > 0) {
          flushSyncQueueInternal().catch(() => {});
        }
      } catch (err) {
        if (!isMounted) return;

        if (isOfflineOrNetworkError(err)) {
          console.warn('Firestore session temporarily offline during init:', err);
          setIsFirestoreReady(false);
          if (!accessConfirmed) {
            offlineVerificationPending = true;
            setAccessDeniedReason('offline_verification');
            setAccessStatus('denied');
          } else {
            showToast(
              'error',
              'Sin respuesta de Firestore (modo local activo). Las operaciones quedan en cola pendiente.',
              7000
            );
            attachRealtimeListeners();
            if (retryTimer === null) {
              retryTimer = window.setTimeout(() => {
                retryTimer = null;
                if (isMounted && isAdminUser) {
                  seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail)
                    .then((res) => {
                      if (res.seeded && isMounted) {
                        showToast('success', 'Base de datos sincronizada con Firebase Firestore.');
                      }
                    })
                    .catch(() => {});
                }
              }, 8000);
            }
          }
        } else {
          console.error('Error initializing Firestore session:', err);
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (isMounted) setIsSyncing(false);
      }
    }

    initFirestoreSession();

    const handleOnline = () => {
      setIsOnline(true);
      if (!isMounted) return;
      if (offlineVerificationPending) {
        offlineVerificationPending = false;
        setAccessCheckNonce((prev) => prev + 1);
        return;
      }
      if (isAdminUser) {
        seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail)
          .then((res) => {
            if (res.seeded && isMounted) {
              showToast('success', 'Conexión restaurada: datos sincronizados con Firestore.');
            }
          })
          .catch(() => {});
      }
      if (pendingQueueRef.current.length > 0) {
        flushSyncQueueInternal().catch(() => {});
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setIsFirestoreReady(false);
      showToast('info', 'Conexión perdida. Los cambios se guardarán localmente en cola pendiente.', 5000);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const queueRetryInterval = window.setInterval(() => {
      if (!isMounted) return;
      const hasRetryable = pendingQueueRef.current.some(
        (op) => op.status === 'pending' || op.status === 'failed'
      );
      if (hasRetryable && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        flushSyncQueueInternal().catch(() => {});
      }
    }, 15000);

    return () => {
      isMounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(queueRetryInterval);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (unsubscribe) unsubscribe();
    };
  }, [authLoading, user, accessCheckNonce]);

  // Auto-reconciliar email_roles y allowedEmails cuando el Administrador principal conecta con servidor
  useEffect(() => {
    if (
      accessStatus !== 'authorized' ||
      !isFirestoreReady ||
      !hasServerUsuarios ||
      !user?.email ||
      !isPrimaryAdminEmail(user.email) ||
      hasAutoReconciledUsersRef.current
    ) {
      return;
    }

    const hasPendingUserOps = pendingQueueRef.current.some((op) => op.payload.kind === 'usuario_sync');
    if (hasPendingUserOps) return;

    hasAutoReconciledUsersRef.current = true;
    reconcileAuthorizedUsersInFirestore(
      dataRef.current.usuariosAutorizados || [],
      user.email.trim().toLowerCase()
    )
      .then((res) => {
        if (res.syncedUsersCount > 0 || res.propagatedDocsCount > 0) {
          showToast(
            'success',
            `Permisos verificados en Firestore (${res.syncedUsersCount} usuario(s) sincronizado(s)).`,
            5000
          );
        }
      })
      .catch((err) => {
        console.warn('No se pudo auto-reconciliar email_roles:', err);
      });
  }, [accessStatus, isFirestoreReady, hasServerUsuarios, user]);

  const enqueueSyncOp: EnqueueSyncOpFn = (params: {
    label: string;
    targetPaths: string[];
    checkConflictPaths?: string[];
    payload: SyncOperationPayload;
  }) => {
    const actorEmail = user?.email?.trim().toLowerCase() || 'local';
    const op = createPendingOperation({
      actorEmail,
      label: params.label,
      targetPaths: params.targetPaths,
      checkConflictPaths: params.checkConflictPaths,
      serverVersions: serverVersionsRef.current,
      allowedEmails: getAllowedEmails(),
      payload: params.payload,
    });
    const nextQueue = [...pendingQueueRef.current, op];
    updatePendingQueue(nextQueue);

    if (!user?.email) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('info', `Guardado localmente ("${params.label}"). Pendiente de sincronizar con Firestore.`, 4500);
      return;
    }

    flushSyncQueueInternal().catch(() => {});
  };

  const retryPendingSync = async () => {
    const result = await flushSyncQueueInternal();
    if (result.synced > 0 && pendingQueueRef.current.length === 0) {
      showToast('success', `Cola sincronizada: ${result.synced} operación(es) confirmada(s) en Firestore.`);
    } else if (result.conflicts > 0) {
      showToast('error', `Hay ${result.conflicts} conflicto(s) entre equipos que requieren tu decisión.`, 6000);
    } else if (result.failed > 0) {
      showToast('info', 'Firestore sigue sin respuesta. Las operaciones permanecen seguras en la cola local.', 5000);
    }
    return result;
  };

  const resolveSyncConflict = async (opId: string, resolution: 'keep_remote' | 'force_local') => {
    const target = pendingQueueRef.current.find((op) => op.id === opId);
    if (!target) return;

    if (resolution === 'keep_remote') {
      const remaining = pendingQueueRef.current.filter((op) => op.id !== opId);
      updatePendingQueue(remaining);
      if (user?.email) {
        const userEmail = user.email.trim().toLowerCase();
        setIsSyncing(true);
        try {
          const fetched = await fetchAllFirestoreFromServer(
            userEmail,
            isPrimaryAdminEmail(userEmail),
            mergeServerVersions
          );
          const merged = normalizeData({ ...dataRef.current, ...fetched });
          const withRemaining = applyPendingOpsOverlay(merged, remaining);
          setData(withRemaining);
          dataRef.current = withRemaining;
          if (remaining.length === 0) {
            recordConfirmedCloudSync(new Date());
          }
          logAuditoria(
            'Modificación',
            'Sincronización',
            `Conflicto resuelto conservando servidor: "${target.label}"`,
            target.conflictInfo?.path
          );
          showToast('success', 'Se conservó la versión del servidor y se descartó el cambio local en conflicto.');
        } catch {
          showToast('error', 'No se pudo recargar la versión remota desde Firestore.');
        } finally {
          setIsSyncing(false);
        }
      }
      return;
    }

    // force_local: bypass conflict check for this specific operation ID after explicit user choice
    const resetQueue = pendingQueueRef.current.map((op) =>
      op.id === opId ? { ...op, status: 'pending' as const, conflictInfo: undefined, lastError: undefined } : op
    );
    updatePendingQueue(resetQueue);
    const res = await flushSyncQueueInternal(new Set([opId]));
    if (res.synced > 0) {
      logAuditoria(
        'Modificación',
        'Sincronización',
        `Conflicto resuelto aplicando versión local: "${target.label}"`,
        target.conflictInfo?.path
      );
      showToast('success', 'Cambio local aplicado en Firestore tras confirmación explícita.');
    }
  };

  const discardPendingOperation = async (opId: string) => {
    const remaining = pendingQueueRef.current.filter((op) => op.id !== opId);
    updatePendingQueue(remaining);
    if (user?.email) {
      const userEmail = user.email.trim().toLowerCase();
      try {
        const fetched = await fetchAllFirestoreFromServer(
          userEmail,
          isPrimaryAdminEmail(userEmail),
          mergeServerVersions
        );
        const merged = normalizeData({ ...dataRef.current, ...fetched });
        const withRemaining = applyPendingOpsOverlay(merged, remaining);
        setData(withRemaining);
        dataRef.current = withRemaining;
        if (remaining.length === 0) recordConfirmedCloudSync(new Date());
      } catch {}
    }
    showToast('info', 'Operación descartada de la cola pendiente.');
  };

  // Manual Sync with Firestore (pull fresh from server or push current local dataset)
  const syncWithCloud = async (
    mode: 'pull' | 'push' = 'pull'
  ): Promise<{ success: boolean; message: string }> => {
    if (!user?.email) {
      return { success: false, message: 'Debes iniciar sesión con Google para sincronizar.' };
    }
    const userEmail = user.email.trim().toLowerCase();
    setIsSyncing(true);
    try {
      if (mode === 'push') {
        if (currentUserRole && currentUserRole !== 'Administrador') {
          const deniedMsg = 'Solo el rol Administrador puede sobrescribir la base completa en Firestore.';
          showToast('error', deniedMsg, 5000);
          return { success: false, message: deniedMsg };
        }
        await replaceAllFirestoreData(dataRef.current, userEmail);
        updatePendingQueue([]);
        const syncDate = new Date();
        recordConfirmedCloudSync(syncDate);
        setIsFirestoreReady(true);
        const msg = `Datos confirmados en Firebase Firestore a las ${syncDate.toLocaleTimeString('es-CU')}.`;
        showToast('success', msg, 5000);
        return { success: true, message: msg };
      } else {
        if (pendingQueueRef.current.length > 0) {
          const flushRes = await flushSyncQueueInternal();
          if (pendingQueueRef.current.length > 0) {
            const msg = `Hay ${pendingQueueRef.current.length} operación(es) local(es) pendiente(s) o en conflicto; no se sobrescribirán silenciosamente.`;
            showToast('error', msg, 6000);
            return { success: false, message: msg };
          }
          if (flushRes.synced > 0) {
            showToast('info', `Se confirmaron ${flushRes.synced} operación(es) antes de actualizar.`);
          }
        }
        const fetched = await fetchAllFirestoreFromServer(
          userEmail,
          isPrimaryAdminEmail(userEmail),
          mergeServerVersions
        );
        const normalized = normalizeData({ ...dataRef.current, ...fetched });
        setData(normalized);
        dataRef.current = normalized;
        const syncDate = new Date();
        recordConfirmedCloudSync(syncDate);
        setIsFirestoreReady(true);
        const vCount = normalized.ventas?.length || 0;
        const pCount = normalized.produccion?.length || 0;
        const gCount = normalized.gastos?.length || 0;
        const msg = `Sincronización confirmada en Firestore: ${vCount} ventas, ${pCount} lotes y ${gCount} gastos.`;
        showToast('success', msg, 5000);
        return { success: true, message: msg };
      }
    } catch (err: any) {
      if (isTransientNetworkError(err)) setIsFirestoreReady(false);
      const errorMsg = `Error al sincronizar con Firestore: ${err?.message || 'Error de conexión'}`;
      showToast('error', errorMsg, 6000);
      return { success: false, message: errorMsg };
    } finally {
      setIsSyncing(false);
    }
  };

  const postponeAutoSync = () => {
    setAutoSyncWarning(null);
  };

  const dismissAutoSyncWarning = () => {
    setAutoSyncWarning(null);
  };

  const triggerManualAutoSyncTest = () => {
    syncWithCloud('pull');
  };

  return {
    accessStatus,
    accessDeniedReason,
    retryAccessCheck,
    isFirestoreReady,
    setIsFirestoreReady,
    hasServerRecetas,
    hasServerAlmacen,
    isSyncing,
    setIsSyncing,
    isOnline,
    lastCloudSync,
    pendingSyncOps,
    pendingQueueRef,
    updatePendingQueue,
    recordConfirmedCloudSync,
    autoSyncWarning,
    isAutoSyncEnabled,
    setIsAutoSyncEnabled,
    isCloudSyncModalOpen,
    setIsCloudSyncModalOpen,
    enqueueSyncOp,
    flushSyncQueueInternal,
    syncWithCloud,
    retryPendingSync,
    resolveSyncConflict,
    discardPendingOperation,
    postponeAutoSync,
    dismissAutoSyncWarning,
    triggerManualAutoSyncTest,
  };
}
