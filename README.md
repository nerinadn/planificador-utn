# Planificador ISI 2023 · UTN FRBA

Organizador de horarios y planificador de cursada para **Ingeniería en Sistemas de Información, plan 2023 (Ordenanza 1877), UTN FRBA**. Uso personal, corre íntegramente en el navegador (sin backend).

> Estado: en desarrollo por etapas. Listas: datos del plan, lógica de correlatividades, UI del plan, mapa de correlativas y combinador de horarios.

## Cómo se usa
- **Plan**: materias por año, cada una marcada como anual, cuatrimestral o "cuatrimestral o anual". Tocá una materia para cargar su estado (pendiente, cursando, regular con fecha de firma, aprobada o aprobación directa con nota y fecha) o elegir la electiva de cada espacio. La modalidad y el cuatrimestre se eligen al planificar.
- **Mapa**: una fila por año, al estilo de [correlativas-itba](https://github.com/Secreto31126/correlativas-itba). Al pasar el mouse o tocar una materia se rellena toda su cadena de correlativas, se resaltan las que desbloquea y se dibujan flechas (punteada = cursada, sólida = aprobada).
- **Qué sigue**: qué podés cursar el próximo cuatrimestre y qué finales podés rendir.
- **Horarios**: combinador de comisiones para el próximo cuatrimestre.
  1. Elegí materias (solo aparecen las que habilitan tus correlativas; las electivas, aparte).
  2. Comisiones: al elegir una materia se cargan solas las que publicó FRBA para 2026, con las horas de la tabla de módulos (ver abajo). Podés quitarlas (de a una o marcando varias; shift+clic marca un rango), editarlas o cargar otras a mano: código de curso, días y horarios, turno, sede (Medrano, Campus, Medrano/Campus o Virtual) y docente opcional.
  3. Marcá en la grilla cuándo no podés cursar (tocá celdas; con mouse, arrastrá).
  4. Opciones: sin superposición, hasta N minutos o sin límite; un día libre de lunes a viernes; no cursar los sábados; no cambiar de sede (Medrano ↔ Campus) en el mismo día; qué turnos y qué sedes aceptás (sin marcar = todos).
  5. Recorré las combinaciones, ordenadas por menos días, menos huecos y menos cambios de sede en el mismo día. Podés fijar una comisión (📌), descartar combinaciones y guardar favoritas.

  **Horarios de referencia:** cada materia muestra en qué sede (Medrano, Campus, Medrano/Campus o virtual), turno y días se dicta según los horarios 2026 de FRBA (1C/Anual; Inglés, 1° cuatrimestre). Ingeniería y Sociedad, que no figura en 2026, muestra los de 2023. Está en la pestaña Horarios y en el detalle de cada materia. Los días salen de la grilla de módulos del PDF. Las horas, de la tabla «Horas cátedra» del Ciclo Lectivo 2026 que FRBA publica en las páginas de horarios de sus departamentos (por ejemplo, [Mecánica](https://frba.utn.edu.ar/mecanica/horarios/)): módulo 0 a las 7:45, 13:30 o 18:15 según el turno, módulos de 45 min y 15 min de recreo entre el 2 y el 3; los sábados se usa el horario que aclara la nota del PDF, si lo hay. Conviene confirmarlas en el SIU Guaraní. Materias del plan 2008 con otro nombre no se asignan; las electivas de 5° nivel figuran en una sección del plan 2008 con el mismo nombre y quedan marcadas «plan 2008».

  No hay importador de PDF: el PDF de horarios de FRBA marca los módulos con letras en columnas por día que no se pueden leer de forma confiable (al extraer el texto se corren de columna) y no dice a qué hora corresponde cada módulo.
- **Planificar**: línea de tiempo hasta recibirte, año por año: turno de febrero, 1° cuatrimestre, turno de julio, 2° cuatrimestre, turno de diciembre.
  - Arrastrá materias (o tocá una y después el cuatrimestre, en el celular) desde "Sin planificar". Soltar una cursada en un turno planifica su final.
  - Al tocar un item elegís el cuatrimestre o turno, la modalidad (cuatrimestral o anual, para las básicas que admiten ambas) y si la promocionás.
  - **Desbloqueo:** cada materia sin planificar dice desde qué cuatrimestre se puede cursar con lo que ya planificaste ("desde 1C 2028"). Las que dependen de correlativas sin planificar quedan bloqueadas. Al elegir o arrastrar una, se marcan en verde los cuatrimestres posibles y no se puede soltar en otro: dos materias correlativas no pueden ir en el mismo cuatrimestre. Si mover algo rompe otra materia, pide confirmación.
  - **Promoción:** las materias cuyo programa prevé aprobación directa (AM I, Álgebra, AM II, Probabilidad, Ingeniería y Sociedad, Inglés I y II, Economía) se pueden planificar con promoción, sin final. El resto se planifica con final: sus programas no mencionan la aprobación directa.
  - Valida contra el estado proyectado: lo cursado antes cuenta como regularizado, los finales anteriores como aprobados y lo que cursás hoy como regularizado. Un final solo cuenta si para ese turno la materia ya está regularizada.
  - Si un cambio rompe algo, avisa qué. Los items con problemas quedan en rojo.
  - Escenarios (Plan A, Plan B…): nuevo, duplicar, renombrar, borrar y comparar (egreso, cuatrimestres, carga máxima y promedio, problemas).
  - **Sugerir plan**: con un límite de materias u horas por cuatrimestre arma el camino más corto (por defecto promociona las promocionables). Prioriza la cadena de correlativas más larga, respeta las anuales (empiezan en 1C y ocupan el año) y rinde cada final en el primer turno posible (con un máximo por turno opcional). Lo podés crear como escenario nuevo o reemplazar el actual.
  - Los espacios electivos se planifican como espacio. Para validar se usa la electiva asignada o, si no hay, una de su categoría (tienen las mismas correlativas).
- **Datos**: la tabla del JSON del plan, para revisarla contra las fuentes.
- Menú ☰: tema claro/oscuro, exportar e importar tu estado en JSON, borrar todo. El estado se guarda solo en `localStorage`.
- Links directos: `#mapa/bd` abre el mapa con Bases de Datos seleccionada.

### Reglas que aplica
- Para **cursar**: correlativas "cursadas" regularizadas (o aprobadas) y "aprobadas" con final aprobado. En "Qué sigue" lo que estás cursando cuenta como regularizado (se puede desactivar).
- Para **rendir**: la materia regularizada y **todas** sus correlativas aprobadas. PPS: se acredita con los requisitos de inscripción a Proyecto Final. Proyecto Final: todas las asignaturas previas aprobadas (sin contar PPS).
- La regularidad no vence (Ord. 1549, ap. 7.1.2).

## Qué hace (objetivo)
1. **Plan de estudios** por año y cuatrimestre, con estado por materia y progreso.
2. **Correlatividades**: qué podés cursar y rendir, qué te bloquea cada materia y qué desbloquea.
3. **Combinador de horarios**: arma todas las combinaciones de comisiones válidas según tus restricciones.
4. **Planificador a futuro**: línea de tiempo de cuatrimestres hasta recibirte, con escenarios y sugerencia automática.
5. **Persistencia** en `localStorage` y exportar/importar JSON.

## Cómo correrlo
Requiere Node.js 20 o superior.

```bash
npm install
npm run dev      # servidor local en http://localhost:5173/planificador-utn/
npm test         # tests (Vitest)
npm run build    # build de producción en dist/
```

## Deploy
Se publica en GitHub Pages: **https://nerinadn.github.io/planificador-utn/**

Cada push a `main` corre el workflow `.github/workflows/deploy.yml`: instala, corre los tests, hace el build y publica `dist/`. Si un test falla, no se publica. También se puede lanzar a mano desde la pestaña Actions ("Run workflow").

Configuración inicial (una sola vez): en el repo, Settings → Pages → Build and deployment → Source: **GitHub Actions**.

El sitio usa `base: '/planificador-utn/'` (en `vite.config.ts`) y rutas con `#`, así que no necesita configuración extra de rutas. Tu estado queda en el `localStorage` del navegador de cada dispositivo: para pasarlo del compu al celular, exportá el JSON en uno e importalo en el otro.

## Datos del plan
Todo el plan está en [`src/data/plan-2023.json`](src/data/plan-2023.json). Fuentes:
- Plan por año: <https://frba.utn.edu.ar/sistemas/plan-de-estudios-2023/>
- Correlativas: <https://www.frba.utn.edu.ar/wp-content/uploads/2023/11/Correlativas-plan-2023.pdf>
- Ordenanza 1877 (cargas horarias): <https://frba.utn.edu.ar/wp-content/uploads/2022/12/Ordenanza-1877-Plan-ISI2023.pdf>
- Programas analíticos de cada materia (links en la página de FRBA).

### Horarios de referencia
`src/data/horarios-2026.json` se genera con `scripts/horarios_frba.py` (necesita `pip install pdfplumber`) a partir de los PDF de horarios 2026 de FRBA guardados en `docs/horarios 2026/` (no se versionan):

```bash
python scripts/horarios_frba.py src/data/plan-2023.json src/data/horarios-2026.json \
  "1C/Anual 2026=docs/horarios 2026/HORARIOS SISTEMAS 2026 FMT.pdf" \
  "1C/Anual 2026=docs/horarios 2026/UDB MATEMATICA 2026 FMT.pdf" \
  "1C/Anual 2026=docs/horarios 2026/UDB LyE 2026 FMT.pdf" \
  "1C/Anual 2026=docs/horarios 2026/UDB FISICA 2026 FMT.pdf" \
  "1C 2026=docs/horarios 2026/INGLES 2026 FMT.pdf"
```

Lee los casilleros pintados de la grilla de cada día (las letras n/N que traen debajo no siempre están). En los PDF sin números de módulo en la cabecera (Matemática, Física, Legislación y Economía) el módulo se infiere por la posición del casillero. Para un año nuevo, guardá los PDF y corré el mismo comando con otro nombre de salida.

`src/data/horarios-2023.json` se genera con `scripts/horarios_2023.py` (necesita `pip install pdfplumber`) a partir de los PDF [horarios_sistemas_2023.pdf](https://www.frba.utn.edu.ar/static/horarios_sistemas_2023.pdf) y [HORARIOS2C2023.pdf](https://www.frba.utn.edu.ar/static/HORARIOS2C2023.pdf). Lee las coordenadas de cada carácter porque, como texto, las letras de los módulos se corren de columna. Las equivalencias de nombres están al principio de la sección `EQUIVALENCIAS` del script.

### Cómo actualizar el JSON
1. Editá `src/data/plan-2023.json`. Cada materia tiene:
   - `id` (slug corto), `numero` (número de orden del PDF de correlativas), `nombre`.
   - `anioFRBA` (año en la página de FRBA, el que usan las vistas) y `nivelOrdenanza` (nivel del PDF).
   - `tipo`: `obligatoria` | `integradora` (las electivas van en la lista `electivas`).
   - `modalidades`: lista de `{ duracion, horasSemanales, horasTotales }`. `duracion` es `anual`, `1C`, `2C` o `C` (cuatrimestral en cualquiera de los dos cuatrimestres). La primera es la modalidad por defecto. Las horas son **horas cátedra**; `horasSemanales × semanas` (32 anual, 16 cuatrimestral) tiene que dar `horasTotales`.
   - `correlativas.cursar` / `correlativas.rendir`: `{ cursadas: [ids], aprobadas: [ids] }`. Se escriben con **ids**, no con números.
   - `condicionesEspeciales`: texto literal del PDF (Proyecto Final, PPS). `aConfirmar`: datos supuestos pendientes de confirmar.
2. Las electivas concretas están en `electivas` (con `categoria` `3-4` o `5`). Los lugares genéricos del plan están en `espaciosElectivos`, y las correlativas comunes de cada categoría en `categoriasElectivas`.
3. Corré `npm test`: valida ids únicos, que existan las correlativas, que no haya ciclos y que cierren las horas.
