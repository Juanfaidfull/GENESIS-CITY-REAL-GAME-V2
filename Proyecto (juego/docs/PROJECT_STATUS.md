# Estado Actual del Proyecto y Documentación de Progreso — GÉNESIS (`GENESIS-REAL-GAME`)

> **Repositorio:** `https://github.com/Juanfaidfull/GENESIS-REAL-GAME`
> **Stack:** Three.js (`0.187.0`) + TypeScript + React 19 + Vite 8 + Tailwind CSS v4
> **Estado actual de verificación:** `207/207` tests unitarios pasando (`npx tsx --test src/game/*.test.ts`), `npm run build` y `tsc --noEmit` sin errores.

Este documento resume el estado técnico exacto del proyecto, todos los sistemas implementados y pulidos, el mapa completo de módulos, las invariantes críticas que no deben romperse y las instrucciones para que otra IA o desarrollador continúe el proyecto sin fricciones.

---

## 1. Cambios Recientes y Mejoras Implementadas

### A. Físicas de Vehículos, Rampas, Bordes y Colisiones (`src/game/physics.ts`, `src/game/engine.ts`)
- **Soporte 3D de 4 ruedas + plano de contacto (`sampleCarSupportPlane`)**:
  - Muestreo de las 4 esquinas de apoyo (`FL`, `FR`, `RL`, `RR`) + centro (`ctr`) para calcular `groundY`, `slopePitch`, `slopeRoll` y `supportingBoxes`.
  - **Estabilidad realista en bordes y esquinas**: Al detenerse o quedar en el borde/esquina de una rampa o plataforma elevada, las ruedas apoyadas sostienen el chasis sin hundirse dentro de la geometría ni teletransportar/reiniciar la posición; el peso del vehículo inclina de forma natural hacia la esquina o lado que queda en el aire (`offCount === 1`, voladizo delantero/trasero o lateral) y desliza suavemente solo cuando el centro de gravedad rebasa el borde.
  - **Despegues suaves y continuos en rampas**: Proyección tangente de ruedas delanteras al subir a velocidad (`launchingAlongRamp`) para evitar cabeceos falsos previos a la cresta, y compensación continua de `bottomOffset` en `applyCarPose()` (`Math.max(0, rawBottomOffset - heightAboveSurface)`) para eliminar saltos visuales de 1 frame al despegar.
- **Colisión 2D orientada OBB-vs-AABB (SAT)**:
  - Reemplaza el radio circular genérico por Separación por Ejes (SAT) contra la caja real del vehículo (`CAR_HALF_W = 1.02`, `CAR_HALF_L = 2.20`) excluyendo cualquier `StaticBox` que esté sosteniendo ruedas del vehículo (`supportingBoxes`).
  - Restitución inelástica dependiente de la velocidad, torque de giro realista en roces de esquina (`wallTorque`) y compresión de suspensión frontal sin vuelcos falsos ni rebotes tipo goma.
- **Conducción "Simcade" estilo *Driver: San Francisco* (`src/game/physics.ts`)**:
  - Suspensión firme con balanceo visual (`pitch`/`roll`) realista sin desestabilizar el centro de gravedad ni alzar ruedas irreales al girar, agarre lateral dinámico (grip vs drift), asistencia suave de contra-volante (`counterSteerAssist`), transferencia de peso al frenar y dirección sensible a la velocidad.
- **Colisiones coche-coche (`resolveCarPair`)**:
  - Balanceo realista de masa, ángulo de impacto (T-bone, frontal, lateral, maniobras PIT), límites estables de `yawRate` y estabilidad ante impactos moderados contra el jugador/tráfico.

### B. Deformación Estructural, Daños, Pinchazos, Fuego y Escombros (`src/game/damage.ts`, `src/game/models.ts`, `src/game/assets.ts`, `src/game/vfx.ts`, `src/game/engine.ts`)
- **Deformación 3D unificada (`applyDents` / `registerImpact`)**:
  - Carrocería exterior, cabina, interior, parachoques y marcos se deforman coherentemente en 3D con `roofCrush` progresivo al volcar.
  - Impactos balísticos sobre vehículos mediante raycast exacto sobre `model.bodyGroup` (`THREE.Raycaster.intersectObject(..., true)`) + intersección cilíndrica ajustada en cada rueda, evitando agujeros de bala flotando en el aire.
- **Pinchazos de llantas y vuelcos 3D completos**:
  - Al ponchar llantas (`triggerTireBlowout`), la carrocería cae hacia la esquina pinchada (`computeFlatTireSag`), genera vibración rítmica, tirón de dirección y pérdida de control proporcional a la velocidad; 2+ pinchazos o velocidades altas pueden enganchar el rin y provocar vuelcos completos en `pitch` (endos hacia adelante) y `roll` (vueltas de campana), asentándose sobre el techo sin temblores (`onRoof` amortiguado).
- **Incendio, explosiones en movimiento y restos sincronizados (`stepDebrisPhysics`)**:
  - Fuego progresivo multicapa en motor/cabina/bajos con humo denso y luz dinámica (`PointLight`) parpadeante.
  - Al explotar en movimiento, la explosión lanza el chasis calcinado conservando inercia/velocidad y desprendiendo capó, puertas, ruedas, defensa y bloque motor con física propia (sin flotar fuera de bordes), quedando también la carrocería calcinada. Todas las piezas de un mismo vehículo siniestrado comparten ciclo de vida y se desvanecen/disuelven de forma sincronizada al expirar.

### C. Arsenal Completo (9 Slots) y Mano/Cinemática de 76 Huesos (`src/game/weaponMeshes.ts`, `src/game/handPose76.ts`, `src/game/characterRig76.ts`, `src/components/WeaponWheel.tsx`)
- **9 Armas en Ruleta y HUD (`WEAPON_ORDER` en `src/game/types.ts`)**:
  1. `fists` (Puños)
  2. `bat` (Bate)
  3. `crowbar` (Palanca)
  4. `pistol` (Pistola 9mm — `buildUpgradedPistol`)
  5. `revolver` (Revólver .357 — `buildUpgradedRevolver`)
  6. `smg` (Subfusil MP — `buildUpgradedSmg`)
  7. `shotgun` (Escopeta — `buildUpgradedShotgun`)
  8. `rifle` (Rifle AK-47 — `buildUpgradedRifle`)
  9. `sniper` (Rifle Francotirador táctico negro mate — `buildUpgradedSniper`, mira telescópica con lente hueco `TorusGeometry` + `polygonOffset` anti Z-fighting, retícula de mira ADS con zoom FOV `20°` y audio dedicado en `src/game/audio.ts`).
- **Corrección de disparo accidental al cambiar arma**: Cerrar la ruleta de armas o seleccionar arma ya no dispara un tiro fantasma al soltar el puntero.
- **Agarre ergonómico y escalada (Parkour)**:
  - Ajuste fino de agarre en `handPose76.ts` (incluyendo separación de dedos en la escopeta y empuñadura del francotirador) y anclaje exacto de ambas manos al borde superior (`box.maxY` -> `climbEdgeX/Y/Z`) al escalar columnas y muros (`findClimbableTarget` + `characterRig76.ts`).

### D. Ragdoll de Jugador, NPCs y Policía (`src/game/ragdoll.ts`, `src/game/police.ts`, `src/game/npc.ts`)
- Impulsos diferenciados por atropello frontal (`hood scoop`) vs golpe lateral y onda expansiva.
- Recuperación fluida de cámara al levantarse, rebotes contra muros/suelo y persecución policial inteligente que evita muros, supera rampas y embiste al jugador.

### D2. IA Policial v2 "Inteligencia Lógica" (`src/game/policeSquad.ts`, `src/game/engine.ts`)
- **LOS con coches como bloqueadores**: los oficiales ya no ametrallan a través de su propio patrullero; para disparar se asoman por la ESQUINA del coche (`peek` hacia el parachoques), sacan la cabeza, ven y disparan.
- **Bajada inmediata al parquear**: el oficial se baja apenas el patrullero estaciona junto al sospechoso a pie (sin esperar a que el jugador mire lejos). Se cubren preferentemente detrás de SU propio patrullero (no se alejan de él).
- **Persecución completa ida y vuelta (v2.1 — "no abandonan su patrullero")**:
  - Remonte temprano: sospechoso a pie que se ALEJA (vector de velocidad) a > 16 m, a pie parado a > 24 m, fuera de alcance a > 34 m o huyendo en vehículo a > 15 m → el oficial suelta todo, corre a SU patrullero y se sube (corre hasta la puerta por lejos que esté el auto; ya no hay tope de 60 m ni rendición a media vuelta).
  - Correa táctica: peleando a pie nunca se alejan más de ~18 m de su patrullero; coberturas ajenas (otros coches, cajas) solo se aceptan a ≤ 11 m de SU patrullero — jamás cruzan media pista a cubrirse detrás de cosas raras.
  - `searching` ya no pisa la vuelta al patrullero: un oficial con auto que pierde de vista al sospechoso lejano vuelve al patrullero (el auto persigue); solo los policías SIN auto buscan a pie.
  - El patrullero espera a su oficial a pie frenado (`holdAsCover` por oficial vivo): cuando el sospechoso arranca en auto, el coche ya NO sale solo dejando al oficial tirado; lo espera, se lo lleva y reanuda la caza.
  - Histéresis (`remountGraceTimer` = 4.2 s tras bajarse) para que no bailen bajarse/subirse en bucle, y patrulla lateral acotada (cambio de lado cada ~3 m) en vez de derivar de lado hasta el infinito.
- **Responden el fuego (no más 100% pasivos)**: bajo fuego dirigido del jugador se asoman igual y disparan (la puerta de peek exige `suppressedTimer < 1.05`); solo un impacto directo reciente (> 1.35) los vuelve a agachar de golpe. En retirada hacia el patrullero devuelven fuego al sospechoso a < 20 m.
- **Huida del fuego**: coches ardiendo jamás sirven de cobertura; a < 7.5 m de un coche a punto de explotar los oficiales abandonan la cobertura y corren lejos; si su patrullero se enciende con ellos dentro, se bajan de emergencia. Mueren solo si el auto explota con ellos dentro.
- **Oficiales dentro del patrullero**: intocables por balas (el casco absorbe), no duplican marcador en el minimapa y no cuentan para el cupo de oficiales a pie.
- **Disparo durante el slide** (`updateCamera`): al deslizarse apuntando/disparando la mira no se inclina sola: la bala sale exactamente hacia la cruz.

### E. Cuerpo Completo 1P de 76 Huesos y Sistema de Vestidor (`src/character/`, `src/game/characterRig76.ts`, `src/game/wardrobe.ts`, `src/components/WardrobeModal.tsx`)
- **Sistema completo de personaje y ropa (`src/character/`)**:
  - Módulos completos de anatomía, atlas, vestimenta procedural (`clothes.ts`), cabello/barba/bigote (`hair.ts`), rig de 76 huesos (`rig.ts`) y presets (`OUTFIT_PRESETS`).
  - Cuerpo completo visible en 1ª persona (torso, piernas y pies con cadencia sincronizada a la velocidad real de caminata/carrera) y brazos/manos que reflejan las mangas, guantes y accesorios equipados.
- **Armario físico e interfaz de estudio (`src/components/WardrobeModal.tsx`)**:
  - Armario 3D interactivo en el baseplate (`WARDROBE_POS`) con estudio iluminado (`RoomEnvironment` + iluminación de 3 puntos), vista `Cuerpo`/`Manos`, selector de género y complexión, presets rápidos, categorías ordenadas y guardado automático en `localStorage`.

### F. Minimapa Táctico en Tiempo Real (`src/components/Minimap.tsx`, `SandboxEngine.getRadarSnapshot`)
- **Marco PNG personalizado**: `public/assets/icons/minimap_frame.png` (recortado y optimizado desde la imagen original) se dibuja como overlay; su ventana central ya es transparente y el radar en vivo se renderiza detrás, dentro del hueco medido (`FRAME_WINDOW`).
- **Radar en canvas 2D a ~20 FPS** (no 60 Hz, sin estado de React): el mapa rota según el `yaw` del jugador (o del auto si conduce) con la flecha del jugador siempre centrada, indicador Norte y rejilla cada 10 m.
- **Lectura ligera del motor**: `getRadarSnapshot()` devuelve posición/yaw del jugador, `worldCars`, `policeCar`, `WARDROBE_POS`, maniquíes/NPCs y `staticBoxes` por referencia (sin copiar la lista estática).
- **Elementos**: suelo, obstáculos, rampas en naranja, vehículos (blanco el activo), policía parpadeando en rojo/azul, NPCs en verde menta e icono de armario amarillo.
- **HUD**: 104×104 px arriba a la izquierda en móvil y 148×148 en escritorio (`pointer-events-none`); las estrellas de búsqueda (`wantedLevel`) se movieron justo debajo (`top-[116px]` / `sm:top-[172px]`) y el minimapa se oculta con armario, ruleta de armas, título o pausa.

### G. Helipuerto (`src/game/baseplate.ts`)
- Plataforma de aterrizaje en `(0, 48)` de 16×16 y 0.35 m de alto, transitable a pie, con anillo blanco/amarillo, marca **H** central y 4 luces de esquina. Prepara el mapa para futuros vehículos aéreos.

---

## 2. Arquitectura del Código (`src/`)

| Ruta | Responsabilidad |
| --- | --- |
| `src/App.tsx` | Contenedor React principal, enlace del canvas WebGL, HUD, controles móviles, ruleta y armario. |
| `src/components/GameHud.tsx` | HUD superior/contextual (arma activa, munición, nivel de búsqueda, prompts de interacción). |
| `src/components/WardrobeModal.tsx` | Estudio 3D iluminado y menú limpio de personalización de ropa, cuerpo, cabello y piel. |
| `src/components/WeaponWheel.tsx` | Ruleta radial de 9 armas con íconos SVG/PNG y selección táctil/mouse sin disparo residual. |
| `src/components/MobileControls.tsx` | Joysticks virtuales y botones táctiles de disparo, mira ADS, salto/escalada, freno y vehículo. |
| `src/components/Minimap.tsx` | Radar 2D en tiempo real (~20 FPS) dentro del marco PNG, rotado al jugador y alimentado por `getRadarSnapshot()`. |
| `src/components/TitleScreen.tsx`, `PauseModal.tsx`, `ui.tsx` | Pantalla de título (`?autostart=1` soportado), pausa y elementos compartidos de interfaz. |
| `src/game/engine.ts` | Loop principal (`requestAnimationFrame`), escena Three.js, cámara 1P/3P, entradas, raycasting de balas, gestión de vehículos, partículas, audio y sincronización de poses (`applyCarPose`). |
| `src/game/physics.ts` | Físicas puras y deterministas (sin DOM): jugador, conducción simcade, escalada, soporte 3D de coches en rampas/bordes, colisión OBB-AABB, `resolveCarPair`, escombros y props dinámicos. |
| `src/game/damage.ts` | Sistema de daño estructural de vehículos, abolladuras locales, aplastamiento de techo, pinchazos y deformación proporcional. |
| `src/game/models.ts` | Shells de vehículos (`createCarShell`), aplicación de vértices deformados (`applyDents`), efectos de carrocería y carga de plantillas de armas. |
| `src/game/weaponMeshes.ts` | Modelos 3D procedurales de alta definición (Pistola, Revólver, Subfusil, Escopeta, Rifle AK-47, Francotirador táctico). |
| `src/game/assets.ts` | Hidratación de modelos externos (`tristar`, `hilux`, `landyroamer`, `beatall`, `police_car`), marcado de piezas deformables y separación multi-material de ejes. |
| `src/game/characterRig76.ts` & `handPose76.ts` | Rig anatómico de 76 huesos para primera persona (cuerpo completo + brazos/manos sincronizados), agarre en armas y escalada. |
| `src/game/wardrobe.ts` | Configuración inicial del héroe, coordenadas del armario en el baseplate y persistencia en `localStorage`. |
| `src/character/` | Constructor anatómico base, atlas de texturas, ropa completa, cabello/vello facial y rig de 76 huesos. |
| `src/game/ragdoll.ts` | Estado, física de tumbos y recuperación del ragdoll del jugador. |
| `src/game/police.ts` | IA de patrulla/persecución policial, navegación alrededor de obstáculos y rampas. |
| `src/game/npc.ts` & `npcRender.ts` | Simulación y renderizado de NPCs y maniquíes articulados de prueba. |
| `src/game/baseplate.ts` | Escenario sandbox baseplate: pista de saltos/rampas, campo de tiro, armario interactivo, circuito de parkour y props dinámicos. |
| `src/game/impacts.ts`, `vfx.ts`, `deadeye.ts`, `audio.ts`, `textures.ts`, `types.ts` | Huellas de impacto, texturas procedurales, VFX, Dead-Eye, sintetizador Web Audio y contratos de tipos. |

---

## 3. Pruebas Automatizadas y Comandos de Verificación

Toda la lógica crítica está desacoplada y cubierta por pruebas rápidas deterministas con `node:test`:

```bash
# Ejecutar toda la suite de tests (176 pruebas: rampas, bordes, choques, policía, ragdoll, IK, daños, NPCs, agarre al saltar, nado y muelle)
npx --yes tsx --test src/game/*.test.ts

# Verificación de tipos TypeScript
npm run lint

# Build de producción Vite
npm run build

# Servidor de desarrollo (puerto 3000)
npm run dev
```

Suites incluidas:
- `src/game/physics.test.ts` — Colisiones básicas, props, escalada y rampas.
- `src/game/physics_overhaul.test.ts` — Deformación 3D, explosiones en movimiento, pinchazos/vuelcos, soporte en bordes/esquinas de rampas/plataformas, colisión OBB y despegues suaves.
- `src/game/sim_ramp.test.ts` — Simulación completa sobre todas las rampas del mapa a `6, 12, 18, 24 m/s`.
- `src/game/sim_police.test.ts` — Persecución policial, esquiva de muros, rampas y embestidas.
- `src/game/damage.test.ts`, `ragdoll.test.ts`, `impacts.test.ts`, `handPose76.test.ts`, `ik.test.ts`, `npc.test.ts`.

---

## 4. Instrucciones Obligatorias para la Siguiente IA / Sesión

1. **Mantener este documento al día**: Al terminar cualquier cambio funcional, actualiza `docs/PROJECT_STATUS.md` (y `README.md` si cambian comandos o módulos) y recuerda sincronizar el repositorio de GitHub (`Juanfaidfull/GENESIS-REAL-GAME`).
2. **No romper físicas puras ni tests**:
   - Mantén `src/game/physics.ts`, `damage.ts`, `ragdoll.ts` y `police.ts` libres de dependencias del DOM para que sigan siendo ejecutables bajo `npx tsx --test`.
   - Ejecuta siempre `npx --yes tsx --test src/game/*.test.ts`, `npm run lint` y `npm run build` después del último cambio.
   - Si modificas `applyCarPose`, `sampleCarSupportPlane` o `stepCarPhysics`, verifica específicamente `physics_overhaul.test.ts` y `sim_ramp.test.ts` (cero teleports en bordes, cero hundimientos, cero `bottomOffset` pop al despegar).
3. **Respetar el enfoque del juego**:
   - Juego de acción / mundo abierto en 1ª y 3ª persona estilo GTA en Three.js + TypeScript sobre baseplate de pruebas (optimizado también para móvil y software WebGL).
   - No introducir mecánicas absurdas ajenas al tono realista del motor de físicas ni UI de telemetría/debug visible.

---

## 5. Próximos Pasos Recomendados para Continuar el Juego

1. **Expansión del Mapa Urbano**: Reemplazar o ampliar zonas del baseplate (`src/game/baseplate.ts`) con calles asfaltadas, intersecciones con tráfico civil activo, edificios accesibles y distritos conectados.
2. **Sistema de Tráfico y Peatones con IA Completa**: Activar vehículos circulando por carriles con semáforos/giros y reacciones de huida o combate en NPCs (`src/game/npc.ts`).
3. **Misiones, Inventario y Persistencia**: Añadir sistema de misiones/objetivos, dinero/munición recogible en el mundo y guardado de progreso.
4. **Vehículos Adicionales y Mejoras de Conducción**: Diferenciación física más marcada por tipo de vehículo (`CAR_SPECS`: tracción delantera/trasera/4x4, suspensión independiente por rueda, sonido de motor por RPM).
