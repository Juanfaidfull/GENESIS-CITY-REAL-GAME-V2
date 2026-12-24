import {
  CharacterConfig,
  cloneLoadout,
  createEmptyLoadout,
  DEFAULT_MORPHS,
} from '../character/types';

export const WARDROBE_POS = { x: 1.5, y: 0, z: 18.8 } as const;
export const WARDROBE_INTERACT_RADIUS = 3.2;

const STORAGE_KEY = 'genesis_hero_config_v1';

export function createDefaultHeroConfig(): CharacterConfig {
  const c = createEmptyLoadout();
  c.shirt = { styleId: 'tshirt', colorHex: '#252a34', materialId: 'cotton' };
  c.pants = { styleId: 'jeans', colorHex: '#263a54', materialId: 'denim' };
  c.shoes = { styleId: 'sneakers', colorHex: '#1f232b', materialId: 'leather' };
  return {
    gender: 'male',
    skinToneId: 'warm',
    eyeColorId: 'hazel',
    baseFinish: 'underwear',
    morphs: { ...DEFAULT_MORPHS, bodyType: 'athletic', heightScale: 1.0 },
    hairStyle: 'short',
    beardStyle: 'none',
    mustacheStyle: 'none',
    hairColorHex: '#1e1a18',
    hairGrayscale: false,
    clothing: c,
  };
}

export function cloneCharacterConfig(src: CharacterConfig): CharacterConfig {
  return {
    ...src,
    morphs: { ...src.morphs },
    clothing: cloneLoadout(src.clothing ?? createEmptyLoadout()),
  };
}

export function loadSavedHeroConfig(): CharacterConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultHeroConfig();
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultHeroConfig();
    const parsed = JSON.parse(raw) as Partial<CharacterConfig>;
    if (!parsed || typeof parsed !== 'object') return createDefaultHeroConfig();
    const base = createDefaultHeroConfig();
    const mergedClothing = cloneLoadout(base.clothing ?? createEmptyLoadout());
    if (parsed.clothing && typeof parsed.clothing === 'object') {
      for (const k of Object.keys(mergedClothing) as Array<keyof typeof mergedClothing>) {
        const incoming = parsed.clothing[k];
        if (incoming && typeof incoming === 'object') {
          mergedClothing[k] = { ...mergedClothing[k], ...incoming } as never;
        }
      }
    }
    return {
      gender: parsed.gender === 'female' ? 'female' : 'male',
      skinToneId: typeof parsed.skinToneId === 'string' ? parsed.skinToneId : base.skinToneId,
      eyeColorId: typeof parsed.eyeColorId === 'string' ? parsed.eyeColorId : base.eyeColorId,
      baseFinish: parsed.baseFinish === 'mannequin' ? 'mannequin' : 'underwear',
      morphs: {
        ...base.morphs,
        ...(parsed.morphs && typeof parsed.morphs === 'object' ? parsed.morphs : {}),
      },
      hairStyle: typeof parsed.hairStyle === 'string' ? parsed.hairStyle : base.hairStyle,
      beardStyle: typeof parsed.beardStyle === 'string' ? parsed.beardStyle : base.beardStyle,
      mustacheStyle:
        typeof parsed.mustacheStyle === 'string' ? parsed.mustacheStyle : base.mustacheStyle,
      hairColorHex:
        typeof parsed.hairColorHex === 'string' ? parsed.hairColorHex : base.hairColorHex,
      hairGrayscale: Boolean(parsed.hairGrayscale),
      clothing: mergedClothing,
    } as CharacterConfig;
  } catch {
    return createDefaultHeroConfig();
  }
}

export function saveHeroConfig(config: CharacterConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function isNearWardrobe(playerX: number, playerZ: number): boolean {
  const dx = playerX - WARDROBE_POS.x;
  const dz = playerZ - WARDROBE_POS.z;
  return dx * dx + dz * dz <= WARDROBE_INTERACT_RADIUS * WARDROBE_INTERACT_RADIUS;
}
