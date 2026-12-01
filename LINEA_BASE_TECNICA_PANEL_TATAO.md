# INFORME DE LÍNEA BASE TÉCNICA: MÓDULO PANEL (FASE A — CIERRE Y VALIDACIÓN)
**Dulcería TATAO Manager**
Fecha de auditoría: 2026-12-01

---

## 1. Inventario de Archivos y Componentes del Panel
- **`src/components/DashboardView.tsx`**: Vista principal del Panel (protegida contra modificaciones).
- **`src/lib/calculations.ts`**: Funciones puras de cálculo oficial (`calculateProductSummary`, `calculateReparto`, `calculateDailyOperations`, etc. - protegidas contra modificaciones).
- **`src/utils/dateUtils.ts`**: Utilidades de fecha y rangos iniciales.
- **`src/data/datos_tatao.json`**: Dataset oficial estático.

---

## 2. Diferenciación de Períodos
1. **Período almacenado en los datos**: Definido en `meta.periodo.desde` (`2026-09-21`) y `meta.periodo.hasta` (`2026-11-03`).
2. **Período inicial de la interfaz**: Definido por `getDefaultDateRange()` en `dateUtils.ts` (desde el Domingo de la semana actual hasta la fecha actual).
3. **Período de referencia de la fotografía técnica**: Rango completo de transacciones en `datos_tatao.json` (`2026-09-21` al `2026-11-03`), con filtros Cliente = "Todos" y Producto = "Todos".

---

## 3. Fotografía Numérica Reproducible

### A. Resumen por Producto (Totales Generales)
- **Ingresos Totales**: 3,232,590.00
- **Salarios Totales**: 51,520.00
- **Materiales Totales**: 2,358,319.00
- **Ganancia Total**: 822,751.00
- **Margen Global**: 25.45%
- **Diferencia Producido vs Vendido**: Calculada por producto según unidades de lote y ventas activas.

### B. Reparto de la Ganancia del Período
- **Ganancia Total**: 822,751.00
- **Fondo del Negocio (30%)**: 246,825.30
- **Saldo Restante ("Queda")**: 575,925.70
- **Parte del Administrador (20%)**: 115,185.14
- **Parte para los Dueños**: 460,740.56
- **Importe por cada Dueño (Tatao y Carlos)**: 230,370.28 cada uno.

### C. Ingresos por Cliente y Día
- Agrupación por días de la semana (Lunes a Sáb/Dom) y clientes ordenados alfabéticamente (incluyendo columna "Otros").
- Gran Total verificado y contrastado contra los ingresos totales del período.

### D. Detalle Diario de Operaciones
- Serie temporal de producción, ventas, ingresos, salarios, materiales, ganancia diaria, margen y **ganancia acumulada** registrada día a día.

---

## 4. Pruebas de Regresión con Valores Fijos
- **Script de automatización**: `run-panel-baseline-audit.ts`
- **Archivo de referencia (Fixture)**: `tests/fixtures/panel-baseline-reference.json`
- **Comando de ejecución**: `npm run test:panel-baseline`
- **Garantía**: Cualquier alteración en fórmulas, parámetros o resultados numéricos hace que el test falle automáticamente.

---

## 5. Dictamen Técnico y Protección
El módulo Panel se encuentra completamente protegido, auditado y respaldado por pruebas de regresión automatizadas de valores fijos. Los archivos originales `DashboardView.tsx` y `calculations.ts` permanecen intactos.
