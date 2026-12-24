# GÉNESIS V18 – cambios aplicados sobre el original

Este documento lista lo que se modificó respecto al zip original de V18, para que quien porte el juego sepa qué tocar.
Archivos cambiados: 3. Archivos nuevos: 1. El resto del proyecto es el original sin tocar.

## 1. `src/components/MobileControls.tsx` (controles táctiles)
- Línea 272: el panel de pedales (reversa, frenar, acelerar, claxon) aparecía solo en lancha.
  Se cambió `) : !inBoat ? (` por `) : !steerMode ? (`, así el panel de pedales también se ve en el auto.
- `steerMode` ya es `inCar || inBoat`, definido en el mismo archivo.

## 2. `src/game/boat.ts` (física del barco)
- Nuevas constantes exportadas:
  - `BOAT_KEEL_DRAFT_M = 0.12`: calado del casco en metros. Se usa en la colisión con el fondo, las rampas y el modelo visual.
  - `BOAT_BUOYANCY_K = 2.0`: factor de flotación. Calibrado con simulación para que el barco repose en la línea de agua.
  - `BOAT_HEAVE_DAMP = 3.0`: amortiguación del rebote vertical (1/s).
- `BOAT_HULL_PROBES`: las 6 esferas de flotación ahora están centradas en y=0 (línea de flotación) con radio 0.28.
  Antes estaban en y≈-0.36 con radio 0.5, y el barco quedaba flotando sobre el agua y rebotando.
- Eliminado el empuje vertical extra al planear (`boat.vy += planing * 0.65 * dt`). El planeo se logra con el trim de proa.
- Nueva amortiguación vertical cuando el casco está en el agua (`boat.vy *= exp(-BOAT_HEAVE_DAMP*dt)`).
- Timón nuevo (dependiente de la velocidad):
  - `rudderAuthority = clamp(flowSpeed*1.25 + propWash, 0, 1.35)`, con `flowSpeed = |vFwd|/12`.
  - Parado casi no gira. A velocidad de planeo gira con radio de ~24 m y ~0.75 rad/s.
- Conservación de velocidad en curvas: la componente lateral que se corta al girar pasa a avance, así el barco no se frena en las vueltas.
- Inclinación en curva (roll): `bankAmount = -steer*sign*(0.12 + 0.34*speedNorm)*(0.7 + 0.3*min(1, rudderAuthority))`. Da ~7° a velocidad.
- Límite del fondo: `if (boat.y < bedY + BOAT_KEEL_DRAFT_M)`, antes era 0.52.
- Valores que se mantienen igual: `BOAT_HALF_L`, `BOAT_HALF_W`, `BOAT_TOP_SPEED_*`, masa 1650 kg, `linearDrag` 34, empuje 22.8 m/s² de avance.

## 3. `src/game/boatModel.ts` (modelo visual del barco)
- Importa `BOAT_KEEL_DRAFT_M` desde `boat.ts`.
- En la carga del GLB: `-rawBox.min.y * scale - BOAT_KEEL_DRAFT_M` (antes -0.52).
  Con escala ~1.054, el piso de la cabina queda ~0.2 m sobre el agua. Antes quedaba ~0.2 m debajo y se veía el agua adentro.
- Las tres mallas de estela (`wakeLeftMesh`, `wakeRightMesh`, `roosterMesh`) siguen creadas, pero el `wakeGroup` queda oculto.
  Eran las "tres líneas blancas" que se veían horribles.
- Nuevo campo `spray: BoatSpray` en `BoatModel` (creado con `createBoatSpray()`).
- `applyBoatPose` ahora agrega el sistema de espuma a la escena (en coordenadas del mundo, no sigue al barco) y lo actualiza cada frame.

## 4. `src/game/boatSpray.ts` (NUEVO)
Sistema de partículas de agua en coordenadas del mundo, con `THREE.Points` y `ShaderMaterial`:
- Rooster tail: chorro de gotas desde el espejo de popa, con velocidad según la velocidad del barco.
- Rociado de quillas (chines): gotas laterales al planear (velocidad > 6 m/s).
- Estela: espuma en dos bandas en V que se expande y se disuelve (2.2–3.6 s de vida).
- Al caer una gota al agua suelta 2 partículas de espuma.
- Capacidades: 220 gotas y 320 espumas (buffer circular, sin alocar por frame).
- Usa `sampleWaterSurface` para que la espuma y las gotas sigan la superficie del mar.

## Verificación
- `vite build` compila sin errores.
- Tests existentes: `boat.test.ts` (6/6), `water.test.ts` (9/9), `physics_overhaul.test.ts` (21/21), `helicopter_car_collision.test.ts` (2/2).
- Simulación headless (con tsx) para reposo, aceleración, giro y estabilidad. No se probó visualmente en navegador.
- Pendiente: el casco puede hundirse hasta ~0.5 m al pasar a alta velocidad sobre una cresta grande, por unos décimas de segundo.

## Cómo correr
1. `npm install --legacy-peer-deps` (hace falta por un conflicto de peer dependencies).
2. `npm run dev` para probar en PC, o `npx vite build` para generar `dist/`.

## Parte 2: cambios después de V18 (rehechos sobre el código fuente)
- **Puños contra vehículos** (`src/game/engine.ts`, bloque de impacto melee): ya no crean abolladuras ni restan vida.
  Solo sonido, chispas de rayón y un poco de trauma de cámara. Era la causa del congelamiento al pegarle a autos.
  Los bates, la palanca y las armas siguen igual.
- **Paso 1 (hecho):**
  - Vestidor solo masculino (`WardrobeModal.tsx`): el selector muestra solo "Hombre". La opción femenina queda en el código.
  - Palanca suelta al subir o bajar del vehículo: el motor llama `onTouchReset` y `MobileControls.tsx` suelta el joystick (`engine.ts`, `resetTouchInput`).
  - Policías a pie no entran al agua honda (`policeSquad.ts`, `isDeepWaterForOfficer`, profundidad máxima 1.2 m).
  - Nadando en agua honda no se dispara, no se ataca y no se recarga; la munición no se gasta (`engine.ts`, `playerSwimming`).
- Pendiente:
  - Paso 2 (hecho): guantes y base del pulgar sin bulto. Se quitó el término "thenar" (bulto del lado del pulgar) en la piel (`anatomy.ts`) y en el guante (`clothes.ts`).
    Se agregó una membrana fina de piel entre la base del pulgar y el borde de la palma para cerrar el hueco, con el mismo grosor en el guante.
    Verificado con geometría (sin valores inválidos). Pendiente: revisar visualmente en el juego.
  - Paso 3 (hecho): armería con cámara por arma.
    - `gunShop.ts`: `SHOP_ORDER` (orden fijo) y `hangWeapons` devuelve los puestos de cada arma.
    - `engine.ts`: `setShopView(i)` y `updateShopCamera` llevan la cámara frente a cada arma colgada. Al abrir se hace una transición suave.
    - `ShopModal.tsx`: nombre arriba en blanco, flechas grises a los lados, botón "Comprar gratis" o "Equipar" abajo, y entrada con fundido.
    - `App.tsx`: maneja el índice de la vista y lo pasa al motor.
    - Nadando en agua honda se ocultan los botones de disparo, apuntar y recarga (`HudSnapshot.swimming`).
  - Verificado con `tsc --noEmit` sin errores en todo el proyecto. Pendiente: probar la cámara y la transición dentro del juego.
  - Paso 4: menús en horizontal y vestidor rediseñado.


## Corrección de la armería (según CAMBIOS_GENESIS.md de la otra IA)
- Se quitó el encabezado "ARMERÍA" y la frase "Hoy todo es gratis" de la interfaz.
- Mientras la armería está abierta se ocultan minimapa, HUD y barra de armas (`App.tsx`).
- Al abrir la armería se oculta al vendedor y las manos del jugador, y se restauran al cerrar (`engine.ts`, `setShopView`).
- Interfaz: nombre del arma arriba, flechas grises a los costados (64x72), botón amarillo "Comprar gratis" o "Equipar" abajo, cerrar en rojo arriba a la derecha, y fundido de entrada.
- Sin cambios: el rótulo 3D "ARMERÍA" del mundo (`gunShop.ts`).


## Ajuste de la armería (ronda 2)
- Comprar o equipar cierra la armería: el arma queda en la mano y vuelve el HUD (`App.tsx`, `closeShop`).
- Cámara de la armería reescrita (`engine.ts`): una sola transición con curva easeInOutCubic para entrar (0.55 s), cambiar de arma (0.38 s) y salir (0.42 s). Se acaba la vibración por mezclar interpolaciones.
- Al salir, la cámara vuelve a la pose exacta del jugador antes de liberar el control.
- Cámara más cerca del arma (0.95 m en vez de 1.45 m), un poco más baja y con FOV 40, para que no se vea el techo.
- Botón: "Comprar" (antes "Comprar gratis"). Si ya la tenés, "Equipar" y se puede tocar.
- Fundido de entrada y de salida con transición de opacidad.

## Parte 3: armería
- **Comprar/equipar ya no saca de la armería** (`src/App.tsx`, `onTake`): se quitó `closeShop()`. El arma queda equipada y el botón pasa a "Equipar".
- **Dentro de la armería no se ven manos ni cuerpo** (`src/game/engine.ts`): nuevo `applyShopIsolation()`, que oculta `fpRig.root` (brazos y arma en la mano) y `characterRig76.root` (cuerpo). Se llama justo antes de `renderer.render`, después de la lógica por frame, que antes volvía a mostrar la mano. El mundo, el cielo y la niebla no cambian.
- Al salir, `restoreShopScene()` ya devuelve la mano (`fpRig.root.visible = !inCar`) y el cuerpo vuelve con la lógica por frame.

## Parte 4: movimiento al caminar y correr
Problema: el personaje se sentía como una cápsula que se desliza. Causas: velocidad alta (5.8 caminar / 9.2 correr m/s), arranque y frenado instantáneos, y piernas, pasos y balanceo de cámara con ritmos distintos a la velocidad real (el cuerpo daba un ciclo cada ~6 m y los pasos sonaban cada 3 m).
- `src/game/physics.ts`: caminar 2.4 m/s, correr 5.2 m/s. Aceleración 7.5 al moverse, 10 al frenar, 3 en el aire.
- `src/game/engine.ts`:
  - Nueva fase de marcha `gaitDist` (`advanceGait()`): avanza según el largo de paso real (ciclo de 2.0 m al caminar, 2.6 m al correr). Piernas, brazos, cabeza y pasos usan esta misma fase.
  - Balanceo de cabeza muy leve (0.009 caminar, 0.016 correr), un ciclo por paso, sin temblor adicional.
  - FOV al correr 73.5 (antes 76).
  - Sonido de paso cada medio ciclo (1.0 m al caminar, 1.3 m al correr), antes cada 3.05 m.
  - Animación de cuerpo: velocidad de referencia 5.2 m/s (antes 7).
- `src/character/` / `src/game/characterRig76.ts`, `models.ts`: la fase de marcha usa `GAIT_RAD_PER_M = 3.85` (antes 1.02 en primera persona y 2.1 en brazos).
- Tests actualizados a la nueva velocidad: `physics_overhaul.test.ts` (más tiempo para cruzar el hueco), `damage.test.ts` (velocidad de sprint), `ik.test.ts` (fase de brazos). Todos los tests de `src/game/*.test.ts` pasan.
- La cámara no tiene temblor nuevo: el `shake` por golpes sigue igual; solo se redujo el balanceo al caminar.

## Parte 5: ajuste de velocidad
- Se subió a término medio tras probar 2.4/5.2 (demasiado lento): caminar 3.6 m/s, correr 6.4 m/s.
- Largo de ciclo de marcha: caminar 2.4 m (paso 1.2 m), correr 3.6 m (paso 1.8 m), para que los pasos sigan la velocidad sin deslizarse.
- Referencia de animación de cuerpo: 6.4 m/s. Tests actualizados a los nuevos valores.

## Parte 6: velocidades originales -2%, botón de deslizarse
- **Velocidades** (`src/game/physics.ts`): caminar 5.68 m/s y correr 9.02 m/s (original 5.8 y 9.2, cada una -2%).
- **Ciclo de marcha** (`engine.ts`): caminar 3.4 m, correr 5.4 m, para que las piernas sigan la velocidad sin deslizarse.
- **Botón de correr quitado** de la pantalla (no funcionaba: solo servía si ya estabas moviendo el joystick). Sigue existiendo: Shift en PC y el joystick a fondo.
- **Botón de deslizarse** (`MobileControls.tsx`): icono nuevo `public/assets/icons/slide.png` (figura blanca transparente, 256 px). Tecla **C** en PC.
- **Deslizarse** (`physics.ts`, función `updateSlide`):
  - Requiere estar en el piso, moviéndote a al menos 3.5 m/s.
  - Impulso inicial: velocidad × 1.12 + 1 m/s (máx. 13 m/s).
  - Dura hasta 1.1 s o hasta que la velocidad baje de 2.4 m/s; fricción de 3.6 m/s².
  - Puedes corregir la dirección con el joystick.
  - Saltar durante el slide sale con impulso (×1.12).
  - Enfriamiento de 0.45 s antes de volver a deslizarte.
- **Cámara** (`engine.ts`): baja 0.6 m, se inclina 0.1 rad y se ladea un poco. El FOV sube a 76. Se quita el balanceo de cabeza mientras deslizas.
- **Cuerpo** (`characterRig76.ts`, parámetro `slide`): se inclina hacia atrás y baja la cadera, usando la pose de agacharse ya existente.
- **Efecto al iniciar**: polvo y sonido de pisada.
- **Tests nuevos** (`slide.test.ts`): inicia con velocidad, no inicia parado, recorre varios metros y termina solo, salto con impulso, enfriamiento.

Pendiente (no hecho): la mano apoyada en el piso no está animada en primera persona; la pose del cuerpo en tercera persona se ajustó leyendo el código, no probada en pantalla.

## Parte 7: animación del deslizamiento con armas
- **Primera persona** (`src/game/models.ts`, nueva `slideArmTargets()`): el brazo se mezcla con la pose de deslizarse según el arma.
  - Puños: la mano derecha toca el piso (IK con `armIK`), la izquierda queda abierta para equilibrio.
  - Pistola, revólver, escopeta, subfusil, rifle y francotirador: ambas manos sostienen el arma bajo y apuntando hacia adelante al piso.
  - Bate y palanca: se sostienen bajos.
  - Apuntar queda bloqueado mientras deslizas (`slide < 0.2`). Disparar y golpear siguen funcionando encima de la pose.
- **Tercera persona** (`src/game/characterRig76.ts`):
  - Piernas: la de adelante estirada en el piso, la de atrás doblada. La cadera baja 0.25 m y el torso se inclina hacia atrás.
  - Arma: la mano derecha baja el arma hacia adelante (objetivo `_slideWristTgt`).
- **Motor** (`engine.ts`): `slide` se pasa al rig de primera y tercera persona. `lastIsAiming` se fuerza a falso mientras `player.slideActive`.
- **Test**: `slide.test.ts` valida que la mano de puños llegue al piso, que las armas queden bajas y adelante, y que el bate esté bajo.

Limitaciones conocidas:
- En tercera persona, los brazos de puños y bate no tienen pose de deslizamiento propia todavía; solo se animan piernas, torso y el brazo del arma.
- Las poses se ajustaron leyendo el código y los tests, no mirándolas en pantalla; hay que probarlas en el celular para afinar ángulos.

## Parte 8: pies y piernas del cuerpo en primera persona durante el deslizamiento
- El cuerpo de 76 huesos del jugador se dibuja anclado a sus pies en `updateFirstPerson` (`src/game/characterRig76.ts`) y se ve al mirar hacia abajo.
- Cadera: baja 0.5 m mientras deslizas.
- Torso: se inclina 0.5 rad hacia atrás.
- Pierna de adelante: estirada casi plana (cadera -1.42, rodilla 0.06), pie apoyado, dedos sin doblar.
- Pierna de atrás: doblada bajo el cuerpo (cadera 0.42, rodilla 1.5, tobillo -0.35).
- Transiciones: entrada y salida suavizadas por `slideBlend` (sube rápido, baja en ~0.35 s).
- La rama de tercera persona (`updateThirdPerson`) no la usa el jugador; solo NPCs y el cuerpo en ragdoll.

## Parte 9: pendientes del deslizamiento
- **Impacto al empezar**: la cámara baja 7 cm y vuelve en ~0.1 s (`slideKick`). Sin temblor.
- **Rebote al terminar**: la cámara sube 5 cm y se asienta en ~0.3 s (`slideRecover`).
- Golpes y disparos durante el deslizamiento se suman a la pose de deslizamiento (sin pose propia de golpe).

## Parte 10: apuntado y cuerpo durante el deslizamiento
- **Armas y bate apuntan normal mientras deslizas** (`models.ts`, `engine.ts`): se quitó la pose baja de armas y el bloqueo de apuntar. Ahora van a la mira como siempre.
- **Puños**: son los únicos que cambian de pose (la mano derecha toca el piso).
- **Menos retroceso al deslizar**: el retroceso se reduce 65% en el arma, en el cuerpo y en la cámara; el balanceo de brazos se reduce 80%.
- **Cuerpo fuera de la pantalla**: al deslizar el cuerpo se corre 0.55 m hacia atrás (`characterRig76.ts`), para que no tape la vista.
- **Dos pies**: la pierna de atrás se abre hacia afuera (rotación lateral de 0.34) y su pie queda visible abajo.
- **Test**: `slide.test.ts` ahora valida solo la pose de puños.

## Parte 11: ocultar torso durante el deslizamiento (en vez de mover el cuerpo)
- Se revirtió el desplazamiento del cuerpo hacia atrás (vuelve a 0.188 m). Con el cuerpo en su lugar, las armas agarran bien.
- **Torso y cabeza ocultos al deslizar** (`characterRig76.ts`): se colapsan los huesos `Spine` y `UpperChest` a escala cero (misma técnica que ya se usaba con la cabeza). Caderas, piernas y pies quedan visibles.
- **Pierna de atrás** más baja y más cerca del piso (cadera 0.05, rodilla 1.25) para que su pie entre en pantalla.
- **Vista un poco más baja** al deslizar (`engine.ts`, 0.2 rad) para que los pies queden dentro del encuadre.
- Brazos y manos siguen siendo los de primera persona (`fpRig`).

## Parte 12: puñetazos al deslizar, cambio de arma, palanca pisada
- **Sin puñetazos mientras deslizas** (`engine.ts`, `blockFistSlide`): el puño no ataca durante el slide. Las armas de fuego sí disparan.
- **Cambio de arma sin spam** (`engine.ts`): tras cambiar de arma hay 0.3 s de enfriamiento (`weaponSwitchTimer`) y no se puede disparar ni golpear durante ese tiempo. Recoger un arma en la armería usa `selectWeapon(id, true)` para no quedar bloqueado.
- **Armería sin spam** (`App.tsx`): las flechas aceptan un cambio cada 320 ms y "Comprar/Equipar" también tiene 320 ms de pausa.
- **Palanca pisada al caer al agua o subir a un vehículo** (`MobileControls.tsx`): causa: la palanca se desmontaba con el dedo puesto y el "soltar" nunca llegaba. Ahora el movimiento se suelta cuando se levanta cualquier dedo en la pantalla (si es el de la palanca), al perder el foco de la ventana o al cambiar de pestaña.

## Parte 13: nado automático al salir del agua y pierna visible en el deslizamiento
- **Causa del nado automático**: los botones de gas, reversa, dirección y freno del modo vehículo quedaban marcados cuando el vehículo te sacaba al agua (el botón desaparece con el dedo puesto y nunca se suelta). El personaje, ya a pie, seguía recibiendo "gas".
- **Corrección** (`engine.ts`): esos controles solo cuentan mientras estás dentro de un vehículo, bote o helicóptero. Además se limpian al salir (`resetTouchInput` en `ejectPlayerFromFloodedCar` y `ejectPlayerFromBoat`).
- **Piernas en el deslizamiento** (`characterRig76.ts`): ahora las dos piernas van hacia adelante, juntas, separadas solo 0.14 rad de lado para que se vean los dos pies.
- **Corrección**: las piernas se cruzaban; se invirtió el signo de la separación lateral (`side * 0.14`) para que cada pierna se aleje hacia su lado.

## Parte 14: agua dentro de los barcos (solo visual)
- **Causa**: la flotación mantiene el centro del barco a nivel del agua, pero con oleaje o cabeceo la popa queda por debajo de la superficie y el agua se dibuja encima de la cubierta de atrás.
- **Solución visual** (`src/game/waterRender.ts`): el shader del agua recorta (no dibuja) la superficie que queda dentro de la silueta de cada barco cuando está por encima de su línea de flotación. En reposo no cambia nada, así que el agua normal se ve igual.
- **Datos por frame** (`engine.ts`): `harbor.setHulls(...)` con posición, rumbo, mitades de eslora/manga y línea de flotación de cada barco (máximo 8).
- **Física intacta**: no se tocó `boat.ts`, la flotación ni las colisiones.
- Limitación: el recorte es una silueta rectangular aproximada; si el casco se ve cortado en algún ángulo, se ajusta el factor 0.9 en el shader.

## Parte 15: barcos sin recorte de agua y humo más bajo (reemplaza la parte 14)
- **Recorte del agua eliminado**: se quitaron el bucle de `discard`, los uniforms de cascos, `setHulls` y su llamada en `engine.ts`. El agua vuelve a dibujarse completa, sin cortes.
- **Casco un poco más alto** (`boatModel.ts`, `BOAT_DECK_LIFT_M = 0.12`): el modelo visual se sube 12 cm para que la cubierta de popa quede por encima del agua con oleaje. La física no cambia.
- **Humo de los barcos más fino** (`engine.ts`): en estado dañado sale menos humo (de 9 a 2.2/s; crítico de 20 a 5.5/s; incendiado de 28 a 8/s), las columnas son más chicas (tamaño máximo 0.85 en lugar de 1.45), duran menos y son más claras.
- Los barcos solo sueltan humo cuando pierden más de un tercio de su vida; para verlo menos, también se puede subir el umbral en `boat.ts`.

## Parte 16: humo blanco de popa al subir o frenar (chorro del barco)
- Ese humo es el chorro de espuma de popa (`boatSpray.ts`), no el humo de daño. Salía al subir o al frenar porque se activaba con el acelerador por encima de 0.25, aunque el barco casi no se moviera.
- Ahora el chorro solo sale por encima de 4.5 m/s, y su intensidad crece con la velocidad (`(speed - 4.5) / 9`). Al frenar o estar parado no sale.

## Parte 17: agarre al saltar, humo de popa y popa a baja velocidad
- **Salto con empuje hacia adelante = subida directa** (`src/game/physics.ts`, `stepPlayerPhysics`): como antes, pero ahora conserva la subida rápida.
- **Salto tocando sin empujar en un borde de más de 1.0 m** (`LEDGE_STEP_MAX_M`): el jugador se cuelga del borde (`climbHold`). Para subir: empujar hacia adelante o saltar. Para soltarse: empujar hacia atrás o esperar 2.5 s (`LEDGE_HANG_MAX_S`). Al soltarse hay 0.6 s sin poder volver a agarrar.
- **Bordes de hasta 1.0 m** se suben directo, como antes.
- **Altura máxima de agarre**: `LEDGE_REACH_MAX_M` = estatura + 0.7 m (2.45 m). Antes era un número fijo; ahora tiene origen explícito.
- **Cabeza libre**: no se agarra un borde si hay otra caja encima del punto de aterrizaje (`hasHeadroomAbove`).
- **Salir del agua al muelle** (`src/game/engine.ts`): mientras escalas no se aplica la física de agua. Así no hay pelea de altura ni con el límite del río (0.65 m del borde). Primera persona: el agarre de borde gana sobre la brazada de nado (`src/game/models.ts`).
- **Armas guardadas al escalar o colgarse**: las manos quedan libres para agarrar; el arma vuelve al terminar.
- **Humo del chorro de popa** (`src/game/boatSpray.ts`): gotas 110→42/s, chines 70→24/s, espuma 95→36/s. Buffers 220→140 gotas y 320→200 espumas (menos carga de GPU/CPU en móvil).
- **Popa a baja velocidad** (`src/game/boat.ts`, menos de 5 m/s): el espejo de popa no baja a la superficie. Medido en simulación de 8 s con olas: bajo el agua en reposo 23% → 3% del tiempo.
- **Planeo sin cambios**: se probó limitar el cabeceo también en planeo, pero frenaba el barco (15 m/s en vez de 18+). Se revirtió.
- Tests: `physics.test.ts` (el test del bloque de 1.4 m ahora empuja hacia adelante, porque ese caso es subida directa; se agregaron 3 casos), `ledge_water.test.ts` (nuevo: salir del agua al muelle y agarre al saltar quieto), `boat.test.ts` (regresión de popa en reposo). Suite completa: 176 pruebas, todas pasan. `npm run lint` y `npm run build` sin errores.

### Pendiente (no resuelto)
- **Popa a alta velocidad en olas grandes**: en planeo la popa sigue bajo el agua unas 55% de las veces por el trim de planeo. La solución real es aumentar el franco de la popa (cubierta más alta en el modelo o un cambio de forma del casco). Es un cambio visual y de diseño; pendiente de decisión.
- **Lectura de altura por cajas**: el sensor usa las cajas de colisión. En rocas redondeadas la mano puede quedar a unos centímetros del borde visual.
- **Sin prueba visual en navegador**: todo se verificó con pruebas headless y simulación. Falta probar en PC y celular.

## Parte 18: vestidor nuevo (menú desplegable y cámara por sección)
- **Menú reconstruido** (`src/components/WardrobeModal.tsx`): secciones desplegables (Trajes, Sombreros, Cabello, Barba, Bigote, Poloche, Chaqueta, Chaleco, Accesorios, Guantes, Pantalones, Zapatos, Tono de piel, Complexión). Solo una sección abierta a la vez, con el resumen de lo elegido al lado del nombre.
- **Cámara por sección**: cabeza (sombreros, cabello, barba, bigote), torso (poloche, chaqueta, chaleco, accesorios), manos (guantes), piernas (pantalones), pies (zapatos), cuerpo completo (trajes, piel, complexión). Se puede arrastrar para girar; el botón "Ver todo" vuelve a la vista general.
- **Gancho de desarrollo** en `src/App.tsx`: solo existe con `import.meta.env.DEV`, para abrir el vestidor en pruebas visuales. No entra al build de producción.

### Pendiente (no resuelto)
- **Pose de brazos cruzados: NO lograda.** Se probaron 14 combinaciones de ejes sobre los huesos del mannequin, en el navegador. Ninguna cruzó los brazos de forma simétrica: el sistema de animación resuelve los brazos con IK y correcciones por hueso, y la convención de ejes del esqueleto del vestidor no coincide con la intuición. El mannequin queda con brazos al costado. Siguiente paso: leer los ejes reales de los huesos del esqueleto o usar un IK de brazos para llevar las manos a los hombros opuestos.
- **Armas en las manos durante la escalada: NO resuelto.** Sigue guardándose mientras escalas o cuelgas. Mantenerlas en la mano sin que atraviesen la pared requiere ajustar la orientación del arma durante el agarre y comprobarlo visualmente; no se llegó a esa verificación.
- El panel de secciones ocupa hasta 52% de la pantalla, así que el área 3D queda chica en móvil. Ajustable.

## Parte 19: ajustes finales del vestidor y del arma
- **Mannequin**: de pie, normal, con los brazos hacia abajo (pose de reposo). La pose de brazos cruzados se retira por ahora.
- **Arma en la mano al escalar**: se restauró la lógica original de visibilidad (no se oculta al escalar ni al nadar). Puede traspasar un poco la pared, como pidió el usuario.
- **Vestidor adaptable**: el área 3D y el panel de secciones se acomodan a la pantalla. El panel usa tres columnas de tarjetas; una sección abierta ocupa todo el ancho. En pantallas bajas el botón "Listo" pasa al encabezado y el pie de página se oculta.
- **Scroll medido** (Chromium, con una sección abierta): teléfono vertical 390x844 ~54 px; Android 360x740 ~150 px; teléfono horizontal 844x390 ~250 px; tablet, laptop y monitor 0 px. No hay scroll de página en ningún tamaño.
- **Pendiente**: el scroll en teléfono horizontal y en Android pequeño sigue siendo notable. Una opción es pasar las categorías a una fila de pestañas en alturas muy bajas.

## Parte 20: hitbox de policías por cápsulas y balas con empujón
- **Causa**: la hitbox del oficial eran cajas fijas en su espacio local. Al correr, el rig se inclina, rebota y balancea los brazos hacia delante/atrás, y la caja no los seguía: los brazos salían de la caja y costaba acertar en plena carrera.
- **Hitbox nueva** (`src/game/officerHitbox.ts`): cápsulas cuyos extremos viven en los huesos animados del rig (cráneo, cuello, torso, brazos, piernas). Se mueven con la carrera, el balanceo, el agachado y la pose de cada frame. El margen de puntería es pequeño (0.03 m) para que no se salga del cuerpo, con una tolerancia extra de hasta 0.04 m para blancos en movimiento.
- **Integración** (`src/game/engine.ts`): `policeOfficerRayHit` usa las cápsulas cuando el oficial tiene esqueleto; si no lo tiene, sigue usando las cajas anteriores. Antes de probar el disparo se alinea el rig con la posición y el yaw del oficial de ese frame.
- **Balas físicas**: cada impacto empuja al oficial en la dirección del disparo (1.6 m/s con pistola/rifle, 0.5 m/s por perdigón de escopeta, 60 % en piernas). Su velocidad se suaviza sola hacia la de la IA, así que se tambalea y retoma la persecución. Solo aplica si sigue vivo.
- **Tests**: `src/game/officerHitbox.test.ts` (13 pruebas). Usa el esqueleto humano real de `createHumanoidRig`: verifica cabeza, pecho y pierna en pie, un brazo adelantado en carrera, que la cabeza sigue a la cadera al agacharse y que un disparo al lado no acierta.
- Suite completa: 194 pruebas pasando. `tsc --noEmit` y `npm run build` sin errores.
- Pendiente: prueba visual en navegador (PC y celular) para afinar los márgenes (`OFFICER_*_HIT_PAD_*`) y la fuerza del empujón (`kick` en `onOfficerHit`).

## Parte 21: disparo del jugador en movimiento (rayo = mira y trazo visible)
- **Causa 1 (rayo distinto a la mira)**: el rayo se calculaba con `player.yaw/pitch`, pero la cámara que ves también se inclina por el retroceso (`recoilKick`, hasta ~5° al disparar sin apuntar) y por el slide. Al correr o deslizar siempre se dispara sin apuntar, así que las balas caían debajo de la mira.
- **Causa 2 (no había trazo)**: `castSingleRay` (disparo del jugador) nunca generaba trazo; solo lo hacían los disparos de la policía. Por eso las balas del jugador no se veían.
- **Corrección** (`src/game/engine.ts`):
  - `performAttackHit` toma la dirección de `camera.getWorldDirection()`: es el eje exacto de la mira (centro de pantalla), incluido retroceso, slide y balanceo.
  - Nuevo `spawnPlayerShotTracer`: el trazo sale de la boca del arma (punto fijo de la cámara) y termina en el impacto más cercano del rayo de la mira (estático, suelo, props, policía, coche, helicóptero o barco). Si no hay impacto, llega al alcance del arma.
- Sin cambios en la física, en la hitbox de policías ni en el daño.
- Pendiente: afinar la fuerza del retroceso al disparar en automático (`recoilKick` en `engine.ts`), porque el rayo ahora sigue a la cámara y el auto-disparo sube la mira más rápido.

## Parte 22: muerte instantánea de policías (feedback de disparo)
- **Causa**: la muerte del oficial se decidió con demoras acumuladas (`deathDelay` de hasta ~350 ms para el ragdoll, cola de "muerte diferida") y no había hit-stop ni feedback al acertar.
- **Solución** (`src/game/engine.ts`, `src/game/policeSquad.ts`): al llegar el hp a 0 la muerte se aplica en el mismo frame; `deathDelay` queda en 0. Muerte = misma pose de caída, arma soltada, charco, estrellas.
- Detalle completo en el historial del proyecto (paso 3 del usuario).

## Parte 23: IA de policías v2 — "inteligencia lógica" + disparo en slide
- **Disparo durante el slide** (`src/game/engine.ts`, `updateCamera`): mientras deslizas apuntando o disparando, la cámara ya no se inclina sola (-0.2 rad) — la mira se queda clavada donde la apuntas y la bala sale exacto hacia la mira. Sin arma en mano (o sin apuntar) el quiebro cinematográfico del slide se mantiene.
- **Ya no disparan a través de su propio coche** (`policeSquad.ts`): `hasPoliceLineOfSight` ahora también bloquea la visión con los cascos de los coches (test 2D segmento vs OBB). Para poder disparar tienen que asomarse.
- **Asoman por la esquina** (`findBestCoverSpot`): el peek apunta a la ESQUINA del coche (parachoques), no a un paso lateral ciego: sacan la cabeza, ven y disparan. El timer del peek incluye el trayecto.
- **Se bajan al parquear** (`dismountOfficersFromCar`): se eliminó el filtro "punto de salida fuera de la cara del jugador" que hacía que los oficiales se quedaran dentro del auto hasta que te alejabas o miraras a otro lado. Ahora se bajan apenas el patrullero estaciona (jugador a pie y cerca).
- **Prefieren SU patrullero como cobertura**: bonus fuerte (-9.5) por cubrirse detrás de su propio auto; ya no se van a cubrir lejos de su coche detrás de cualquier cosa.
- **Huyen del fuego** (`burning` en `CoverCarObstacle` + `fleeTimer`): si su cobertura (o cualquier coche a < 7.5 m) está ardiendo y a punto de explotar, abandonan la cobertura y corren lejos; nunca eligen un coche ardiendo como cobertura nueva. Si el patrullero se enciende con ellos dentro, se bajan de emergencia y huyen (antes morían sentados).
- **Persecución coherente con el auto**:
  - Nuevos estados `returning_to_car` e `in_car` en `OfficerBehaviorState` (+ campos `hasCar/carX/carZ/carYaw/boardCarRequest/fleeTimer/fleeFromX/fleeFromZ`).
  - Si te alejas > 44 m (balas ya no llegan) o huyes en vehículo (> 24 m y a > 5.5 m/s), abandonan la cobertura, corren a SU patrullero y se suben; el patrullero reanuda la persecución (`dismounted=false`).
  - Mientras persiguen en el auto NO se bajan si sigues conduciendo; se bajan cuando están cerca y el jugador ya está a pie (misma condición de siempre, pero ya sin el bug de "esperar a que mires lejos").
  - Si te alejas andando (~26 m) dejan de cubrirse y salen a dispararte; más lejos, vuelven al auto.
  - Los refuerzos no usan patrulleros que ya llevan a su oficial dentro; el cupo de oficiales a pie no cuenta a los que van en el auto; los que van dentro no se pueden tirotear (las balas las absorbe el casco) pero mueren si el auto explota.
- **HUD/minimapa**: los oficiales que van dentro del patrullero ya no duplican el marcador del auto.
- **Tests** (`policeSquad.test.ts`, +7): LOS bloqueada por coche, peek por la esquina con disparo, huida del fuego, preferencia por SU patrullero / no-cobertura ardiendo, retorno y subida al patrullero por alejamiento, retorno por huida en vehículo, abandono de cobertura a ~26 m.
- Suite completa: 202 pruebas pasando; `tsc --noEmit` y `npx vite build` sin errores.
- Pendiente: prueba visual en navegador (PC y móvil) para afinar distancias de decisión (44 m de retorno, 26 m de abandono de cobertura, 7.5 m de radio de fuego).

## Cambio v2.1 — IA policial: los oficiales YA NO abandonan su patrullero (feedback de juego real)

Problema reportado: los policías se quedan a pelear/cubrirse lejos de su auto, siguen al
sospechoso A PIE por media ciudad, y si el sospechoso se aleja (a pie o en auto) nunca
vuelven a subirse; además se sentían 100% defensivos (ni intentaban disparar).

Causas raíz encontradas y corregidas:

1. `src/game/policeSquad.ts` — remonte "ida y vuelta":
   - Antes: solo remontaban a > 44 m del sospechoso y además exigía estar a < 60 m del
     patrullero (condición que fallaba para siempre tras perseguir a pie un rato).
   - Ahora: remontan si el sospechoso se ALEJA a pie (dot velocidad·dirección > 0) a
     > 16 m, si está a > 24 m, si está fuera de alcance (> 34 m) o si huye en vehículo
     a > 15 m. Corren hasta la puerta por lejos que esté el auto (stateTimer escalado
     a la distancia, sin tope de 60 m).
2. `src/game/policeSquad.ts` — correa táctica:
   - `FOOT_LEASH_FROM_OWN_CAR = 18`: peleando a pie nunca se alejan más de 18 m de su
     patrullero; cuberturas ajenas (otros coches / cajas) solo si están a ≤ 11 m de SU
     patrullero (`COVER_LEASH_FROM_OWN_CAR`). Ya no "se van a cubrir a otros" ni se
     alejan del auto para buscar.
3. `src/game/policeSquad.ts` — bug de estado pisado:
   - `!playerSpotted && dist > 36` ya NO sobrescribe `returning_to_car` con
     `searching` (era la causa de que se pusieran a buscar a pie por el mapa en vez de
     volver al auto). Solo los oficiales SIN patrullero hacen búsqueda a pie.
4. `src/game/policeSquad.ts` — agresividad restaurada:
   - Peek bajo supresión: la puerta para asomarse a disparar exigía
     `suppressedTimer ≤ 0.15`, imposible bajo fuego dirigido (refresco de 0.8) → nunca
     disparaban. Ahora `suppressedTimer < 1.05` (responden el fuego mientras les
     apunten) y solo un impacto directo (> 1.35) los agacha de golpe.
   - En `returning_to_car` devuelven fuego al sospechoso a < 20 m (disparo en retirada).
   - Patrulla lateral y retroceso diagonal ahora alternan de lado cada ~3 m caminados
     (antes derivaban en diagonal hasta el infinito).
5. `src/game/engine.ts` — el patrullero no deja tirado a su oficial:
   - `holdAsCover` pasa a calcularse por oficial vivo a pie de ese auto: si el
     sospechoso arranca en vehículo, el patrullero queda frenado esperando a que su
     oficial se suba, y recién entonces reanuda la persecución (antes salía manejando
     solo y el oficial quedaba atrás para siempre).
   - `dismountOfficersFromCar` otorga `remountGraceTimer = 4.2 s` (histéresis) al
     bajarse, para que no bailen bajarse/subirse en bucle cuando el sospechoso se
     mueve cerca del umbral.
   - `stepPoliceOfficerAI` recibe ahora `playerVx/playerVz` (vector de velocidad del
     sospechoso) para detectar "se está alejando a pie".
6. `src/game/policeSquad.test.ts` — 5 tests de regresión nuevos:
   - Se aleja caminando → vuelve al patrullero, se sube y no se aleja del auto.
   - Huye en auto a 16 m → remonta de inmediato.
   - Pierde de vista al sospechoso lejano → vuelve al patrullero (no busca a pie).
   - Bajo fuego dirigido sostenido → responde el fuego (≥ 3 disparos en 24 s).
   - Con patrullero propio → jamás se cubre detrás de coches ajenos lejos de su auto.

Verificación: `npx tsx --test src/game/*.test.ts` → 207/207 pasando; `tsc --noEmit`
limpio; `npm run build` OK.
