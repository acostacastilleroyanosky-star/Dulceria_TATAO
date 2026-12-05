import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve('dist');
const ALLOWED_EMAIL = 'acostacastilleroyanosky@gmail.com';
const TEXT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.css',
  '.html',
  '.json',
  '.txt',
  '.svg',
  '.map',
  '.webmanifest',
]);

interface Finding {
  file: string;
  detail: string;
}

function walkFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function runPrivacyAudit() {
  if (!fs.existsSync(DIST_DIR)) {
    console.log('ℹ️  dist/ no existe; ejecutando `npm run build`...');
    execSync('npm run build', { stdio: 'inherit' });
  }

  const failures: Finding[] = [];
  const warnings: Finding[] = [];

  // (4) Verificar que no exista dist/assets/aistudio
  const aistudioDir = path.join(DIST_DIR, 'assets', 'aistudio');
  if (fs.existsSync(aistudioDir)) {
    failures.push({
      file: 'dist/assets/aistudio',
      detail: 'Existe el directorio público dist/assets/aistudio (capturas/adjuntos del chat)',
    });
  }

  const files = walkFiles(DIST_DIR);

  const phoneRegex = /\+53[\s-]?\d{8}(?!\d)/g;
  const emailRegex = /[a-zA-Z0-9._%+-]+@(?:gmail|hotmail|outlook|yahoo|nauta)\.[a-zA-Z]{2,}/gi;
  const elevenDigitsRegex = /(?<!\d)\d{11}(?!\d)/g;

  for (const fullPath of files) {
    const relPath = path.relative(process.cwd(), fullPath);
    const fileName = path.basename(fullPath);

    // (3) Ningún archivo cuyo nombre empiece por baseline-data
    if (fileName.startsWith('baseline-data')) {
      failures.push({
        file: relPath,
        detail: `Chunk prohibido detectado (${fileName})`,
      });
    }

    const ext = path.extname(fullPath).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;

    const content = fs.readFileSync(fullPath, 'utf8');

    // (1) Teléfonos +53 seguidos de 8 dígitos
    const phoneMatches = Array.from(new Set(content.match(phoneRegex) || []));
    for (const match of phoneMatches) {
      failures.push({
        file: relPath,
        detail: `Teléfono con formato +53 detectado: "${match}"`,
      });
    }

    // (2) Correos de gmail, hotmail, outlook, yahoo o nauta distintos de acostacastilleroyanosky@gmail.com
    const emailMatches = Array.from(
      new Set((content.match(emailRegex) || []).map((m) => m.toLowerCase()))
    );
    for (const email of emailMatches) {
      if (email !== ALLOWED_EMAIL) {
        failures.push({
          file: relPath,
          detail: `Correo personal/sensible no permitido en el bundle: "${email}"`,
        });
      }
    }

    // Aviso (sin fallar) si aparecen números de 11 dígitos
    const elevenMatches = Array.from(new Set(content.match(elevenDigitsRegex) || []));
    for (const num of elevenMatches) {
      warnings.push({
        file: relPath,
        detail: `Número de 11 dígitos encontrado (posible CI o identificador): "${num}"`,
      });
    }
  }

  if (warnings.length > 0) {
    console.warn(`\n⚠️  AVISOS DE PRIVACIDAD (${warnings.length}) — no detienen la prueba:`);
    for (const w of warnings) {
      console.warn(`  - [${w.file}] ${w.detail}`);
    }
  }

  if (failures.length > 0) {
    console.error(`\n❌ AUDITORÍA DE PRIVACIDAD FALLIDA (${failures.length} hallazgo(s)):`);
    for (const f of failures) {
      console.error(`  - [${f.file}] ${f.detail}`);
    }
    process.exit(1);
  }

  console.log(
    `\n✅ AUDITORÍA DE PRIVACIDAD APROBADA (${files.length} archivos revisados en dist/, 0 hallazgos críticos, ${warnings.length} aviso(s)).`
  );
}

runPrivacyAudit();
