# GÉNESIS (`GENESIS-REAL-GAME`)

Motor de acción y mundo abierto en primera y tercera persona estilo GTA construido con **Three.js**, **TypeScript**, **React 19** y **Vite**, con físicas de vehículos en 3D, deformación estructural, balística por raycasting, rig anatómico de 76 huesos, sistema de ragdoll e IA policial.

> **Documentación técnica completa y guía de continuación para IA:** ver [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md).

## Características Principales

- **Físicas Realistas de Vehículos (`src/game/physics.ts`)**:
  - Soporte 3D en 4 ruedas sobre rampas, bordes y esquinas con reacción natural del peso sin hundimientos ni teletransportes.
  - Colisiones 2D orientadas (OBB vs AABB) contra estructuras y coche-coche (`resolveCarPair`) con transferencia angular, deformación de chasis y compresión de suspensión.
  - Pinchazos por rueda (`triggerTireBlowout`), vuelcos completos en *pitch* y *roll* con aplastamiento de techo, incendio progresivo con iluminación dinámica y explosiones en movimiento con restos físicos sincronizados.
- **Arsenal de 9 Armas (`src/game/weaponMeshes.ts`, `src/components/WeaponWheel.tsx`)**:
  - Puños, Bate, Palanca, Pistola 9mm, Revólver .357, Subfusil MP, Escopeta, Rifle AK-47 y Rifle Francotirador táctico con mira ADS (`20°` FOV).
  - Balística exacta sobre carrocería (`bodyGroup`) y llantas mediante `THREE.Raycaster`.
- **Personaje 1ª/3ª Persona y Parkour (`src/game/characterRig76.ts`, `src/game/handPose76.ts`, `src/game/ragdoll.ts`)**:
  - Rig de 76 huesos con agarre ergonómico por arma y anclaje exacto en escalada de columnas/muros.
  - Sistema de ragdoll reactivo a atropellos y explosiones con recuperación suave.
- **Controles Desktop + Móvil (`src/components/MobileControls.tsx`)**:
  - Teclado/ratón con Pointer Lock y controles táctiles completos para móviles.

## Comandos

```bash
# Instalar dependencias
npm install

# Ejecutar en desarrollo (http://localhost:3000)
npm run dev

# Ejecutar suite completa de pruebas unitarias (82 tests)
npx --yes tsx --test src/game/*.test.ts

# Verificar tipos TypeScript
npm run lint

# Generar build de producción
npm run build
```

## Estructura Principal

- `src/game/engine.ts` — Loop principal, renderizado Three.js, cámara, entrada y raycasting.
- `src/game/physics.ts` — Físicas puras de jugador, vehículos, rampas, bordes, colisiones OBB y escombros.
- `src/game/damage.ts` & `src/game/models.ts` — Deformación 3D unificada de carrocería e interiores.
- `src/game/weaponMeshes.ts` — Modelos 3D procedurales de armas.
- `src/game/characterRig76.ts` & `src/game/handPose76.ts` — Cinemática de 76 huesos y agarres.
- `src/game/police.ts`, `src/game/npc.ts`, `src/game/ragdoll.ts` — IA policial, NPCs y ragdoll.
- `docs/PROJECT_STATUS.md` — Estado detallado del proyecto, invariantes y hoja de ruta para continuar el desarrollo.
