import { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export type AppUserRole = 'Administrador' | 'Operador' | 'Lector';

export const PRIMARY_ADMIN_EMAIL = 'acostacastilleroyanosky@gmail.com';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  userEmail?: string;
  userRole?: AppUserRole;
  authToken?: string;
}

function emailToKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No autorizado: falta el token de autenticación.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'No autorizado: token vacío.' });
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    if (!decodedToken.email || decodedToken.email_verified !== true) {
      return res.status(403).json({
        error: 'Acceso denegado: la cuenta debe tener un correo electrónico verificado.',
      });
    }
    req.user = decodedToken;
    req.userEmail = decodedToken.email.trim().toLowerCase();
    req.authToken = token;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'No autorizado: token inválido o expirado.' });
  }
};

/**
 * Resolves the authorized user role directly from Firebase Firestore (`email_roles/{emailKey}`)
 * using the caller's own verified Firebase ID token (governed by firestore.rules).
 */
export async function resolveAuthorizedUserRole(
  email: string,
  authToken?: string
): Promise<AppUserRole | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail === PRIMARY_ADMIN_EMAIL) {
    return 'Administrador';
  }

  if (!authToken) {
    return null;
  }

  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const docKey = emailToKey(cleanEmail);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/email_roles/${encodeURIComponent(
    docKey
  )}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${authToken}`,
      },
      signal: controller.signal,
    });

    if (res.status === 404 || res.status === 403) {
      return null;
    }
    if (!res.ok) {
      throw new Error(`Firestore role lookup failed with HTTP ${res.status}`);
    }

    const body = (await res.json()) as {
      fields?: {
        activo?: { booleanValue?: boolean };
        rol?: { stringValue?: string };
      };
    };

    if (body.fields?.activo?.booleanValue !== true) {
      return null;
    }

    const rol = body.fields?.rol?.stringValue;
    if (rol === 'Administrador' || rol === 'Operador' || rol === 'Lector') {
      return rol;
    }
    return null;
  } catch (error) {
    console.error('Error resolving user role from Firestore:', error);
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export const requireRole = (allowedRoles: AppUserRole[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.userEmail) {
      return res.status(401).json({ error: 'No autorizado: sesión no verificada.' });
    }

    try {
      const role = await resolveAuthorizedUserRole(req.userEmail, req.authToken);
      if (!role) {
        console.warn(`[AUDITORIA SERVIDOR - ACCESO DENEGADO] ${new Date().toISOString()} | Usuario: ${req.userEmail} | Ruta: ${req.method} ${req.originalUrl} | Causa: Cuenta inactiva o no registrada en email_roles`);
        return res.status(403).json({
          error: 'Acceso denegado: tu cuenta no está autorizada o se encuentra inactiva.',
        });
      }

      if (!allowedRoles.includes(role)) {
        console.warn(`[AUDITORIA SERVIDOR - PERMISOS INSUFICIENTES] ${new Date().toISOString()} | Usuario: ${req.userEmail} | Rol detectado: ${role} | Roles permitidos: ${allowedRoles.join(', ')} | Ruta: ${req.method} ${req.originalUrl}`);
        return res.status(403).json({
          error: 'Permisos insuficientes para ejecutar esta operación.',
        });
      }

      req.userRole = role;
      console.log(`[AUDITORIA SERVIDOR - ACCESO AUTORIZADO] ${new Date().toISOString()} | Usuario: ${req.userEmail} | Rol: ${role} | Ruta: ${req.method} ${req.originalUrl}`);
      next();
    } catch {
      console.error(`[AUDITORIA SERVIDOR - ERROR VERIFICACION] ${new Date().toISOString()} | Usuario: ${req.userEmail} | Ruta: ${req.method} ${req.originalUrl}`);
      return res.status(500).json({
        error: 'No se pudieron verificar los permisos del usuario en el servidor.',
      });
    }
  };
};
