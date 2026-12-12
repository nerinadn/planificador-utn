# CLAUDE.md — Planificador ISI 2023 (UTN FRBA)

App web personal (sin backend) para planificar la carrera Ingeniería en Sistemas de Información, plan 2023, UTN FRBA.

## Stack y comandos
- Vite + React + TypeScript (strict). Tests con Vitest.
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run build`
- Deploy: GitHub Pages vía GitHub Actions (`base: '/planificador-utn/'` en `vite.config.ts`).

## Estructura
- `src/data/plan-2023.json`: datos del plan. **Única fuente de verdad** de materias, horas y correlativas.
- `src/domain/`: lógica pura (tipos, plan, correlatividades, combinador de horarios, planificador). Sin React, sin DOM, sin `localStorage`. Cada módulo con su `*.test.ts` al lado.
- `src/` (resto): UI en React. La UI llama a `domain/`, nunca al revés.
- `docs/materias/`: PDFs fuente locales. **No se versionan** (están en `.gitignore`).

## Convenciones de datos
- Ids de materias: slugs cortos en minúscula (`am1`, `dsi`, `pf`); electivas `el-<slug>`; espacios electivos `electiva-<año>-<n>`.
- `anioFRBA` (página de FRBA) se usa para todas las vistas; `nivelOrdenanza` (PDF de correlativas) se guarda solo como referencia.
- `numero` = número de orden del PDF de correlativas / Ordenanza 1877. Las correlativas se guardan como ids, no números.
- Horas = horas cátedra. `horasSemanales` es la carga semanal mientras se cursa (anual = 32 semanas, cuatrimestral = 16) y debe cumplir `horasSemanales × semanas = horasTotales` (lo chequea `validarPlan`).
- `duracion`: `anual | 1C | 2C | C`, donde `C` = cuatrimestral que puede ir en cualquiera de los dos cuatrimestres. La primera entrada de `modalidades` es la modalidad por defecto; las básicas tienen dos (cuatrimestral y anual).
- Correlativas "cursadas" = regularizadas (o aprobadas); "aprobadas" = final aprobado.
- No inventar materias, horas ni correlatividades. Si falta un dato, marcarlo en `aConfirmar` y preguntar.
- Cambios en el JSON: correr `npm test` (incluye `validarPlan`).

## Estilo
- Interfaz y textos en español rioplatense. Nombres de dominio en español (`materia`, `correlativas`, `cuatrimestre`).
- Mobile-first, responsive y con modo oscuro (`prefers-color-scheme`, con variables CSS en `styles.css`).
- Sin dependencias pesadas de UI: CSS propio.
- Commits: uno por etapa, mensaje en español.
