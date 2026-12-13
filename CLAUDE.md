# CLAUDE.md — Planificador ISI 2023 (UTN FRBA)

App web personal (sin backend) para planificar la carrera Ingeniería en Sistemas de Información, plan 2023, UTN FRBA.

## Stack y comandos
- Vite + React + TypeScript (strict). Tests con Vitest.
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run build`
- Deploy: GitHub Pages vía GitHub Actions (`base: '/planificador-utn/'` en `vite.config.ts`).

## Estructura
- `src/data/plan-2023.json`: datos del plan. **Única fuente de verdad** de materias, horas y correlativas.
- `src/domain/`: lógica pura (tipos, plan, correlatividades, combinador de horarios, planificador). Sin React, sin DOM, sin `localStorage`. Cada módulo con su `*.test.ts` al lado.
- `src/ui/`: componentes React. `AppContext.tsx` tiene el estado del usuario, la selección y los derivados (memo). La UI llama a `domain/`, nunca al revés.
- `src/lib/storage.ts`: `localStorage`, exportar/importar JSON (valida con `validarEstado`) y tema.
- URL: `#pestana/idSeleccionado`.
- `src/data/horarios-2026.json`: referencia de sedes/turnos/días 2026, generado por `scripts/horarios_frba.py` a partir de los PDF de `docs/horarios 2026/` (lee los casilleros pintados de la grilla). `src/data/horarios-2023.json` (de `scripts/horarios_2023.py`) se muestra solo para materias que no figuran en 2026. No editar a mano ninguno de los dos. Solo se asignan materias con el mismo nombre (o abreviatura evidente); no inventar equivalencias plan 2008 → 2023.
- Combinador (`domain/horarios.ts`): horas en minutos desde 00:00, días `lu…sa`. `domain/comisionesFRBA.ts` convierte las filas de `horarios-2026.json` en comisiones (`origen: 'FRBA 2026'`) con la tabla de módulos `HORAS_MODULO` (Horas cátedra CL2026 de FRBA); se precargan al elegir una materia sin comisiones. Filtros: `opciones.turnos` y `opciones.sedes` (vacío = todos). Lo que carga el usuario (materias, comisiones, bloqueos, opciones, favoritas) va en `EstadoUsuario.horarios` y se valida con `validarHorarios`; así entra en el export/import. Sedes: `Medrano | Campus | Medrano/Campus | Virtual` (Medrano/Campus no cuenta para cambios de sede).
- Planificador (`domain/planificador.ts`): línea de tiempo con `orden = año × 5 + k` (k: 0 feb, 1 1C, 2 jul, 3 2C, 4 dic). Escenarios en `EstadoUsuario.planificador`, validados con `planificador-validacion.ts` (separado para evitar el ciclo con `estado.ts`). `proyectar` aplica cursadas y finales en orden cronológico; un final sin regularidad previa no aprueba nada. Las anuales empiezan en 1C. La PPS no suma carga ni final. `aprobacionDirecta` (en `plan-2023.json`) guarda la cita del programa que prevé promoción; si falta, la materia lleva final. Solo esas se pueden planificar con `promocion`. `ubicacionCursada`/`ubicacionFinal` deciden dónde se puede soltar algo en la UI.
- `docs/`: PDFs fuente locales (programas, horarios). **No se versionan** (están en `.gitignore`).

## Convenciones de datos
- Ids de materias: slugs cortos en minúscula (`am1`, `dsi`, `pf`); electivas `el-<slug>`; espacios electivos `electiva-<año>-<n>`.
- `anioFRBA` (página de FRBA) se usa para todas las vistas; `nivelOrdenanza` (PDF de correlativas) se guarda solo como referencia.
- `numero` = número de orden del PDF de correlativas / Ordenanza 1877. Las correlativas se guardan como ids, no números.
- Horas = horas cátedra. `horasSemanales` es la carga semanal mientras se cursa (anual = 32 semanas, cuatrimestral = 16) y debe cumplir `horasSemanales × semanas = horasTotales` (lo chequea `validarPlan`).
- `duracion`: `anual | 1C | 2C | C`, donde `C` = cuatrimestral que puede ir en cualquiera de los dos cuatrimestres. La primera entrada de `modalidades` es la modalidad por defecto; las básicas tienen dos (cuatrimestral y anual).
- Las vistas Plan y Mapa agrupan **por año**, sin dividir en cuatrimestres. La modalidad (cuatrimestral o anual, para las básicas que admiten ambas) y el cuatrimestre se eligen **al planificar** (etapa 5, por escenario); no se guardan en el estado del usuario.
- Correlativas "cursadas" = regularizadas (o aprobadas); "aprobadas" = final aprobado.
- **Para rendir** un final se exigen aprobadas *todas* las correlativas (ambas columnas), salvo bloques `rendir.literal: true` (PPS: se acredita con los requisitos de inscripción a PF).
- Proyecto Final (`todasLasPrevias`): exige aprobadas todas las obligatorias y espacios electivos, excepto la PPS.
- La regularidad **no vence** (Ord. 1549, ap. 7.1.2). Se guarda `fechaFirma` sin calcular vencimientos.
- Estados: `pendiente < cursando < regular < aprobada | aprobacionDirecta` (niveles 0–3 en `domain/estado.ts`).
- Espacios electivos: la electiva que ocupa cada espacio sale de `electivasAsignadas` y, si está vacío, se completa automáticamente (`asignacionElectivas`).
- Las funciones de `domain/` reciben `(plan, estadoUsuario, ...)` y no mutan nada: el planificador las reusa con estados proyectados.
- No inventar materias, horas ni correlatividades. Si falta un dato, marcarlo en `aConfirmar` y preguntar.
- Cambios en el JSON: correr `npm test` (incluye `validarPlan`).

## Estilo
- Interfaz y textos en español rioplatense. Nombres de dominio en español (`materia`, `correlativas`, `cuatrimestre`).
- Mobile-first, responsive y con modo oscuro: variables CSS en `styles.css`, `prefers-color-scheme` + override con `data-tema` en `<html>`. Panel de detalle lateral en escritorio y hoja inferior bajo 900px.
- Colores por año: clases `.a1`…`.a5` definen `--y`.
- Sin dependencias pesadas de UI: CSS propio.
- Commits: uno por etapa, mensaje en español.
