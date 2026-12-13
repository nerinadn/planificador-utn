# Planificador ISI 2023 · UTN FRBA

Organizador de horarios y planificador de cursada para **Ingeniería en Sistemas de Información, plan 2023 (Ordenanza 1877), UTN FRBA**. Uso personal, corre íntegramente en el navegador (sin backend).

> Estado: en desarrollo por etapas. Listas: datos del plan, lógica de correlatividades, UI del plan y mapa de correlativas.

## Cómo se usa
- **Plan**: materias por año y cuatrimestre (las anuales ocupan los dos). Tocá una materia para cargar su estado (pendiente, cursando, regular con fecha de firma, aprobada o aprobación directa con nota y fecha), elegir la electiva de cada espacio o en qué cuatrimestre ubicarla. Las básicas que pueden ser cuatrimestrales o anuales aparecen aparte: su modalidad se elige al planificar.
- **Mapa**: correlativas al estilo de [correlativas-itba](https://github.com/Secreto31126/correlativas-itba). Al pasar el mouse o tocar una materia se rellena toda su cadena de correlativas, se resaltan las que desbloquea y se dibujan flechas (punteada = cursada, sólida = aprobada).
- **Qué sigue**: qué podés cursar el próximo cuatrimestre y qué finales podés rendir.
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

## Datos del plan
Todo el plan está en [`src/data/plan-2023.json`](src/data/plan-2023.json). Fuentes:
- Plan por año: <https://frba.utn.edu.ar/sistemas/plan-de-estudios-2023/>
- Correlativas: <https://www.frba.utn.edu.ar/wp-content/uploads/2023/11/Correlativas-plan-2023.pdf>
- Ordenanza 1877 (cargas horarias): <https://frba.utn.edu.ar/wp-content/uploads/2022/12/Ordenanza-1877-Plan-ISI2023.pdf>
- Programas analíticos de cada materia (links en la página de FRBA).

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
