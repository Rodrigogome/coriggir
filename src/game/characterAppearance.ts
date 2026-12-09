export type SkinToneId =
  | 'clara_rosada'
  | 'bege_claro'
  | 'morena_clara'
  | 'parda_quente'
  | 'morena_media'
  | 'retinta'
  | 'retinta_profunda';

export type FacialHairId =
  | 'liso'
  | 'barba_ralinha'
  | 'cavanhaque'
  | 'bigode'
  | 'barba_cheia';

export type EyeColorId =
  | 'castanho_escuro'
  | 'castanho_mel'
  | 'verde'
  | 'azul'
  | 'preto';

export type HairStyleId =
  | 'careca'
  | 'degrade_militar'
  | 'curto_social'
  | 'topete_ondulado'
  | 'moicano_disfarcado'
  | 'cacheado_medio'
  | 'afro_black'
  | 'franja_skater'
  | 'trancas_nago'
  | 'coque_samurai';

export type HatStyleId =
  | 'none'
  | 'bone_aba_curva'
  | 'bone_aba_reta'
  | 'bone_para_tras'
  | 'chapeu_sol'
  | 'bucket_hat';

export type TopStyleId = 'camiseta' | 'mangalonga' | 'regata';

export type BottomStyleId =
  | 'short_tactel'
  | 'bermuda_jeans'
  | 'calca_jeans'
  | 'calca_jogger';

export type ShoeStyleId =
  | 'chinelo'
  | 'tenis_skate'
  | 'tenis_esportivo'
  | 'tenis_cano_alto'
  | 'descalco';

export interface PlayerAppearanceConfig {
  skinToneId: SkinToneId;
  skinHexOverride?: string;
  facialHairId: FacialHairId;
  eyeColorId: EyeColorId;
  hairStyleId: HairStyleId;
  hairColorHex: string;
  hatStyleId: HatStyleId;
  hatColorHex: string;
  topStyleId: TopStyleId;
  topColorHex: string;
  bottomStyleId: BottomStyleId;
  bottomColorHex: string;
  shoeStyleId: ShoeStyleId;
  shoeColorHex: string;
}

export interface SkinTonePreset {
  id: SkinToneId;
  label: string;
  skinHex: string;
  palmHex: string;
  lipHex: string;
  nailHex: string;
}

export const SKIN_TONE_PRESETS: readonly SkinTonePreset[] = [
  {
    id: 'clara_rosada',
    label: 'Clara Rosada',
    skinHex: '#e7beab',
    palmHex: '#efc9b8',
    lipHex: '#b97870',
    nailHex: '#dfbeb3',
  },
  {
    id: 'bege_claro',
    label: 'Bege Clara',
    skinHex: '#d5a484',
    palmHex: '#dfb195',
    lipHex: '#a46458',
    nailHex: '#d6aea0',
  },
  {
    id: 'morena_clara',
    label: 'Morena Clara',
    skinHex: '#bf8966',
    palmHex: '#cb9979',
    lipHex: '#8d5547',
    nailHex: '#c89b8b',
  },
  {
    id: 'parda_quente',
    label: 'Parda Quente',
    skinHex: '#a36b47',
    palmHex: '#b47d5a',
    lipHex: '#764639',
    nailHex: '#ba8d7c',
  },
  {
    id: 'morena_media',
    label: 'Morena Bronzeada',
    skinHex: '#8a5336',
    palmHex: '#9d6748',
    lipHex: '#63382c',
    nailHex: '#ae806e',
  },
  {
    id: 'retinta',
    label: 'Retinta',
    skinHex: '#673b24',
    palmHex: '#7c4d35',
    lipHex: '#4b291f',
    nailHex: '#946a58',
  },
  {
    id: 'retinta_profunda',
    label: 'Retinta Escura',
    skinHex: '#4a2918',
    palmHex: '#623a27',
    lipHex: '#3a1f17',
    nailHex: '#7e5848',
  },
];

export const FACIAL_HAIR_OPTIONS: ReadonlyArray<{ id: FacialHairId; label: string }> = [
  { id: 'liso', label: 'Sem Barba' },
  { id: 'barba_ralinha', label: 'Barba Rala' },
  { id: 'cavanhaque', label: 'Cavanhaque' },
  { id: 'bigode', label: 'Bigode' },
  { id: 'barba_cheia', label: 'Barba Cheia' },
];

export const EYE_COLOR_OPTIONS: ReadonlyArray<{
  id: EyeColorId;
  label: string;
  hex: string;
}> = [
  { id: 'castanho_escuro', label: 'Castanho Escuro', hex: '#2e1d14' },
  { id: 'castanho_mel', label: 'Mel', hex: '#7a4b23' },
  { id: 'verde', label: 'Verde', hex: '#2f6b47' },
  { id: 'azul', label: 'Azul', hex: '#2b5f8f' },
  { id: 'preto', label: 'Preto', hex: '#141314' },
];

export const HAIR_STYLE_OPTIONS: ReadonlyArray<{
  id: HairStyleId;
  label: string;
  shortDesc: string;
}> = [
  { id: 'careca', label: 'Raspado Zero', shortDesc: 'Liso sem volume' },
  { id: 'degrade_militar', label: 'Degradê Militar', shortDesc: 'Baixo na régua' },
  { id: 'curto_social', label: 'Curto Social', shortDesc: 'Clássico alinhado' },
  { id: 'topete_ondulado', label: 'Topete Ondulado', shortDesc: 'Volume frontal' },
  { id: 'moicano_disfarcado', label: 'Moicano Cria', shortDesc: 'Crista texturizada' },
  { id: 'cacheado_medio', label: 'Cacheado Médio', shortDesc: 'Cachos naturais' },
  { id: 'afro_black', label: 'Black Power', shortDesc: 'Afro volumoso' },
  { id: 'franja_skater', label: 'Franja Skater', shortDesc: 'Caimento lateral' },
  { id: 'trancas_nago', label: 'Tranças Nagô', shortDesc: 'Riscas trançadas' },
  { id: 'coque_samurai', label: 'Coque Samurai', shortDesc: 'Preso atrás' },
];

export const HAIR_COLOR_SWATCHES: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Preto', hex: '#161618' },
  { label: 'Castanho Escuro', hex: '#322119' },
  { label: 'Castanho Claro', hex: '#63432c' },
  { label: 'Loiro Natural', hex: '#b68c4d' },
  { label: 'Nevou Platinado', hex: '#d8dadf' },
  { label: 'Ruivo', hex: '#943c22' },
  { label: 'Azul Cria', hex: '#2563eb' },
  { label: 'Vermelho Fogo', hex: '#b91c1c' },
  { label: 'Roxo', hex: '#7c3aed' },
  { label: 'Grisalho', hex: '#7c8490' },
];

export const HAT_STYLE_OPTIONS: ReadonlyArray<{
  id: HatStyleId;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: 'Sem Chapéu', desc: 'Cabelo livre' },
  { id: 'bone_aba_curva', label: 'Boné Aba Curva', desc: 'Clássico 6 gomos' },
  { id: 'bone_aba_reta', label: 'Boné Aba Reta', desc: 'Estilo urbano' },
  { id: 'bone_para_tras', label: 'Boné Pra Trás', desc: 'Aba invertida' },
  { id: 'chapeu_sol', label: 'Chapéu de Sol', desc: 'Aba larga + proteção nuca' },
  { id: 'bucket_hat', label: 'Bucket Hat', desc: 'Chapéu pescador curto' },
];

export const TOP_STYLE_OPTIONS: ReadonlyArray<{
  id: TopStyleId;
  label: string;
  desc: string;
}> = [
  { id: 'camiseta', label: 'Camiseta', desc: 'Gola redonda manga curta' },
  { id: 'mangalonga', label: 'Manga Longa', desc: 'Cobre até os punhos' },
  { id: 'regata', label: 'Regata', desc: 'Sem mangas, ombros livres' },
];

export const BOTTOM_STYLE_OPTIONS: ReadonlyArray<{
  id: BottomStyleId;
  label: string;
  desc: string;
}> = [
  { id: 'short_tactel', label: 'Short Tactel', desc: 'Leve com cordão' },
  { id: 'bermuda_jeans', label: 'Bermuda Jeans', desc: 'Jeans até o joelho' },
  { id: 'calca_jeans', label: 'Calça Jeans', desc: 'Comprida tradicional' },
  { id: 'calca_jogger', label: 'Calça Jogger', desc: 'Moletom com punho' },
];

export const SHOE_STYLE_OPTIONS: ReadonlyArray<{
  id: ShoeStyleId;
  label: string;
  desc: string;
}> = [
  { id: 'chinelo', label: 'Chinelo de Dedo', desc: 'Tira em Y clássica' },
  { id: 'tenis_skate', label: 'Tênis Skate', desc: 'Sola reta e cadarço' },
  { id: 'tenis_esportivo', label: 'Tênis Esportivo', desc: 'Entressola aerodinâmica' },
  { id: 'tenis_cano_alto', label: 'Tênis Cano Alto', desc: 'Cano alto urbano' },
  { id: 'descalco', label: 'Descalço', desc: 'Pé no chão' },
];

export const APPAREL_COLOR_SWATCHES: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Preto Carvão', hex: '#1e222a' },
  { label: 'Branco Off', hex: '#e7e8ec' },
  { label: 'Cinza Mescla', hex: '#6b7280' },
  { label: 'Azul Royal', hex: '#2563eb' },
  { label: 'Azul Marinho', hex: '#1e3a5f' },
  { label: 'Jeans Médio', hex: '#3b5d85' },
  { label: 'Jeans Claro', hex: '#6889ad' },
  { label: 'Vermelho', hex: '#dc2626' },
  { label: 'Vinho', hex: '#7f1d1d' },
  { label: 'Amarelo Ouro', hex: '#eab308' },
  { label: 'Laranja', hex: '#ea580c' },
  { label: 'Verde Bandeira', hex: '#15803d' },
  { label: 'Verde Militar', hex: '#3f523a' },
  { label: 'Cáqui / Areia', hex: '#a89375' },
  { label: 'Roxo', hex: '#6d28d9' },
  { label: 'Rosa Choque', hex: '#db2777' },
];

export const CHARACTER_APPEARANCE_STORAGE_KEY =
  'rei_da_pipa_character_appearance_v1';

export function createDefaultPlayerAppearance(): PlayerAppearanceConfig {
  return {
    skinToneId: 'parda_quente',
    facialHairId: 'liso',
    eyeColorId: 'castanho_escuro',
    hairStyleId: 'degrade_militar',
    hairColorHex: '#161618',
    hatStyleId: 'bone_aba_curva',
    hatColorHex: '#1e222a',
    topStyleId: 'camiseta',
    topColorHex: '#e7e8ec',
    bottomStyleId: 'bermuda_jeans',
    bottomColorHex: '#3b5d85',
    shoeStyleId: 'chinelo',
    shoeColorHex: '#1e222a',
  };
}

function isValidHex(hex: unknown): hex is string {
  return typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

function clampHex(hex: unknown, fallback: string): string {
  return isValidHex(hex) ? hex.trim().toLowerCase() : fallback;
}

export function getSkinTonePreset(id: SkinToneId): SkinTonePreset {
  return (
    SKIN_TONE_PRESETS.find((t) => t.id === id) ?? SKIN_TONE_PRESETS[3]
  );
}

export function resolveSkinColors(cfg: PlayerAppearanceConfig): {
  skinHex: string;
  palmHex: string;
  lipHex: string;
  nailHex: string;
} {
  const preset = getSkinTonePreset(cfg.skinToneId);
  if (cfg.skinHexOverride && isValidHex(cfg.skinHexOverride)) {
    return {
      skinHex: cfg.skinHexOverride,
      palmHex: blendHex(cfg.skinHexOverride, '#f4cbb8', 0.22),
      lipHex: blendHex(cfg.skinHexOverride, '#5b2824', 0.36),
      nailHex: blendHex(cfg.skinHexOverride, '#e8cfc6', 0.38),
    };
  }
  return {
    skinHex: preset.skinHex,
    palmHex: preset.palmHex,
    lipHex: preset.lipHex,
    nailHex: preset.nailHex,
  };
}

export function blendHex(hexA: string, hexB: string, t: number): string {
  const clampedT = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const rr = Math.round(ar + (br - ar) * clampedT);
  const rg = Math.round(ag + (bg - ag) * clampedT);
  const rb = Math.round(ab + (bb - ab) * clampedT);
  return `#${((1 << 24) | (rr << 16) | (rg << 8) | rb).toString(16).slice(1)}`;
}

export function sanitizePlayerAppearance(
  raw: Partial<PlayerAppearanceConfig> | null | undefined,
): PlayerAppearanceConfig {
  const def = createDefaultPlayerAppearance();
  if (!raw || typeof raw !== 'object') return def;

  const skinValid = SKIN_TONE_PRESETS.some((s) => s.id === raw.skinToneId);
  const facialValid = FACIAL_HAIR_OPTIONS.some((f) => f.id === raw.facialHairId);
  const eyeValid = EYE_COLOR_OPTIONS.some((e) => e.id === raw.eyeColorId);
  const hairValid = HAIR_STYLE_OPTIONS.some((h) => h.id === raw.hairStyleId);
  const hatValid = HAT_STYLE_OPTIONS.some((h) => h.id === raw.hatStyleId);
  const topValid = TOP_STYLE_OPTIONS.some((t) => t.id === raw.topStyleId);
  const bottomValid = BOTTOM_STYLE_OPTIONS.some((b) => b.id === raw.bottomStyleId);
  const shoeValid = SHOE_STYLE_OPTIONS.some((s) => s.id === raw.shoeStyleId);

  return {
    skinToneId: skinValid ? raw.skinToneId! : def.skinToneId,
    skinHexOverride: isValidHex(raw.skinHexOverride)
      ? raw.skinHexOverride.trim().toLowerCase()
      : undefined,
    facialHairId: facialValid ? raw.facialHairId! : def.facialHairId,
    eyeColorId: eyeValid ? raw.eyeColorId! : def.eyeColorId,
    hairStyleId: hairValid ? raw.hairStyleId! : def.hairStyleId,
    hairColorHex: clampHex(raw.hairColorHex, def.hairColorHex),
    hatStyleId: hatValid ? raw.hatStyleId! : def.hatStyleId,
    hatColorHex: clampHex(raw.hatColorHex, def.hatColorHex),
    topStyleId: topValid ? raw.topStyleId! : def.topStyleId,
    topColorHex: clampHex(raw.topColorHex, def.topColorHex),
    bottomStyleId: bottomValid ? raw.bottomStyleId! : def.bottomStyleId,
    bottomColorHex: clampHex(raw.bottomColorHex, def.bottomColorHex),
    shoeStyleId: shoeValid ? raw.shoeStyleId! : def.shoeStyleId,
    shoeColorHex: clampHex(raw.shoeColorHex, def.shoeColorHex),
  };
}

export function loadSavedPlayerAppearance(): PlayerAppearanceConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultPlayerAppearance();
  }
  try {
    const raw = window.localStorage.getItem(CHARACTER_APPEARANCE_STORAGE_KEY);
    if (!raw) return createDefaultPlayerAppearance();
    return sanitizePlayerAppearance(JSON.parse(raw));
  } catch {
    return createDefaultPlayerAppearance();
  }
}

export function savePlayerAppearance(
  cfg: PlayerAppearanceConfig,
): PlayerAppearanceConfig {
  const clean = sanitizePlayerAppearance(cfg);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        CHARACTER_APPEARANCE_STORAGE_KEY,
        JSON.stringify(clean),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}

function hashSeedString(seedStr: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function makeDeterministicRng(seedStr: string): () => number {
  let s = hashSeedString(seedStr) || 0x9e3779b9;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pickFrom<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function randomizePlayerAppearance(
  rng: () => number = Math.random,
): PlayerAppearanceConfig {
  const skin = pickFrom(SKIN_TONE_PRESETS, rng);
  const facialHair = pickFrom(FACIAL_HAIR_OPTIONS, rng);
  const eye = pickFrom(EYE_COLOR_OPTIONS, rng);
  const hairStyle = pickFrom(HAIR_STYLE_OPTIONS, rng);
  const hairColor = pickFrom(HAIR_COLOR_SWATCHES, rng);
  const hatStyle = pickFrom(HAT_STYLE_OPTIONS, rng);
  const hatColor = pickFrom(APPAREL_COLOR_SWATCHES, rng);
  const topStyle = pickFrom(TOP_STYLE_OPTIONS, rng);
  const topColor = pickFrom(APPAREL_COLOR_SWATCHES, rng);
  const bottomStyle = pickFrom(BOTTOM_STYLE_OPTIONS, rng);
  const bottomColor = pickFrom(APPAREL_COLOR_SWATCHES, rng);
  const shoeStyle = pickFrom(SHOE_STYLE_OPTIONS, rng);
  const shoeColor = pickFrom(APPAREL_COLOR_SWATCHES, rng);

  return sanitizePlayerAppearance({
    skinToneId: skin.id,
    facialHairId: facialHair.id,
    eyeColorId: eye.id,
    hairStyleId: hairStyle.id,
    hairColorHex: hairColor.hex,
    hatStyleId: hatStyle.id,
    hatColorHex: hatColor.hex,
    topStyleId: topStyle.id,
    topColorHex: topColor.hex,
    bottomStyleId: bottomStyle.id,
    bottomColorHex: bottomColor.hex,
    shoeStyleId: shoeStyle.id,
    shoeColorHex: shoeColor.hex,
  });
}

/**
 * Generates a unique, fixed, deterministic appearance for any bot/xepeiro from its ID/name,
 * honoring optional legacy placement colors (shirtHex/shortsHex/capHex/skinHex) when provided.
 * Never mutates during gameplay because it depends strictly on creation-time seed/specs.
 */
export function generateBotAppearanceFromSeed(
  seedStr: string,
  overrides?: {
    skinHex?: string;
    shirtHex?: string;
    shortsHex?: string;
    capHex?: string;
    preferBikeShoe?: boolean;
  },
): PlayerAppearanceConfig {
  const rng = makeDeterministicRng(seedStr);

  // Match closest skinToneId if skinHex provided, else pick deterministically
  let skinToneId = pickFrom(SKIN_TONE_PRESETS, rng).id;
  const skinHexOverride = isValidHex(overrides?.skinHex)
    ? overrides!.skinHex!.trim().toLowerCase()
    : undefined;
  if (!skinHexOverride) {
    skinToneId = pickFrom(SKIN_TONE_PRESETS, rng).id;
  }

  const facialHairId = pickFrom(FACIAL_HAIR_OPTIONS, rng).id;
  const eyeColorId = pickFrom(EYE_COLOR_OPTIONS, rng).id;
  const hairStyleId = pickFrom(HAIR_STYLE_OPTIONS, rng).id;
  // Bias natural hair colors ~75% of bots, stylized dye ~25%
  const hairColorHex =
    rng() < 0.78
      ? pickFrom(HAIR_COLOR_SWATCHES.slice(0, 6), rng).hex
      : pickFrom(HAIR_COLOR_SWATCHES, rng).hex;

  // Variety of headwear (about 68% wear cap/hat, 32% bare hair)
  const hatRoll = rng();
  let hatStyleId: HatStyleId = 'none';
  if (overrides?.capHex && hatRoll < 0.85) {
    const hatModels: HatStyleId[] = [
      'bone_aba_curva',
      'bone_aba_reta',
      'bone_para_tras',
      'chapeu_sol',
      'bucket_hat',
    ];
    hatStyleId = pickFrom(hatModels, rng);
  } else if (hatRoll < 0.68) {
    const hatModels: HatStyleId[] = [
      'bone_aba_curva',
      'bone_aba_reta',
      'bone_para_tras',
      'chapeu_sol',
      'bucket_hat',
    ];
    hatStyleId = pickFrom(hatModels, rng);
  }
  const hatColorHex = clampHex(
    overrides?.capHex,
    pickFrom(APPAREL_COLOR_SWATCHES, rng).hex,
  );

  const topStyleId = pickFrom(TOP_STYLE_OPTIONS, rng).id;
  const topColorHex = clampHex(
    overrides?.shirtHex,
    pickFrom(APPAREL_COLOR_SWATCHES, rng).hex,
  );

  const bottomStyleId = pickFrom(BOTTOM_STYLE_OPTIONS, rng).id;
  const bottomColorHex = clampHex(
    overrides?.shortsHex,
    pickFrom(APPAREL_COLOR_SWATCHES, rng).hex,
  );

  const shoePool: ShoeStyleId[] = overrides?.preferBikeShoe
    ? ['tenis_skate', 'tenis_esportivo', 'tenis_cano_alto', 'chinelo']
    : ['chinelo', 'tenis_skate', 'tenis_esportivo', 'tenis_cano_alto', 'chinelo'];
  const shoeStyleId = pickFrom(shoePool, rng);
  const shoeColorHex = pickFrom(APPAREL_COLOR_SWATCHES, rng).hex;

  return sanitizePlayerAppearance({
    skinToneId,
    skinHexOverride,
    facialHairId,
    eyeColorId,
    hairStyleId,
    hairColorHex,
    hatStyleId,
    hatColorHex,
    topStyleId,
    topColorHex,
    bottomStyleId,
    bottomColorHex,
    shoeStyleId,
    shoeColorHex,
  });
}
