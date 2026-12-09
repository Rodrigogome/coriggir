import type { SilkShape, SilkShapeKind } from './kiteCustomization';

export const BOT_SOLID_SILK_PATTERN_ID = 'seda_lisa';

export interface BotSilkPalette {
  id: string;
  label: string;
  base: string;
  primary: string;
  secondary: string;
  highlight: string;
  rodAccent: string;
}

export const BOT_SILK_PALETTES: readonly BotSilkPalette[] = [
  { id: 'jamaica_x', label: 'Preto, Amarelo & Verde', base: '#111827', primary: '#facc15', secondary: '#16a34a', highlight: '#ffffff', rodAccent: '#facc15' },
  { id: 'rosa_preto_ouro', label: 'Rosa, Preto & Amarelo', base: '#ec4899', primary: '#111827', secondary: '#facc15', highlight: '#ffffff', rodAccent: '#ec4899' },
  { id: 'roxo_limao', label: 'Roxo & Verde Limão', base: '#7c3aed', primary: '#84cc16', secondary: '#c084fc', highlight: '#ffffff', rodAccent: '#84cc16' },
  { id: 'ciano_magenta', label: 'Ciano, Magenta & Branco', base: '#06b6d4', primary: '#ec4899', secondary: '#f8fafc', highlight: '#facc15', rodAccent: '#06b6d4' },
  { id: 'royal_branco', label: 'Azul Royal & Branco', base: '#1d4ed8', primary: '#f8fafc', secondary: '#38bdf8', highlight: '#facc15', rodAccent: '#3b82f6' },
  { id: 'laranja_preto_branco', label: 'Laranja, Preto & Branco', base: '#f97316', primary: '#111827', secondary: '#f8fafc', highlight: '#facc15', rodAccent: '#f97316' },
  { id: 'vermelho_branco', label: 'Vermelho & Branco', base: '#dc2626', primary: '#f8fafc', secondary: '#111827', highlight: '#facc15', rodAccent: '#dc2626' },
  { id: 'amarelo_preto', label: 'Amarelo & Preto', base: '#facc15', primary: '#111827', secondary: '#dc2626', highlight: '#ffffff', rodAccent: '#eab308' },
  { id: 'ouro_roxo', label: 'Ouro & Roxo', base: '#7e22ce', primary: '#facc15', secondary: '#dc2626', highlight: '#ffffff', rodAccent: '#eab308' },
  { id: 'rubro_negro', label: 'Rubro-Negro', base: '#dc2626', primary: '#111827', secondary: '#f8fafc', highlight: '#facc15', rodAccent: '#dc2626' },
  { id: 'celeste_ouro', label: 'Celeste & Ouro', base: '#0284c7', primary: '#facc15', secondary: '#ffffff', highlight: '#0f172a', rodAccent: '#38bdf8' },
  { id: 'limao_preto', label: 'Limão & Preto', base: '#84cc16', primary: '#0f172a', secondary: '#fde047', highlight: '#ffffff', rodAccent: '#84cc16' },
  { id: 'brasil_ouro', label: 'Verde, Amarelo & Azul', base: '#16a34a', primary: '#facc15', secondary: '#1d4ed8', highlight: '#ef4444', rodAccent: '#22c55e' },
  { id: 'turquesa_branco', label: 'Turquesa & Branco', base: '#0d9488', primary: '#f8fafc', secondary: '#111827', highlight: '#facc15', rodAccent: '#14b8a6' },
  { id: 'preto_branco', label: 'Preto & Branco Óptico', base: '#111827', primary: '#f8fafc', secondary: '#334155', highlight: '#ef4444', rodAccent: '#f8fafc' },
  { id: 'marinho_amarelo', label: 'Azul & Dourado', base: '#1e3a8a', primary: '#eab308', secondary: '#38bdf8', highlight: '#ffffff', rodAccent: '#eab308' },
  { id: 'roxo_ciano', label: 'Roxo & Ciano', base: '#6d28d9', primary: '#06b6d4', secondary: '#f8fafc', highlight: '#facc15', rodAccent: '#22d3ee' },
  { id: 'coral_azul', label: 'Coral, Azul & Amarelo', base: '#fb7185', primary: '#1d4ed8', secondary: '#facc15', highlight: '#f8fafc', rodAccent: '#fb7185' },
  { id: 'preto_verde_neon', label: 'Preto & Verde Neon', base: '#0f172a', primary: '#22c55e', secondary: '#f8fafc', highlight: '#facc15', rodAccent: '#22c55e' },
  { id: 'lilas_grafite', label: 'Lilás & Roxo', base: '#c084fc', primary: '#581c87', secondary: '#f8fafc', highlight: '#facc15', rodAccent: '#c084fc' },
];

export interface BotSilkPatternDef {
  id: string;
  label: string;
  isSolid?: boolean;
  buildShapes: (palette: BotSilkPalette, seed: number) => SilkShape[];
}

export function mkSilkShape(
  id: string,
  kind: SilkShapeKind,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg = 0,
  scale = 1,
): SilkShape {
  return { id, kind, color, x, y, width, height, rotationDeg, scale };
}

export const BOT_SILK_PATTERNS: readonly BotSilkPatternDef[] = [
  {
    id: BOT_SOLID_SILK_PATTERN_ID,
    label: 'Seda Lisa (Uma Única Cor)',
    isSolid: true,
    buildShapes: () => [],
  },
  {
    id: 'cruz_x_diamante',
    label: 'Cruz em X com Losango',
    buildShapes: (p) => [
      mkSilkShape('cxd-x', 'saltire', p.primary, 0, 0.02, 2.0, 2.0, 0),
      mkSilkShape('cxd-dia', 'diamond', p.secondary, 0, 0.02, 0.44, 0.48, 0),
    ],
  },
  {
    id: 'cruz_x',
    label: 'Cruz em X',
    buildShapes: (p) => [
      mkSilkShape('cx-x', 'saltire', p.primary, 0, 0.02, 2.0, 2.0, 0),
    ],
  },
  {
    id: 'cruz_malta',
    label: 'Cruz de Malta',
    buildShapes: (p) => [
      mkSilkShape('cm-m', 'maltese', p.primary, 0, 0.02, 0.88, 0.88, 0),
    ],
  },
  {
    id: 'raios_duplos',
    label: 'Raios Duplos',
    buildShapes: (p) => [
      mkSilkShape('rd-l', 'bolt', p.primary, -0.30, 0.04, 0.62, 1.38, -8),
      mkSilkShape('rd-r', 'bolt', p.primary, 0.30, 0.04, 0.62, 1.38, -8),
    ],
  },
  {
    id: 'raios_triplos',
    label: 'Raios Diagonais',
    buildShapes: (p) => [
      mkSilkShape('rt-1', 'bolt', p.primary, -0.34, 0.22, 0.56, 1.05, 18),
      mkSilkShape('rt-2', 'bolt', p.primary, 0.02, 0.02, 0.64, 1.18, 18),
      mkSilkShape('rt-3', 'bolt', p.primary, 0.34, -0.20, 0.54, 1.0, 18),
    ],
  },
  {
    id: 'raios_zigzag',
    label: 'Raios Zigzag Radiais',
    buildShapes: (p) => [
      mkSilkShape('rz-1', 'bolt', p.primary, -0.32, 0.14, 0.68, 1.45, 22),
      mkSilkShape('rz-2', 'bolt', p.primary, 0.32, 0.14, 0.68, 1.45, -22),
      mkSilkShape('rz-3', 'bolt', p.primary, 0.0, -0.14, 0.58, 1.25, 0),
    ],
  },
  {
    id: 'xadrez_total',
    label: 'Xadrez Clássico',
    buildShapes: (p) => [
      mkSilkShape('xt-grid', 'checker', p.primary, 0, 0.0, 2.0, 2.0, 0),
    ],
  },
  {
    id: 'xadrez_cruz',
    label: 'Xadrez em Cruz',
    buildShapes: (p) => [
      mkSilkShape('xc-chk', 'checker', p.primary, 0, 0.0, 1.25, 1.25, 0),
      mkSilkShape('xc-cross', 'cross', p.primary, 0, 0.0, 2.0, 2.0, 0),
    ],
  },
  {
    id: 'bloco_t',
    label: 'Corte em T',
    buildShapes: (p) => [
      mkSilkShape('bt-t', 't_block', p.primary, 0, 0.0, 1.96, 1.96, 0),
    ],
  },
  {
    id: 'bloco_h',
    label: 'Corte em H',
    buildShapes: (p) => [
      mkSilkShape('bh-h', 'h_block', p.primary, 0, 0.0, 1.88, 1.88, 0),
    ],
  },
  {
    id: 'quatro_quadrantes',
    label: 'Quatro Quadrantes',
    buildShapes: (p) => [
      mkSilkShape('qq-tr', 'half', p.primary, 0.5, 0.5, 1.0, 1.0, 0),
      mkSilkShape('qq-bl', 'half', p.secondary, -0.5, -0.5, 1.0, 1.0, 0),
      mkSilkShape('qq-br', 'half', p.highlight, 0.5, -0.5, 1.0, 1.0, 0),
    ],
  },
  {
    id: 'quadrados_concentricos',
    label: 'Quadrados Concêntricos',
    buildShapes: (p) => [
      mkSilkShape('qc-rings', 'concentric_squares', p.primary, 0, 0.02, 1.48, 1.48, 0),
    ],
  },
  {
    id: 'losangos_concentricos',
    label: 'Losangos Concêntricos',
    buildShapes: (p) => [
      mkSilkShape('lc-outer', 'concentric_diamonds', p.primary, 0, 0.02, 1.56, 1.56, 0),
      mkSilkShape('lc-core', 'diamond', p.secondary, 0, 0.02, 0.24, 0.24, 0),
    ],
  },
  {
    id: 'grade_triangulos',
    label: 'Mosaico Triangular',
    buildShapes: (p) => [
      mkSilkShape('gt-lat', 'tri_lattice', p.primary, 0, 0.0, 2.0, 2.0, 0),
      mkSilkShape('gt-acc', 'diamond', p.secondary, 0, 0.02, 0.42, 0.42, 0),
    ],
  },
  {
    id: 'listras_horizontais',
    label: 'Faixas Horizontais',
    buildShapes: (p) => [
      mkSilkShape('lh-1', 'band', p.primary, 0, 0.42, 2.0, 0.24, 0),
      mkSilkShape('lh-2', 'band', p.secondary, 0, 0.04, 2.0, 0.24, 0),
      mkSilkShape('lh-3', 'band', p.primary, 0, -0.34, 2.0, 0.24, 0),
    ],
  },
  {
    id: 'listras_verticais',
    label: 'Listras Verticais',
    buildShapes: (p) => [
      mkSilkShape('lv-l', 'stripe_v', p.primary, -0.44, 0, 0.24, 2.0, 0),
      mkSilkShape('lv-c', 'stripe_v', p.secondary, 0.0, 0, 0.28, 2.0, 0),
      mkSilkShape('lv-r', 'stripe_v', p.primary, 0.44, 0, 0.24, 2.0, 0),
    ],
  },
  {
    id: 'listras_finas',
    label: 'Listras Finas Tricolores',
    buildShapes: (p) => [
      mkSilkShape('lf-a', 'pinstripes', p.primary, 0, 0, 2.0, 2.0, 0),
      mkSilkShape('lf-b', 'pinstripes', p.secondary, 0.12, 0, 1.8, 2.0, 0),
    ],
  },
  {
    id: 'faixas_diagonais',
    label: 'Faixas Diagonais',
    buildShapes: (p, seed) => {
      const ang = seed % 2 === 0 ? 38 : -38;
      return [
        mkSilkShape('fd-1', 'band', p.primary, 0, 0.44, 2.6, 0.26, ang),
        mkSilkShape('fd-2', 'band', p.secondary, 0, 0.02, 2.6, 0.26, ang),
        mkSilkShape('fd-3', 'band', p.highlight, 0, -0.40, 2.6, 0.24, ang),
      ];
    },
  },
  {
    id: 'corte_v_duplo',
    label: 'Corte em V Duplo',
    buildShapes: (p) => [
      mkSilkShape('cv-1', 'chevron', p.primary, 0, 0.24, 1.92, 0.56, 0),
      mkSilkShape('cv-2', 'chevron', p.secondary, 0, -0.18, 1.65, 0.52, 0),
    ],
  },
  {
    id: 'corte_y',
    label: 'Corte em Y Bicolor',
    buildShapes: (p) => [
      mkSilkShape('cy-l', 'band', p.primary, -0.52, 0.08, 1.25, 0.28, -32),
      mkSilkShape('cy-r', 'band', p.primary, 0.52, 0.08, 1.25, 0.28, 32),
      mkSilkShape('cy-stem', 'stripe_v', p.secondary, 0, -0.24, 0.28, 1.25, 0),
    ],
  },
  {
    id: 'estrela_seis',
    label: 'Estrela de 6 Pontas',
    buildShapes: (p) => [
      mkSilkShape('e6-star', 'hex_star', p.primary, 0, 0.04, 0.92, 0.92, 0),
      mkSilkShape('e6-core', 'diamond', p.base, 0, 0.04, 0.24, 0.24, 0),
    ],
  },
  {
    id: 'estrela_cruz',
    label: 'Cruz Estrela Emblema',
    buildShapes: (p) => [
      mkSilkShape('ec-cross-bg', 'cross', p.secondary, 0, 0.02, 2.0, 2.0, 0),
      mkSilkShape('ec-cross-in', 'cross', p.primary, 0, 0.02, 1.95, 1.95, 0, 0.72),
      mkSilkShape('ec-star', 'star', p.highlight, 0, 0.02, 0.56, 0.56, 0),
    ],
  },
  {
    id: 'cruzeiro',
    label: 'Cruz com Losango',
    buildShapes: (p) => [
      mkSilkShape('cz-cross', 'cross', p.primary, 0, 0.02, 2.0, 2.0, 0),
      mkSilkShape('cz-dia', 'diamond', p.secondary, 0, 0.02, 0.54, 0.58, 0),
    ],
  },
  {
    id: 'sol_nascente',
    label: 'Raios Solares',
    buildShapes: (p) => [
      mkSilkShape('sn-rays', 'sunburst', p.primary, 0, 0.04, 2.2, 2.2, 10),
      mkSilkShape('sn-ring', 'circle', p.secondary, 0, 0.04, 0.46, 0.46, 0),
    ],
  },
  {
    id: 'catavento_leque',
    label: 'Catavento em Leque',
    buildShapes: (p) => [
      mkSilkShape('cl-pin', 'pinwheel', p.primary, 0, 0.02, 2.0, 2.0, 18),
      mkSilkShape('cl-core', 'circle', p.secondary, 0, 0.02, 0.26, 0.26, 0),
    ],
  },
  {
    id: 'leque_vertical',
    label: 'Leque Vertical',
    buildShapes: (p) => [
      mkSilkShape('lv-mid', 'triangle', p.primary, 0, 0.02, 1.15, 1.85, 0),
      mkSilkShape('lv-in', 'triangle', p.secondary, 0, -0.02, 0.58, 1.65, 0),
    ],
  },
  {
    id: 'cantos_superiores',
    label: 'Cantos Superiores',
    buildShapes: (p) => [
      mkSilkShape('cs-tl', 'corner_tri', p.primary, -0.5, 0.5, 0.92, 0.92, 0),
      mkSilkShape('cs-tr', 'corner_tri', p.primary, 0.5, 0.5, 0.92, 0.92, -90),
    ],
  },
  {
    id: 'corte_diamante_x',
    label: 'Diamante X Simétrico',
    buildShapes: (p) => [
      mkSilkShape('cdx-x', 'saltire', p.primary, 0, 0.02, 2.0, 2.0, 0),
      mkSilkShape('cdx-out', 'diamond', p.secondary, 0, 0.02, 0.72, 0.76, 0),
      mkSilkShape('cdx-in', 'diamond', p.highlight, 0, 0.02, 0.34, 0.38, 0),
    ],
  },
  {
    id: 'chamas_tribais',
    label: 'Chamas Tribais',
    buildShapes: (p) => [
      mkSilkShape('ct-fl', 'radial_flame', p.primary, 0, 0.02, 1.88, 1.88, 0),
      mkSilkShape('ct-core', 'diamond', p.secondary, 0, 0.02, 0.36, 0.62, 0),
    ],
  },
  {
    id: 'meio_a_meio_vertical',
    label: 'Meio a Meio Vertical',
    buildShapes: (p, seed) => [
      mkSilkShape('mmv-half', 'half', p.primary, seed % 2 === 0 ? -0.5 : 0.5, 0, 1.0, 2.0, 0),
    ],
  },
  {
    id: 'corte_diamante',
    label: 'Corte Diamante',
    buildShapes: (p) => [
      mkSilkShape('cd-band', 'band', p.primary, 0, 0.18, 2.0, 0.38, 0),
      mkSilkShape('cd-stripe', 'stripe_v', p.secondary, 0, 0, 0.24, 2.0, 0),
      mkSilkShape('cd-diamond', 'diamond', p.highlight, 0, 0.02, 0.72, 0.78, 0),
      mkSilkShape('cd-core', 'diamond', p.primary, 0, 0.02, 0.34, 0.38, 0),
    ],
  },
  {
    id: 'bico_bicolor',
    label: 'Corte em V Bicolor',
    buildShapes: (p) => [
      mkSilkShape('bb-half', 'half', p.primary, -0.5, 0, 1.0, 2.0, 0),
      mkSilkShape('bb-chev-a', 'chevron', p.secondary, 0, 0.24, 1.85, 0.48, 0),
      mkSilkShape('bb-chev-b', 'chevron', p.highlight, 0, -0.14, 1.6, 0.42, 0),
    ],
  },
  {
    id: 'xadrez_morro',
    label: 'Xadrez do Morro',
    buildShapes: (p) => [
      mkSilkShape('xm-top', 'band', p.secondary, 0, 0.42, 2.0, 0.85, 0),
      mkSilkShape('xm-check', 'checker', p.primary, 0, 0.14, 1.24, 1.02, 0),
      mkSilkShape('xm-chev', 'chevron', p.highlight, 0, -0.28, 1.65, 0.42, 0),
    ],
  },
  {
    id: 'estrela_real',
    label: 'Estrela Central',
    buildShapes: (p) => [
      mkSilkShape('er-band', 'band', p.secondary, 0, 0.12, 2.0, 0.28, 0),
      mkSilkShape('er-circle', 'circle', p.primary, 0, 0.04, 0.64, 0.64, 0),
      mkSilkShape('er-star', 'star', p.highlight, 0, 0.04, 0.56, 0.56, 0),
    ],
  },
  {
    id: 'bandeira_tri',
    label: 'Bandeira Tricolor',
    buildShapes: (p) => [
      mkSilkShape('bt-top', 'band', p.primary, 0, 0.46, 2.0, 0.52, 0),
      mkSilkShape('bt-bot', 'band', p.secondary, 0, -0.44, 2.0, 0.52, 0),
      mkSilkShape('bt-circle', 'circle', p.highlight, 0, 0.02, 0.44, 0.44, 0),
    ],
  },
  {
    id: 'meia_meia',
    label: 'Meio a Meio Diagonal',
    buildShapes: (p, seed) => [
      mkSilkShape('mm-half', 'half', p.primary, seed % 2 === 0 ? -0.5 : 0.5, 0, 1.35, 2.4, seed % 2 === 0 ? 28 : -28),
      mkSilkShape('mm-dia', 'diamond', p.secondary, 0, 0.04, 0.62, 0.62, 0),
    ],
  },
  {
    id: 'circulos_concentricos',
    label: 'Círculos Concêntricos',
    buildShapes: (p) => [
      mkSilkShape('cc-rings', 'concentric_circles', p.primary, 0, 0.02, 1.56, 1.56, 0),
      mkSilkShape('cc-dot', 'circle', p.secondary, 0, 0.02, 0.24, 0.24, 0),
    ],
  },
  {
    id: 'zig_zag_duplo',
    label: 'Zigue-Zague Bicolor',
    buildShapes: (p) => [
      mkSilkShape('zz-top', 'zigzag_bars', p.primary, 0, 0.34, 2.1, 0.48, 0),
      mkSilkShape('zz-bot', 'zigzag_bars', p.primary, 0, -0.26, 2.1, 0.48, 0),
    ],
  },
  {
    id: 'rosa_dos_ventos',
    label: 'Rosa dos Ventos',
    buildShapes: (p) => [
      mkSilkShape('rv-star', 'compass_star', p.primary, 0, 0.04, 1.32, 1.32, 0),
      mkSilkShape('rv-core', 'compass_star', p.secondary, 0, 0.04, 0.68, 0.68, 22.5),
    ],
  },
  {
    id: 'arlequim_losangos',
    label: 'Arlequim Geométrico',
    buildShapes: (p) => [
      mkSilkShape('aq-grid', 'harlequin', p.primary, 0, 0.0, 2.0, 2.0, 0),
      mkSilkShape('aq-sub', 'harlequin', p.secondary, 0.25, 0.33, 2.0, 2.0, 0),
    ],
  },
  {
    id: 'corte_raio_z',
    label: 'Corte Divisão em Raio Z',
    buildShapes: (p) => [
      mkSilkShape('crz-main', 'lightning_split', p.primary, 0, 0.0, 2.0, 2.0, 0),
      mkSilkShape('crz-edge', 'bolt', p.secondary, 0.02, 0.0, 0.54, 1.55, 16),
    ],
  },
  {
    id: 'asas_diamante_central',
    label: 'Asas com Diamante Central',
    buildShapes: (p) => [
      mkSilkShape('adc-wings', 'bracket_wings', p.primary, 0, 0.02, 1.96, 1.94, 0),
      mkSilkShape('adc-dia', 'diamond', p.secondary, 0, 0.02, 0.64, 0.72, 0),
    ],
  },
  {
    id: 'leque_topo',
    label: 'Leque Superior Radial',
    buildShapes: (p) => [
      mkSilkShape('lt-fan', 'top_fan', p.primary, 0, 0.0, 2.0, 2.0, 0),
    ],
  },
  {
    id: 'pilares_diamante',
    label: 'Pilares e Diamante Central',
    buildShapes: (p) => [
      mkSilkShape('pd-l', 'diamond', p.secondary, -0.58, 0.02, 0.56, 1.55, 0),
      mkSilkShape('pd-r', 'diamond', p.secondary, 0.58, 0.02, 0.56, 1.55, 0),
      mkSilkShape('pd-c', 'diamond', p.primary, 0, 0.02, 0.68, 1.65, 0),
    ],
  },
  {
    id: 'faixas_escalonadas',
    label: 'Faixas Paralelas Duplas',
    buildShapes: (p) => [
      mkSilkShape('fe-1', 'band', p.primary, 0, 0.14, 2.5, 0.18, 36),
      mkSilkShape('fe-2', 'band', p.secondary, 0, -0.14, 2.5, 0.18, 36),
    ],
  },
  {
    id: 'v_triangulo_invertido',
    label: 'V com Triângulo Invertido',
    buildShapes: (p) => [
      mkSilkShape('vti-chev', 'chevron', p.primary, 0, 0.16, 1.92, 0.66, 0),
      mkSilkShape('vti-tri', 'triangle', p.secondary, 0, -0.26, 0.78, 0.78, 180),
    ],
  },
  {
    id: 'cruz_x_chevron',
    label: 'X Concêntrico Multifaixa',
    buildShapes: (p) => [
      mkSilkShape('cxc-bg', 'saltire', p.primary, 0, 0.02, 2.1, 2.1, 0),
      mkSilkShape('cxc-chev-a', 'chevron', p.secondary, 0, 0.42, 1.85, 0.44, 0),
      mkSilkShape('cxc-chev-b', 'chevron', p.secondary, 0, -0.38, 1.85, 0.44, 180),
    ],
  },
  {
    id: 'triangulo_base',
    label: 'Triângulo Central Bicolor',
    buildShapes: (p) => [
      mkSilkShape('tb-bot', 'band', p.secondary, 0, -0.56, 2.0, 0.92, 0),
      mkSilkShape('tb-tri', 'triangle', p.primary, 0, -0.02, 1.05, 1.18, 0),
    ],
  },
];

export function drawSilkShapeOnCanvas(
  ctx: CanvasRenderingContext2D,
  shape: SilkShape,
  size: number,
  uvAspect = 1,
): void {
  ctx.save();
  const cx = (shape.x * 0.5 + 0.5) * size;
  const cy = (0.5 - shape.y * 0.5) * size;
  ctx.translate(cx, cy);
  ctx.rotate((-shape.rotationDeg * Math.PI) / 180);

  const w = Math.max(4, shape.width * shape.scale * size * 0.5);
  const h = Math.max(4, shape.height * shape.scale * size * 0.5);
  const clampedAspect = Math.max(0.75, Math.min(1.25, uvAspect));
  const wSym = w / clampedAspect;

  ctx.fillStyle = shape.color;
  ctx.beginPath();
  let useEvenOdd = false;

  switch (shape.kind) {
    case 'band':
    case 'stripe_v':
    case 'half': {
      ctx.rect(-w * 0.5, -h * 0.5, w, h);
      break;
    }
    case 'circle': {
      ctx.ellipse(0, 0, wSym * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      break;
    }
    case 'triangle': {
      ctx.moveTo(0, -h * 0.55);
      ctx.lineTo(w * 0.52, h * 0.45);
      ctx.lineTo(-w * 0.52, h * 0.45);
      ctx.closePath();
      break;
    }
    case 'corner_tri': {
      ctx.moveTo(-w * 0.5, -h * 0.5);
      ctx.lineTo(w * 0.5, -h * 0.5);
      ctx.lineTo(-w * 0.5, h * 0.5);
      ctx.closePath();
      break;
    }
    case 'diamond': {
      ctx.moveTo(0, -h * 0.55);
      ctx.lineTo(w * 0.5, 0);
      ctx.lineTo(0, h * 0.55);
      ctx.lineTo(-w * 0.5, 0);
      ctx.closePath();
      break;
    }
    case 'star': {
      const spikes = 5;
      const rxOuter = wSym * 0.52;
      const ryOuter = h * 0.52;
      const rxInner = rxOuter * 0.42;
      const ryInner = ryOuter * 0.42;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes - Math.PI / 2;
        const rx = i % 2 === 0 ? rxOuter : rxInner;
        const ry = i % 2 === 0 ? ryOuter : ryInner;
        const px = Math.cos(ang) * rx;
        const py = Math.sin(ang) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'hex_star': {
      const rx = wSym * 0.5;
      const ry = h * 0.5;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        const px = Math.cos(a) * rx;
        const py = Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 + Math.PI / 2;
        const px = Math.cos(a) * rx;
        const py = Math.sin(a) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'chevron': {
      const tipDrop = h * 0.48;
      ctx.moveTo(-w * 0.5, -h * 0.48);
      ctx.lineTo(0, tipDrop * 0.15);
      ctx.lineTo(w * 0.5, -h * 0.48);
      ctx.lineTo(w * 0.5, h * 0.08);
      ctx.lineTo(0, h * 0.58);
      ctx.lineTo(-w * 0.5, h * 0.08);
      ctx.closePath();
      break;
    }
    case 'cross': {
      const armW = Math.max(8, w * 0.22);
      const armH = Math.max(8, h * 0.22);
      ctx.rect(-armW * 0.5, -h * 0.5, armW, h);
      ctx.rect(-w * 0.5, -armH * 0.5, w, armH);
      break;
    }
    case 'saltire': {
      const diag = Math.hypot(w, h) * 0.58;
      const arm = Math.max(8, Math.min(w, h) * 0.16);
      for (const ang of [Math.PI / 4, -Math.PI / 4]) {
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const nx = -sinA * (arm * 0.5);
        const ny = cosA * (arm * 0.5);
        const dx = cosA * diag;
        const dy = sinA * diag;
        ctx.moveTo(-dx + nx, -dy + ny);
        ctx.lineTo(dx + nx, dy + ny);
        ctx.lineTo(dx - nx, dy - ny);
        ctx.lineTo(-dx - nx, -dy - ny);
        ctx.closePath();
      }
      break;
    }
    case 'bolt': {
      ctx.moveTo(-w * 0.06, -h * 0.52);
      ctx.lineTo(w * 0.24, -h * 0.52);
      ctx.lineTo(w * 0.02, -h * 0.06);
      ctx.lineTo(w * 0.28, -h * 0.06);
      ctx.lineTo(-w * 0.16, h * 0.52);
      ctx.lineTo(-w * 0.02, h * 0.07);
      ctx.lineTo(-w * 0.28, h * 0.07);
      ctx.closePath();
      break;
    }
    case 'maltese': {
      const rOuterX = wSym * 0.5;
      const rOuterY = h * 0.5;
      const notch = 0.72;
      const flare = 0.38;
      const pts: Array<[number, number]> = [
        [0, 0],
        [-rOuterX * flare, -rOuterY],
        [0, -rOuterY * notch],
        [rOuterX * flare, -rOuterY],
        [0, 0],
        [rOuterX, -rOuterY * flare],
        [rOuterX * notch, 0],
        [rOuterX, rOuterY * flare],
        [0, 0],
        [rOuterX * flare, rOuterY],
        [0, rOuterY * notch],
        [-rOuterX * flare, rOuterY],
        [0, 0],
        [-rOuterX, rOuterY * flare],
        [-rOuterX * notch, 0],
        [-rOuterX, -rOuterY * flare],
      ];
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.closePath();
      break;
    }
    case 't_block': {
      const barH = h * 0.24;
      const stemW = w * 0.26;
      ctx.rect(-w * 0.5, -h * 0.5, w, barH);
      ctx.rect(-stemW * 0.5, -h * 0.5, stemW, h);
      break;
    }
    case 'h_block': {
      const pillarW = w * 0.22;
      const offsetX = w * 0.27;
      const barH = h * 0.24;
      ctx.rect(-offsetX - pillarW * 0.5, -h * 0.5, pillarW, h);
      ctx.rect(offsetX - pillarW * 0.5, -h * 0.5, pillarW, h);
      ctx.rect(-offsetX, -barH * 0.5, offsetX * 2, barH);
      break;
    }
    case 'quadrants': {
      ctx.rect(0, -h * 0.5, w * 0.5, h * 0.5);
      ctx.rect(-w * 0.5, 0, w * 0.5, h * 0.5);
      break;
    }
    case 'concentric_squares': {
      useEvenOdd = true;
      const steps = [0.5, 0.37, 0.25, 0.14, 0.06];
      for (const f of steps) {
        ctx.rect(-wSym * f, -h * f, wSym * f * 2, h * f * 2);
      }
      break;
    }
    case 'concentric_diamonds': {
      useEvenOdd = true;
      const steps = [0.52, 0.38, 0.25, 0.13];
      for (const f of steps) {
        ctx.moveTo(0, -h * f);
        ctx.lineTo(wSym * f, 0);
        ctx.lineTo(0, h * f);
        ctx.lineTo(-wSym * f, 0);
        ctx.closePath();
      }
      break;
    }
    case 'pinstripes': {
      const count = 6;
      const step = w / count;
      const stripeW = step * 0.44;
      const x0 = -w * 0.5 + step * 0.28;
      for (let i = 0; i < count; i++) {
        ctx.rect(x0 + i * step, -h * 0.5, stripeW, h);
      }
      break;
    }
    case 'tri_lattice': {
      const grid = 4;
      const cw = w / grid;
      const ch = h / grid;
      const x0 = -w * 0.5;
      const y0 = -h * 0.5;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const lx = x0 + c * cw;
          const ly = y0 + r * ch;
          if ((r + c) % 2 === 0) {
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx + cw, ly);
            ctx.lineTo(lx, ly + ch);
          } else {
            ctx.moveTo(lx + cw, ly);
            ctx.lineTo(lx + cw, ly + ch);
            ctx.lineTo(lx, ly + ch);
          }
          ctx.closePath();
        }
      }
      break;
    }
    case 'pinwheel': {
      const sectors = 8;
      const rad = Math.hypot(w, h) * 0.55;
      for (let i = 0; i < sectors; i += 2) {
        const a0 = (i * Math.PI * 2) / sectors;
        const a1 = ((i + 1) * Math.PI * 2) / sectors;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * rad, Math.sin(a0) * rad);
        ctx.lineTo(Math.cos(a1) * rad, Math.sin(a1) * rad);
        ctx.closePath();
      }
      break;
    }
    case 'radial_flame': {
      for (const sx of [-1, 1]) {
        ctx.moveTo(sx * w * 0.04, -h * 0.48);
        ctx.quadraticCurveTo(sx * w * 0.24, -h * 0.22, sx * w * 0.14, 0);
        ctx.quadraticCurveTo(sx * w * 0.34, -h * 0.16, sx * w * 0.48, -h * 0.44);
        ctx.quadraticCurveTo(sx * w * 0.42, h * 0.06, sx * w * 0.22, h * 0.26);
        ctx.quadraticCurveTo(sx * w * 0.14, h * 0.08, sx * w * 0.04, h * 0.48);
        ctx.closePath();
      }
      break;
    }
    case 'checker': {
      const grid = w > size * 0.72 && h > size * 0.72 ? 6 : 4;
      const cellW = w / grid;
      const cellH = h / grid;
      const x0 = -w * 0.5;
      const y0 = -h * 0.5;
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          if ((r + c) % 2 === 0) {
            ctx.rect(x0 + c * cellW, y0 + r * cellH, cellW + 0.5, cellH + 0.5);
          }
        }
      }
      break;
    }
    case 'sunburst': {
      const rays = 8;
      const rx = w * 0.65;
      const ry = h * 0.65;
      for (let i = 0; i < rays; i++) {
        const a0 = (i * Math.PI * 2) / rays;
        const a1 = a0 + Math.PI / (rays * 1.35);
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * rx, Math.sin(a0) * ry);
        ctx.lineTo(Math.cos(a1) * rx, Math.sin(a1) * ry);
        ctx.closePath();
      }
      break;
    }
    case 'frame_border': {
      const thick = Math.max(10, Math.min(w, h) * 0.14);
      ctx.rect(-w * 0.5, -h * 0.5, w, thick);
      ctx.rect(-w * 0.5, h * 0.5 - thick, w, thick);
      ctx.rect(-w * 0.5, -h * 0.5, thick, h);
      ctx.rect(w * 0.5 - thick, -h * 0.5, thick, h);
      break;
    }
    case 'concentric_circles': {
      useEvenOdd = true;
      const steps = [0.5, 0.37, 0.25, 0.13];
      for (const f of steps) {
        ctx.moveTo(wSym * f, 0);
        ctx.ellipse(0, 0, wSym * f, h * f, 0, 0, Math.PI * 2);
      }
      break;
    }
    case 'zigzag_bars': {
      const teeth = 5;
      const step = w / teeth;
      const amp = h * 0.28;
      const bandHalf = h * 0.36;
      for (let i = 0; i <= teeth * 2; i++) {
        const px = -w * 0.5 + i * (step * 0.5);
        const py = -bandHalf + (i % 2 === 0 ? -amp : amp);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = teeth * 2; i >= 0; i--) {
        const px = -w * 0.5 + i * (step * 0.5);
        const py = bandHalf + (i % 2 === 0 ? -amp : amp);
        ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'compass_star': {
      const spikes = 8;
      const rxMajor = wSym * 0.52;
      const ryMajor = h * 0.52;
      const rxMinor = wSym * 0.34;
      const ryMinor = h * 0.34;
      const rxInner = wSym * 0.14;
      const ryInner = h * 0.14;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes - Math.PI / 2;
        const isTip = i % 2 === 0;
        const isMajor = (i >> 1) % 2 === 0;
        const rx = isTip ? (isMajor ? rxMajor : rxMinor) : rxInner;
        const ry = isTip ? (isMajor ? ryMajor : ryMinor) : ryInner;
        const px = Math.cos(ang) * rx;
        const py = Math.sin(ang) * ry;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'harlequin': {
      const cols = 4;
      const rows = 3;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const dcx = -w * 0.5 + (c + 0.5) * cw;
          const dcy = -h * 0.5 + (r + 0.5) * ch;
          ctx.moveTo(dcx, dcy - ch * 0.5);
          ctx.lineTo(dcx + cw * 0.48, dcy);
          ctx.lineTo(dcx, dcy + ch * 0.5);
          ctx.lineTo(dcx - cw * 0.48, dcy);
          ctx.closePath();
        }
      }
      break;
    }
    case 'lightning_split': {
      ctx.moveTo(-w * 0.5, -h * 0.5);
      ctx.lineTo(w * 0.38, -h * 0.5);
      ctx.lineTo(-w * 0.06, -h * 0.08);
      ctx.lineTo(w * 0.24, -h * 0.08);
      ctx.lineTo(-w * 0.34, h * 0.5);
      ctx.lineTo(-w * 0.5, h * 0.5);
      ctx.closePath();
      break;
    }
    case 'bracket_wings': {
      for (const sx of [-1, 1]) {
        ctx.moveTo(sx * w * 0.5, -h * 0.5);
        ctx.lineTo(sx * w * 0.12, -h * 0.16);
        ctx.lineTo(sx * w * 0.24, 0);
        ctx.lineTo(sx * w * 0.12, h * 0.16);
        ctx.lineTo(sx * w * 0.5, h * 0.5);
        ctx.closePath();
      }
      break;
    }
    case 'top_fan': {
      const wedges = 7;
      const apexY = -h * 0.5;
      const spanX = w * 0.9;
      for (let i = 0; i < wedges; i += 2) {
        const x0 = -spanX + (i * spanX * 2) / wedges;
        const x1 = -spanX + ((i + 1) * spanX * 2) / wedges;
        ctx.moveTo(0, apexY);
        ctx.lineTo(x0, h * 0.68);
        ctx.lineTo(x1, h * 0.68);
        ctx.closePath();
      }
      break;
    }
  }

  ctx.fill(useEvenOdd ? 'evenodd' : 'nonzero');
  ctx.restore();
}
