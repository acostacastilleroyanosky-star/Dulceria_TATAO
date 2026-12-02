import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { requireAuth, requireRole, AuthRequest } from './src/middleware/auth.ts';
import { adminDb } from './src/lib/firebase-admin.ts';
import { FieldValue } from 'firebase-admin/firestore';
import {
  createRateLimiter,
  validateAuditLogPayload,
  validateReportRequestPayload,
} from './src/lib/serverValidation.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

export const reportRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000, // 10 minutos
  maxRequests: 20,
});

export const auditRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutos
  maxRequests: 120,
});

function enforceRateLimit(
  limiter: ReturnType<typeof createRateLimiter>,
  scopeLabel: string
) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const key = req.userEmail || req.ip || 'unknown';
    const result = limiter.consume(`${scopeLabel}:${key}`);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return res.status(429).json({
        error: `Demasiadas solicitudes en ${scopeLabel}. Intenta nuevamente en ${result.retryAfterSeconds} segundos.`,
      });
    }
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    next();
  };
}

app.use(express.json({ limit: '2mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Healthcheck endpoint (official storage: Firebase Firestore)
app.get('/api/health', async (_req, res) => {
  res.json({
    status: 'ok',
    storage: 'firebase-firestore',
    timestamp: new Date().toISOString(),
  });
});

// User session role verification & permission inspection
app.get(
  '/api/auth/me',
  requireAuth,
  requireRole(['Administrador', 'Operador', 'Lector']),
  async (req: AuthRequest, res) => {
    res.json({
      email: req.userEmail,
      rol: req.userRole,
      permisos: {
        puedeAdministrarUsuarios: req.userRole === 'Administrador',
        puedeConfigurarParametros: req.userRole === 'Administrador',
        puedeRegistrarOperaciones: req.userRole === 'Administrador' || req.userRole === 'Operador',
        puedeModificarOperaciones: req.userRole === 'Administrador' || req.userRole === 'Operador',
        puedeConsultarBalances: true,
      },
      timestamp: new Date().toISOString(),
    });
  }
);

// Client-side financial and security audit event logging on server (persisted to Firestore)
app.post(
  '/api/audit/log',
  requireAuth,
  requireRole(['Administrador', 'Operador', 'Lector']),
  enforceRateLimit(auditRateLimiter, 'auditoría'),
  async (req: AuthRequest, res) => {
    const validated = validateAuditLogPayload(req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: validated.error });
    }

    const { accion, modulo, descripcion, detalles } = validated;
    const auditId = `aud_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    let persisted = true;
    try {
      await adminDb.collection('auditoria').doc(auditId).set({
        id: auditId,
        usuarioEmail: req.userEmail,
        usuarioRol: req.userRole,
        accion,
        modulo,
        descripcion,
        detalles: detalles || null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } catch (err) {
      persisted = false;
      console.error('Error persisting audit log to Firestore:', err);
    }

    console.log(
      `[AUDITORIA ACCION] ${new Date().toISOString()} | Usuario: ${req.userEmail} (${req.userRole}) | Módulo: ${modulo} | Acción: ${accion} | ${descripcion}${detalles ? ` | ${detalles}` : ''}`
    );

    res.json({ ok: true, auditId, persisted, receivedAt: new Date().toISOString() });
  }
);

// Admin-only endpoint to query audit history from Firestore
app.get(
  '/api/audit/list',
  requireAuth,
  requireRole(['Administrador']),
  async (_req: AuthRequest, res) => {
    try {
      const snapshot = await adminDb.collection('auditoria').orderBy('updatedAt', 'desc').limit(200).get();
      const logs = snapshot.docs.map((doc) => doc.data());
      res.json({ ok: true, logs });
    } catch (err) {
      console.error('Error fetching audit list from Firestore:', err);
      res.status(500).json({ error: 'No se pudo obtener el historial de auditoría.' });
    }
  }
);

// Generate structured AI reports & WhatsApp messages using Gemini (requires authenticated authorized user)
app.post(
  '/api/reports/generate',
  requireAuth,
  requireRole(['Administrador', 'Operador', 'Lector']),
  enforceRateLimit(reportRateLimiter, 'generación de reportes IA'),
  async (req: AuthRequest, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({
          error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets para generar reportes con IA.',
        });
      }

      const validatedBody = validateReportRequestPayload(req.body);
      if (!validatedBody.ok) {
        return res.status(400).json({ error: validatedBody.error });
      }

      const { prompt, filtros, contextData } = validatedBody;

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = [
        'Eres el analista contable y asistente de reportes de "Dulcería TATAO".',
        'Responde siempre en español claro, profesional y amigable.',
        'Reglas estrictas de formato y cálculo:',
        '1. Usa ÚNICAMENTE los datos reales provistos en el JSON de contexto. Nunca inventes ventas, productos, fechas ni clientes.',
        '2. Cuando el usuario indique un cliente, fecha específica o intervalo de fechas (en el texto o en filtros), filtra exactamente por esas fechas (formato almacenado YYYY-MM-DD, mostrado como dd/mm/aaaa) y suma con exactitud las cantidades e importes de cada línea.',
        '3. Formatea todos los importes numéricos con separador de miles por coma y exactamente dos decimales (ej. 12,450.00). NUNCA uses símbolos de moneda como $, CUP, USD ni EUR.',
        '4. Si el usuario pide un mensaje para WhatsApp (por ejemplo para cobrar o mostrar compras a un cliente), genera en "mensajeWhatsapp" un mensaje listo para copiar o enviar: usa *negritas* de WhatsApp, viñetas claras con cantidades, precio unitario (si aplica), importe por producto o vale, y un *TOTAL A PAGAR* destacado.',
        '5. Excluye el producto "Masas" de reportes comerciales/ventas salvo que el usuario pida explícitamente datos de producción o de Masas.',
        '6. En "columnas", "filas" y "filaTotal", construye una tabla limpia y consistente donde todas las filas tengan exactamente la misma cantidad de elementos que "columnas". Si no hay registros coincidentes, indícalo claramente en "resumenEjecutivo" y "mensajeWhatsapp" y devuelve filas vacías.',
      ].join('\n');

      const userContent = JSON.stringify({
        solicitudUsuario: prompt,
        filtrosOpcionales: filtros,
        datosSistema: contextData,
      });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: userContent,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            titulo: {
              type: Type.STRING,
              description: 'Título del reporte generado.',
            },
            subtituloPeriodo: {
              type: Type.STRING,
              description: 'Fecha, intervalo de fechas y cliente o alcance del reporte.',
            },
            destinatarioNombre: {
              type: Type.STRING,
              description: 'Nombre del cliente destinatario si aplica (ej. Carlos), o cadena vacía.',
            },
            resumenEjecutivo: {
              type: Type.STRING,
              description: 'Resumen claro de los resultados principales del reporte.',
            },
            columnas: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Encabezados de la tabla del reporte.',
            },
            filas: {
              type: Type.ARRAY,
              items: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              description: 'Filas de la tabla del reporte.',
            },
            filaTotal: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Fila final de totales alineada con columnas, o arreglo vacío.',
            },
            mensajeWhatsapp: {
              type: Type.STRING,
              description: 'Mensaje formateado para WhatsApp listo para enviar al destinatario.',
            },
            notas: {
              type: Type.STRING,
              description: 'Notas o aclaraciones relevantes (o cadena vacía).',
            },
          },
          required: [
            'titulo',
            'subtituloPeriodo',
            'destinatarioNombre',
            'resumenEjecutivo',
            'columnas',
            'filas',
            'filaTotal',
            'mensajeWhatsapp',
            'notas',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return res.status(502).json({ error: 'La IA devolvió una respuesta vacía.' });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({ error: 'La IA devolvió un formato JSON inválido.' });
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return res.status(502).json({ error: 'La IA devolvió una estructura de reporte inesperada.' });
    }

    res.json({ report: parsed });
  } catch (error: any) {
    console.error('Error generating AI report:', error);
    const msg = String(error?.message || '');
    const status = error?.status || error?.statusCode;

    if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
      return res.status(403).json({
        error: 'La clave GEMINI_API_KEY no es válida o no tiene permisos. Verifica la configuración en Settings > Secrets.',
      });
    }
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        error: 'Se alcanzó el límite temporal de solicitudes a la IA. Intenta nuevamente en unos segundos.',
      });
    }
    res.status(500).json({ error: 'Error al generar el reporte con IA.' });
  }
});

// Safe API error handler (never leaks stack traces or malformed JSON internals)
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api')) {
    return next(err);
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La solicitud excede el tamaño máximo permitido (2 MB).' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Cuerpo JSON malformado en la solicitud.' });
  }
  console.error('Unhandled API error:', err);
  return res.status(500).json({ error: 'Error interno del servidor.' });
});

// Vite dev server integration vs Production static serving
export async function setupServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const listenPort = Number(PORT) || 3000;
  app.listen(listenPort, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${listenPort} in ${isProd ? 'production' : 'development'} mode`);
  });
}

if (process.env.TATAO_SKIP_SERVER_LISTEN !== '1') {
  setupServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
