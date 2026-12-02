import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  analyzeImportDataset,
  appendBackupHistorySnapshot,
  buildOfficialExportEnvelope,
  computeDatasetFingerprint,
  createBackupSnapshot,
  generateUniqueId,
  ImportAnalysisResult,
  loadBackupHistory,
  SAFETY_BACKUP_STORAGE_KEY,
  verifyDatasetIntegrity,
} from '../lib/dataIntegrity';
import { replaceAllFirestoreData } from '../lib/firestoreStore';
import type { PendingSyncOperation } from '../lib/syncQueue';
import type {
  AppData,
  ImportTraceRecord,
  PuntoRestauracionSnapshot,
  RestorationAuditReport,
} from '../types';
import type {
  AccessStatus,
  LogAuditoriaFn,
  ShowToastFn,
  SyncToastType,
  UserRole,
} from './appContextTypes';
import { normalizeData, STORAGE_KEY } from './appDataNormalizer';

interface UseBackupActionsParams {
  userEmail?: string | null;
  currentUserRole: UserRole | null;
  accessStatus: AccessStatus;
  isFirestoreReady: boolean;
  dataRef: MutableRefObject<AppData>;
  setData: Dispatch<SetStateAction<AppData>>;
  setIsSyncing: Dispatch<SetStateAction<boolean>>;
  setIsFirestoreReady: Dispatch<SetStateAction<boolean>>;
  updatePendingQueue: (next: PendingSyncOperation[]) => void;
  recordConfirmedCloudSync: (date?: Date) => void;
  setSyncStatusMessage: (msg: { type: SyncToastType; text: string } | null) => void;
  showToast: ShowToastFn;
  logAuditoria: LogAuditoriaFn;
}

export function useBackupActions({
  userEmail,
  currentUserRole,
  accessStatus,
  isFirestoreReady,
  dataRef,
  setData,
  setIsSyncing,
  setIsFirestoreReady,
  updatePendingQueue,
  recordConfirmedCloudSync,
  setSyncStatusMessage,
  showToast,
  logAuditoria,
}: UseBackupActionsParams) {
  const [backupHistory, setBackupHistory] = useState<PuntoRestauracionSnapshot[]>(() =>
    loadBackupHistory()
  );
  const backupHistoryRef = useRef<PuntoRestauracionSnapshot[]>(backupHistory);
  backupHistoryRef.current = backupHistory;

  const recordBackupSnapshot = (
    targetData: AppData,
    motivo: string,
    source = 'Respaldo Local Dulcería TATAO'
  ): PuntoRestauracionSnapshot | null => {
    try {
      const snap = createBackupSnapshot(targetData, motivo, STORAGE_KEY, source);
      const updated = appendBackupHistorySnapshot(snap, 5);
      backupHistoryRef.current = updated;
      setBackupHistory(updated);
      return snap;
    } catch {
      return null;
    }
  };

  // Automatic periodic local backup snapshot when dataset fingerprint changes
  useEffect(() => {
    if (accessStatus !== 'authorized') return;

    const maybeCreateAutoSnapshot = () => {
      const current = dataRef.current;
      const hash = computeDatasetFingerprint(current);
      const latest = backupHistoryRef.current[0];
      if (!latest || latest.hashDatos !== hash) {
        recordBackupSnapshot(
          current,
          'Respaldo automático periódico',
          isFirestoreReady ? 'Auto-Respaldo (Firestore sincronizado)' : 'Auto-Respaldo (Caché local)'
        );
      }
    };

    const bootTimer = window.setTimeout(maybeCreateAutoSnapshot, 4000);
    const intervalId = window.setInterval(maybeCreateAutoSnapshot, 5 * 60 * 1000);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalId);
    };
  }, [accessStatus, isFirestoreReady]);

  // Exportar respaldo con metadatos de versión, fecha, origen y huella de integridad
  const exportBackup = () => {
    try {
      const sourceLabel = isFirestoreReady
        ? 'Firebase Firestore (Base Oficial)'
        : 'Caché Local Dulcería TATAO';
      const dump = buildOfficialExportEnvelope(dataRef.current, STORAGE_KEY, sourceLabel);
      recordBackupSnapshot(dataRef.current, 'Exportación manual JSON', sourceLabel);
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo-datos-tatao-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Error exportando respaldo', e);
    }
  };

  const createManualSnapshot = (): PuntoRestauracionSnapshot | null => {
    const sourceLabel = isFirestoreReady
      ? 'Punto manual (Firebase Firestore)'
      : 'Punto manual (Caché local)';
    const snap = recordBackupSnapshot(dataRef.current, 'Punto de respaldo manual', sourceLabel);
    if (snap) {
      showToast('success', 'Punto de respaldo guardado en el historial local.');
    }
    return snap;
  };

  // Pre-análisis de respaldo sin sobrescribir datos
  const analyzeBackup = (backupContent: string, fileName?: string): ImportAnalysisResult => {
    return analyzeImportDataset(backupContent, dataRef.current, fileName);
  };

  // Obtener el último punto de restauración automático previo a importación
  const getLatestSafetyBackup = (): PuntoRestauracionSnapshot | null => {
    try {
      const raw = localStorage.getItem(SAFETY_BACKUP_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PuntoRestauracionSnapshot;
      if (!parsed || typeof parsed !== 'object' || !parsed.snapshotJson) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  // Importar y aplicar respaldo tras validación estructural, respaldo automático previo, verificación posterior e informe detallado
  const importBackup = (
    backupContent: string,
    options?: { confirmed?: boolean; fileName?: string; source?: string }
  ): { ok: boolean; message: string; report?: RestorationAuditReport } => {
    try {
      if (userEmail && currentUserRole && currentUserRole !== 'Administrador') {
        return {
          ok: false,
          message: 'Solo los usuarios con rol Administrador pueden restaurar un respaldo completo.',
        };
      }

      const previousData = dataRef.current;
      const analysis = analyzeImportDataset(backupContent, previousData, options?.fileName);
      if (!analysis.ok || !analysis.parsedData) {
        return {
          ok: false,
          message: analysis.fatalErrors[0] || 'El archivo no contiene un formato de datos válido.',
        };
      }

      const hasChangesOrRisks =
        analysis.requiresExplicitConfirmation ||
        analysis.summaryDiff.totalAgregados > 0 ||
        analysis.summaryDiff.totalModificados > 0 ||
        analysis.summaryDiff.totalOmitidos > 0;

      if ((hasChangesOrRisks || !options?.confirmed) && !options?.confirmed) {
        return {
          ok: false,
          message:
            'Debes revisar el informe de cambios (agregados, modificados y omitidos) y confirmar explícitamente antes de sustituir los datos.',
        };
      }

      const normalized = normalizeData(analysis.parsedData);
      const integrityAfterNormalize = verifyDatasetIntegrity(normalized);
      if (!integrityAfterNormalize.valid) {
        return {
          ok: false,
          message: `El respaldo falló la verificación de integridad previa a aplicar: ${integrityAfterNormalize.errors[0]}`,
        };
      }

      // 1. Generar y guardar respaldo automático previo a la restauración con distinción local/externo
      const nowIso = new Date().toISOString();
      const backupSourceType =
        options?.source || (options?.fileName ? 'Respaldo externo (Archivo JSON)' : 'Respaldo local / Historial');
      const previousEnvelope = buildOfficialExportEnvelope(
        previousData,
        STORAGE_KEY,
        `Respaldo Automático Pre-Restauración (${backupSourceType}) Dulcería TATAO`
      );
      const snapshotJson = JSON.stringify(previousEnvelope, null, 2);
      const safetySnapshot: PuntoRestauracionSnapshot = {
        id: generateUniqueId('rest-prev'),
        fecha: nowIso,
        motivo: `Respaldo automático previo a importar desde ${backupSourceType} ("${options?.fileName || 'datos'} ")`,
        version: previousData.meta?.datosVersion || 'Oficial',
        hashDatos: computeDatasetFingerprint(previousData),
        resumen: {
          ventas: previousData.ventas.length,
          produccion: previousData.produccion.length,
          gastos: previousData.gastos.length,
          almacen: previousData.almacen.length,
          recetas: (previousData.recetas || []).length,
          repartos: previousData.repartos.length,
        },
        snapshotJson,
      };

      let priorBackupConfirmed = false;
      try {
        localStorage.setItem(SAFETY_BACKUP_STORAGE_KEY, JSON.stringify(safetySnapshot));
        const updatedHistory = appendBackupHistorySnapshot(safetySnapshot, 5);
        backupHistoryRef.current = updatedHistory;
        setBackupHistory(updatedHistory);
        priorBackupConfirmed = true;
      } catch (e) {
        console.error('Error guardando punto de restauración automático en almacenamiento local', e);
        priorBackupConfirmed = false;
      }

      if (!priorBackupConfirmed) {
        return {
          ok: false,
          message:
            'Error crítico: No se pudo confirmar la creación del respaldo previo del estado anterior en el almacenamiento local. Se aborta la restauración destructiva para prevenir pérdida de datos.',
        };
      }

      const versionTag =
        analysis.metadata.version && analysis.metadata.version !== 'Sin versión'
          ? analysis.metadata.version
          : `imp-${nowIso.slice(0, 10)}`;
      const existingHistory = Array.isArray(previousData.meta?.historialImportaciones)
        ? previousData.meta.historialImportaciones
        : [];
      const finalHash = computeDatasetFingerprint(normalized);
      const traceEntry: ImportTraceRecord = {
        id: generateUniqueId('imp'),
        fecha: nowIso,
        version: versionTag,
        origen: options?.source || analysis.metadata.source || 'Respaldo JSON',
        archivo: options?.fileName,
        hashDatos: finalHash,
        usuario: userEmail?.trim().toLowerCase() || 'local',
        resumen: {
          ventas: normalized.ventas.length,
          produccion: normalized.produccion.length,
          gastos: normalized.gastos.length,
          almacen: normalized.almacen.length,
          recetas: (normalized.recetas || []).length,
          repartos: normalized.repartos.length,
        },
        advertencias: analysis.warnings.length > 0 ? analysis.warnings.slice(0, 5) : undefined,
      };

      const tracedData: AppData = {
        ...normalized,
        meta: {
          ...normalized.meta,
          datosVersion: versionTag,
          ultimaActualizacion: nowIso,
          fuenteOficial: 'Firebase Firestore (Importación Verificada)',
          historialImportaciones: [traceEntry, ...existingHistory].slice(0, 20),
        },
      };

      // 2. Verificación posterior a la restauración sobre el dataset final construido
      const postVerification = verifyDatasetIntegrity(tracedData);
      if (!postVerification.valid) {
        return {
          ok: false,
          message: `La verificación posterior a la restauración detectó inconsistencias críticas: ${postVerification.errors[0]}. Los datos actuales NO fueron modificados.`,
        };
      }

      const totalRegistrosPost =
        tracedData.ventas.length +
        tracedData.produccion.length +
        tracedData.gastos.length +
        tracedData.almacen.length +
        tracedData.repartos.length +
        tracedData.clientes.length +
        (tracedData.facturas || []).length +
        (tracedData.recetas || []).length +
        tracedData.productos.length +
        (tracedData.justificaciones || []).length;

      const auditReport: RestorationAuditReport = {
        timestamp: nowIso,
        archivo: options?.fileName,
        versionEntrante: versionTag,
        versionAnterior: analysis.versionComparison.activaVersion,
        respaldoPrevioId: safetySnapshot.id,
        respaldoPrevioJson: snapshotJson,
        verificacionPostRestauracion: {
          valida: postVerification.valid,
          errores: postVerification.errors,
          totalRegistros: totalRegistrosPost,
          hashDatos: finalHash,
        },
        desgloseColecciones: analysis.detailedDiff,
        resumenTotales: {
          totalAgregados: analysis.summaryDiff.totalAgregados,
          totalModificados: analysis.summaryDiff.totalModificados,
          totalOmitidos: analysis.summaryDiff.totalOmitidos,
        },
      };

      setData(tracedData);
      dataRef.current = tracedData;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tracedData));
      } catch (e) {
        console.error('Error guardando en localStorage', e);
      }

      logAuditoria(
        'Modificación',
        'Respaldos',
        `Restauración de respaldo: ${options?.fileName || versionTag}`,
        `+${auditReport.resumenTotales.totalAgregados} agregados, ~${auditReport.resumenTotales.totalModificados} modificados, -${auditReport.resumenTotales.totalOmitidos} omitidos | Respaldo previo: ${safetySnapshot.id}`
      );

      if (userEmail) {
        setIsSyncing(true);
        const normalizedUserEmail = userEmail.trim().toLowerCase();
        replaceAllFirestoreData(tracedData, normalizedUserEmail)
          .then(() => {
            const now = new Date();
            updatePendingQueue([]);
            recordConfirmedCloudSync(now);
            setIsFirestoreReady(true);

            showToast('success', 'Respaldo verificado, importado y trazado en Firebase Firestore.');
          })
          .catch((err) => {
            console.error('Error syncing imported backup to Firestore:', err);
            setIsFirestoreReady(false);
            setSyncStatusMessage({
              type: 'error',
              text: 'Respaldo restaurado únicamente en memoria local: falló la confirmación en Firebase Firestore. Usa "Subir a Firestore" o "Revertir".',
            });
            showToast(
              'error',
              'Respaldo cargado solo en local: falló la subida a Firestore. Verifica tu conexión y pulsa "Subir a Firestore".',
              8000
            );
          })
          .finally(() => setIsSyncing(false));
      }

      return {
        ok: true,
        message: `[1. Validación: OK] [2. Respaldo previo confirmado: ${safetySnapshot.id}] [3. Importación local: OK] [4. Sincronización Firestore: ${userEmail ? 'En curso / Sincronizado' : 'Modo local'}] [5. Confirmación final: Exitosa]`,
        report: auditReport,
      };
    } catch (e) {
      console.error('Error importando respaldo', e);
      return { ok: false, message: 'Error procesando el archivo de respaldo.' };
    }
  };

  // Revertir al último respaldo automático creado antes de una restauración
  const restoreSafetyBackup = (): { ok: boolean; message: string; report?: RestorationAuditReport } => {
    const safety = getLatestSafetyBackup();
    if (!safety) {
      return {
        ok: false,
        message: 'No se encontró ningún respaldo automático previo para revertir.',
      };
    }
    return importBackup(safety.snapshotJson, {
      confirmed: true,
      fileName: `reversion-previa-${safety.fecha.slice(0, 10)}.json`,
      source: `Reversión a punto automático (${safety.id})`,
    });
  };

  const restoreSnapshotById = (
    snapshotId: string
  ): { ok: boolean; message: string; report?: RestorationAuditReport } => {
    const target = backupHistoryRef.current.find((b) => b.id === snapshotId);
    if (!target) {
      return {
        ok: false,
        message: 'No se encontró el punto de respaldo seleccionado en el historial.',
      };
    }
    return importBackup(target.snapshotJson, {
      confirmed: true,
      fileName: `respaldo-${target.fecha.slice(0, 10)}.json`,
      source: `Historial de respaldos (${target.motivo})`,
    });
  };

  return {
    backupHistory,
    exportBackup,
    createManualSnapshot,
    analyzeBackup,
    getLatestSafetyBackup,
    importBackup,
    restoreSafetyBackup,
    restoreSnapshotById,
  };
}
