import * as THREE from 'three';

/** Capa que la cámara no renderiza: las luces "fuente" viven aquí y no cuestan GPU. */
const SOURCE_LAYER = 31;
const _pos = new THREE.Vector3();
const _cam = new THREE.Vector3();

/**
 * Número FIJO de luces puntuales reales. Three.js recompila los shaders cada vez que cambia
 * la cantidad de luces visibles (tirón en el móvil). Aquí las luces del juego solo describen
 * color/intensidad/posición, y las más importantes se copian cada frame a estas luces reales.
 */
export class LightPool {
  private readonly real: THREE.PointLight[] = [];
  private readonly scores: number[] = [];

  constructor(scene: THREE.Scene, size: number) {
    for (let i = 0; i < size; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 1);
      scene.add(light);
      this.real.push(light);
      this.scores.push(0);
    }
  }

  begin(camera: THREE.Camera): void {
    camera.getWorldPosition(_cam);
    for (let i = 0; i < this.real.length; i++) {
      this.scores[i] = 0;
      this.real[i].intensity = 0;
    }
  }

  offer(source: THREE.PointLight | undefined, priority = 1): void {
    if (!source) return;
    source.layers.set(SOURCE_LAYER);
    if (source.intensity <= 0) return;
    for (let o: THREE.Object3D | null = source; o; o = o.parent) {
      if (!o.visible) return;
    }
    source.getWorldPosition(_pos);
    const range = source.distance || 20;
    const dist = _pos.distanceTo(_cam);
    if (dist > range + 45) return;
    const score = (priority * source.intensity * range) / (1 + (dist / range) ** 2);

    let weakest = 0;
    for (let i = 1; i < this.scores.length; i++) {
      if (this.scores[i] < this.scores[weakest]) weakest = i;
    }
    if (score <= this.scores[weakest]) return;
    this.scores[weakest] = score;
    const target = this.real[weakest];
    target.position.copy(_pos);
    target.color.copy(source.color);
    target.intensity = source.intensity;
    target.distance = source.distance;
    target.decay = source.decay;
  }
}
