import type {
  BotPlacementSpec,
  CollectorBotPlacementSpec,
  HouseSpec,
  PoleSpec,
  RoadSegmentSpec,
  TerrainModKind,
  TerrainModSpec,
  TreeSpec,
  WallSpec,
  WireLinkSpec,
  WorldMapDocument,
  WorldPropSpec,
  XepeiroPlacementSpec,
} from './types';
import { cloneWorldMapDocument } from './worldMapData';

export type EditorCategoryId =
  | 'casas'
  | 'arvores'
  | 'ruas'
  | 'estradas_terra'
  | 'postes_fios'
  | 'muros_calcadas'
  | 'terrenos_montanhas'
  | 'lojas_barracas'
  | 'decoracao_festival'
  | 'moveis_estruturas'
  | 'iluminacao'
  | 'bots'
  | 'xepeiros'
  | 'outros';

export type EditorEntityKind =
  | 'house'
  | 'tree'
  | 'pole'
  | 'wire'
  | 'asphalt'
  | 'dirt'
  | 'sidewalk'
  | 'wall'
  | 'prop'
  | 'terrain'
  | 'bot'
  | 'xepeiro'
  | 'collector_bot';

export interface EditorSelection {
  kind: EditorEntityKind;
  id: string;
}

export interface EditorCatalogItem {
  id: string;
  category: EditorCategoryId;
  label: string;
  description: string;
  entityKind: EditorEntityKind;
  presetKey: string;
}

export const EDITOR_CATEGORIES: Array<{
  id: EditorCategoryId;
  label: string;
}> = [
  { id: 'casas', label: 'Casas' },
  { id: 'arvores', label: 'Árvores' },
  { id: 'ruas', label: 'Ruas' },
  { id: 'estradas_terra', label: 'Estradas de terra' },
  { id: 'postes_fios', label: 'Postes e fios' },
  { id: 'muros_calcadas', label: 'Muros e calçadas' },
  { id: 'terrenos_montanhas', label: 'Terrenos e montanhas' },
  { id: 'lojas_barracas', label: 'Lojas e barracas' },
  { id: 'decoracao_festival', label: 'Decoração do Festival' },
  { id: 'moveis_estruturas', label: 'Móveis e estruturas' },
  { id: 'iluminacao', label: 'Iluminação' },
  { id: 'outros', label: 'Objetos diversos' },
  { id: 'bots', label: 'Bots' },
  { id: 'xepeiros', label: 'Xepeiros' },
];

export const EDITOR_CATALOG: EditorCatalogItem[] = [
  // Casas
  {
    id: 'house-terrea',
    category: 'casas',
    label: 'Casa Térrea Colonial',
    description: 'Residência térrea com varanda e telha de barro',
    entityKind: 'house',
    presetKey: 'terrea',
  },
  {
    id: 'house-sobrado',
    category: 'casas',
    label: 'Sobrado com Laje',
    description: '2 andares com sacada e caixa d’água azul',
    entityKind: 'house',
    presetKey: 'sobrado',
  },
  {
    id: 'house-geminada',
    category: 'casas',
    label: 'Casas Geminadas',
    description: 'Sobrado duplo tradicional de bairro',
    entityKind: 'house',
    presetKey: 'geminada',
  },
  {
    id: 'house-comercio',
    category: 'casas',
    label: 'Comércio / Bar',
    description: 'Fachada com porta de aço e toldo colorido',
    entityKind: 'house',
    presetKey: 'comercio',
  },
  {
    id: 'house-galpao',
    category: 'casas',
    label: 'Galpão / Oficina',
    description: 'Construção ampla com portão alto e Brasilit',
    entityKind: 'house',
    presetKey: 'galpao',
  },
  {
    id: 'house-favela',
    category: 'casas',
    label: 'Casa de Tijolo / Morro',
    description: 'Casa de laje estilo favela com tijolo baiano',
    entityKind: 'house',
    presetKey: 'favela',
  },
  {
    id: 'house-favela-mista',
    category: 'casas',
    label: 'Sobrado Misto de Morro',
    description: 'Térreo de tijolo com pilares e andar superior rebocado',
    entityKind: 'house',
    presetKey: 'favela_mista',
  },
  {
    id: 'house-puxadinho',
    category: 'casas',
    label: 'Casa com Puxadinho',
    description: 'Casa térrea assimétrica com anexo lateral e telhado misto',
    entityKind: 'house',
    presetKey: 'puxadinho',
  },
  {
    id: 'house-sobrado-varanda',
    category: 'casas',
    label: 'Sobrado Varandão',
    description: '2 andares amplo com varanda superior e pilares',
    entityKind: 'house',
    presetKey: 'sobrado_varanda',
  },
  {
    id: 'house-casarao',
    category: 'casas',
    label: 'Casarão Brasileiro',
    description: 'Residência ampla com varanda coberta e platibanda',
    entityKind: 'house',
    presetKey: 'casarao',
  },
  {
    id: 'house-vila',
    category: 'casas',
    label: 'Casa de Vila / Platibanda',
    description: 'Fachada tradicional com cornija, soleira e venezianas',
    entityKind: 'house',
    presetKey: 'vila',
  },
  {
    id: 'house-laje-escada',
    category: 'casas',
    label: 'Casa com Laje e Escada',
    description: 'Laje acessível por escada de madeira apoiada na parede',
    entityKind: 'house',
    presetKey: 'laje_escada',
  },

  // Árvores
  {
    id: 'tree-mango',
    category: 'arvores',
    label: 'Mangueira',
    description: 'Árvore frondosa clássica de quintal e calçada',
    entityKind: 'tree',
    presetKey: 'mango',
  },
  {
    id: 'tree-ipe',
    category: 'arvores',
    label: 'Ipê Amarelo',
    description: 'Copa amarela vibrante para praças e avenidas',
    entityKind: 'tree',
    presetKey: 'ipe',
  },
  {
    id: 'tree-palm',
    category: 'arvores',
    label: 'Coqueiro',
    description: 'Palmeira alta tropical',
    entityKind: 'tree',
    presetKey: 'palm',
  },

  // Ruas
  {
    id: 'road-asphalt-24',
    category: 'ruas',
    label: 'Rua Asfaltada (24m)',
    description: 'Trecho padrão de rua asfaltada girável',
    entityKind: 'asphalt',
    presetKey: 'asphalt_24',
  },
  {
    id: 'road-asphalt-50',
    category: 'ruas',
    label: 'Avenida Asfaltada (50m)',
    description: 'Avenida larga com faixa amarela tracejada',
    entityKind: 'asphalt',
    presetKey: 'asphalt_50',
  },
  {
    id: 'road-plaza-asphalt',
    category: 'ruas',
    label: 'Largo Asfaltado (18x18m)',
    description: 'Cruzamento ou largo de asfalto',
    entityKind: 'asphalt',
    presetKey: 'asphalt_plaza',
  },

  // Estradas de terra
  {
    id: 'road-dirt-30',
    category: 'estradas_terra',
    label: 'Estrada de Terra (30m)',
    description: 'Estrada de chão batido que acompanha o relevo',
    entityKind: 'dirt',
    presetKey: 'dirt_30',
  },
  {
    id: 'road-dirt-60',
    category: 'estradas_terra',
    label: 'Estradão Rural (60m)',
    description: 'Estrada longa de terra para serra e terrenos',
    entityKind: 'dirt',
    presetKey: 'dirt_60',
  },
  {
    id: 'road-alley-22',
    category: 'estradas_terra',
    label: 'Viela / Beco (22m)',
    description: 'Passagem estreita pavimentada entre casas',
    entityKind: 'dirt',
    presetKey: 'alley_22',
  },

  // Postes e fios
  {
    id: 'pole-simple',
    category: 'postes_fios',
    label: 'Poste de Energia',
    description: 'Poste de concreto com luminária e cruzeta',
    entityKind: 'pole',
    presetKey: 'pole_simple',
  },
  {
    id: 'pole-transformer',
    category: 'postes_fios',
    label: 'Poste com Transformador',
    description: 'Poste reforçado com tambor transformador',
    entityKind: 'pole',
    presetKey: 'pole_transformer',
  },
  {
    id: 'wire-connect',
    category: 'postes_fios',
    label: 'Conectar Fio Elétrico',
    description: 'Clique em 2 postes para ligar os fios entre eles',
    entityKind: 'wire',
    presetKey: 'wire_connect',
  },
  {
    id: 'wire-disconnect',
    category: 'postes_fios',
    label: 'Remover Fios do Poste',
    description: 'Clique em 2 postes (ou 1 poste) para desconectar fios',
    entityKind: 'wire',
    presetKey: 'wire_disconnect',
  },

  // Muros e calçadas
  {
    id: 'wall-alvenaria',
    category: 'muros_calcadas',
    label: 'Muro de Alvenaria',
    description: 'Muro rebocado e pintado para quintais',
    entityKind: 'wall',
    presetKey: 'alvenaria',
  },
  {
    id: 'wall-portao',
    category: 'muros_calcadas',
    label: 'Muro com Portão',
    description: 'Muro com vão de passagem e portão aberto',
    entityKind: 'wall',
    presetKey: 'portao',
  },
  {
    id: 'wall-tijolo',
    category: 'muros_calcadas',
    label: 'Muro de Tijolo',
    description: 'Muro de tijolo baiano aparente',
    entityKind: 'wall',
    presetKey: 'tijolo',
  },
  {
    id: 'wall-grade',
    category: 'muros_calcadas',
    label: 'Muro com Grade',
    description: 'Mureta baixa com gradil de ferro',
    entityKind: 'wall',
    presetKey: 'grade',
  },
  {
    id: 'wall-madeira',
    category: 'muros_calcadas',
    label: 'Cerca de Madeira',
    description: 'Cerca rústica para terrenos e estradas de terra',
    entityKind: 'wall',
    presetKey: 'madeira',
  },
  {
    id: 'sidewalk-20',
    category: 'muros_calcadas',
    label: 'Calçada de Concreto',
    description: 'Trecho de calçada elevada (20m)',
    entityKind: 'sidewalk',
    presetKey: 'sidewalk_20',
  },

  // Terrenos e montanhas
  {
    id: 'terrain-mountain',
    category: 'terrenos_montanhas',
    label: 'Criar Montanha',
    description: 'Elevação rochosa alta com picos naturais',
    entityKind: 'terrain',
    presetKey: 'mountain',
  },
  {
    id: 'terrain-hill',
    category: 'terrenos_montanhas',
    label: 'Criar Morro Suave',
    description: 'Colina verde arredondada explorável',
    entityKind: 'terrain',
    presetKey: 'hill',
  },
  {
    id: 'terrain-raise',
    category: 'terrenos_montanhas',
    label: 'Elevar Terreno',
    description: 'Levanta suavemente o relevo sob o cursor',
    entityKind: 'terrain',
    presetKey: 'raise',
  },
  {
    id: 'terrain-lower',
    category: 'terrenos_montanhas',
    label: 'Rebaixar Terreno',
    description: 'Escava vale ou depressão no terreno',
    entityKind: 'terrain',
    presetKey: 'lower',
  },
  {
    id: 'terrain-flatten',
    category: 'terrenos_montanhas',
    label: 'Nivelar Terreno',
    description: 'Achata área circular para construir casas e praças',
    entityKind: 'terrain',
    presetKey: 'flatten',
  },

  // Lojas e barracas
  {
    id: 'prop-kite-stall',
    category: 'lojas_barracas',
    label: 'Barraca Loja de Pipas',
    description: 'Barraca brasileira com lona listrada, balcão, carretéis e pipas coloridas expostas',
    entityKind: 'prop',
    presetKey: 'kite_stall',
  },
  {
    id: 'prop-support-tent',
    category: 'lojas_barracas',
    label: 'Barraca de Apoio',
    description: 'Barraca coberta com mesa de apoio, caixa térmica e galão de água',
    entityKind: 'prop',
    presetKey: 'support_tent',
  },

  // Decoração do Festival
  {
    id: 'prop-festival-flags',
    category: 'decoracao_festival',
    label: 'Bandeirinhas Coloridas',
    description: 'Postes com cordão de bandeirinhas coloridas suspensas',
    entityKind: 'prop',
    presetKey: 'festival_flags',
  },
  {
    id: 'prop-festival-banner',
    category: 'decoracao_festival',
    label: 'Faixa de Festival',
    description: 'Faixa larga de Festival de Pipas em postes altos',
    entityKind: 'prop',
    presetKey: 'festival_banner',
  },
  {
    id: 'prop-festival-balloons',
    category: 'decoracao_festival',
    label: 'Balões e Enfeites',
    description: 'Arranjo colorido de balões festivos sobre pedestal',
    entityKind: 'prop',
    presetKey: 'festival_balloons',
  },
  {
    id: 'prop-festival-sign',
    category: 'decoracao_festival',
    label: 'Placa de Sinalização',
    description: 'Totem com setas indicativas para arena, barracas e estacionamento',
    entityKind: 'prop',
    presetKey: 'festival_sign',
  },
  {
    id: 'prop-decorative-drums',
    category: 'decoracao_festival',
    label: 'Tambores Decorativos',
    description: 'Conjunto de 3 tambores metálicos pintados para demarcação e visual',
    entityKind: 'prop',
    presetKey: 'decorative_drums',
  },
  {
    id: 'prop-speaker-stack',
    category: 'decoracao_festival',
    label: 'Caixas de Som',
    description: 'Torre dupla de caixas de som PA para arena de festival',
    entityKind: 'prop',
    presetKey: 'speaker_stack',
  },

  // Móveis e estruturas
  {
    id: 'prop-festival-table-chairs',
    category: 'moveis_estruturas',
    label: 'Mesas e Cadeiras',
    description: 'Conjunto de mesa com toalha e 4 cadeiras para área de convivência',
    entityKind: 'prop',
    presetKey: 'festival_table_chairs',
  },
  {
    id: 'prop-festival-gazebo',
    category: 'moveis_estruturas',
    label: 'Tenda de Festival',
    description: 'Tenda sanfonada 3,4x3,4m com cobertura em pirâmide e passagem livre',
    entityKind: 'prop',
    presetKey: 'festival_gazebo',
  },
  {
    id: 'prop-festival-barrier',
    category: 'moveis_estruturas',
    label: 'Cerca / Divisória',
    description: 'Gradil metálico de contenção para organizar setores e filas',
    entityKind: 'prop',
    presetKey: 'festival_barrier',
  },
  {
    id: 'prop-bench',
    category: 'moveis_estruturas',
    label: 'Banco de Praça',
    description: 'Banco de madeira com pés de concreto',
    entityKind: 'prop',
    presetKey: 'bench',
  },
  {
    id: 'prop-goal',
    category: 'moveis_estruturas',
    label: 'Trave de Futebol',
    description: 'Gol metálico com rede para campinhos',
    entityKind: 'prop',
    presetKey: 'soccer_goal',
  },
  {
    id: 'prop-field',
    category: 'moveis_estruturas',
    label: 'Campo de Terra',
    description: 'Campinho demarcado com linhas de cal',
    entityKind: 'prop',
    presetKey: 'soccer_field',
  },
  {
    id: 'prop-bus-stop',
    category: 'moveis_estruturas',
    label: 'Ponto de Ônibus',
    description: 'Abrigo coberto com vidro e banco',
    entityKind: 'prop',
    presetKey: 'bus_stop',
  },
  {
    id: 'prop-water-tower',
    category: 'moveis_estruturas',
    label: 'Caixa d’Água Elevada',
    description: 'Torre comunitária de abastecimento',
    entityKind: 'prop',
    presetKey: 'water_tower',
  },

  // Iluminação
  {
    id: 'prop-decorative-lights',
    category: 'iluminacao',
    label: 'Varal de Luzes Decorativas',
    description: 'Postes com cordão de lâmpadas quentes para iluminar o festival',
    entityKind: 'prop',
    presetKey: 'decorative_lights',
  },
  {
    id: 'prop-festival-spotlight',
    category: 'iluminacao',
    label: 'Refletor de Festival',
    description: 'Tripé com refletores duplos para destacar barracas e arena',
    entityKind: 'prop',
    presetKey: 'festival_spotlight',
  },

  // Objetos diversos
  {
    id: 'prop-crates',
    category: 'outros',
    label: 'Caixas e Engradados',
    description: 'Pilha de caixas e engradados de madeira para apoio e cenário',
    entityKind: 'prop',
    presetKey: 'crate_stack',
  },
  {
    id: 'prop-trash',
    category: 'outros',
    label: 'Lixeira Urbana',
    description: 'Lixeira azul de rua para praças e eventos',
    entityKind: 'prop',
    presetKey: 'trash_bin',
  },
  {
    id: 'prop-rock',
    category: 'outros',
    label: 'Pedra / Rocha',
    description: 'Matacão de granito para morros e encostas',
    entityKind: 'prop',
    presetKey: 'rock',
  },

  // Bots (Pipeiros posicionados manualmente)
  {
    id: 'bot-pipao-latao',
    category: 'bots',
    label: 'Bot Pipa Latão-Festival',
    description: 'Pipeiro exclusivo de pipão Latão grande, varetas bambu/fibra, rabiolão 50–80m e linha colorida fina',
    entityKind: 'bot',
    presetKey: 'pipao_latao',
  },
  {
    id: 'bot-aleatorio',
    category: 'bots',
    label: 'Bot Pipa Aleatória',
    description: 'Pipeiro com pipa, estampa, varetas e rabiola totalmente aleatórias entre os modelos permitidos',
    entityKind: 'bot',
    presetKey: 'aleatorio',
  },
  {
    id: 'bot-coletor-pipao-carro',
    category: 'bots',
    label: 'Bot Coletor de Pipão — Carro',
    description: 'Patrulha o canavial de carro, estaciona ao achar pipão voado, sai a pé com marimba e recolhe sem teleporte',
    entityKind: 'collector_bot',
    presetKey: 'coletor_pipao_gol',
  },

  // Xepeiros (Categoria separada e independente)
  {
    id: 'xepeiro-pe-1',
    category: 'xepeiros',
    label: 'Xepeiro a Pé · Bermudas',
    description: 'Xepeiro correndo a pé pronto para buscar pipas avoadas',
    entityKind: 'xepeiro',
    presetKey: 'xepeiro_pe_1',
  },
  {
    id: 'xepeiro-pe-2',
    category: 'xepeiros',
    label: 'Xepeiro do Morro · Boné',
    description: 'Xepeiro ágil de camiseta verde e boné para encostas',
    entityKind: 'xepeiro',
    presetKey: 'xepeiro_pe_2',
  },
  {
    id: 'xepeiro-bike-1',
    category: 'xepeiros',
    label: 'Xepeiro de Bike · Azul',
    description: 'Xepeiro montado em bicicleta BMX para ruas e praças',
    entityKind: 'xepeiro',
    presetKey: 'xepeiro_bike_1',
  },
  {
    id: 'xepeiro-bike-2',
    category: 'xepeiros',
    label: 'Xepeiro de Bike · Vermelho',
    description: 'Xepeiro ciclista com bicicleta vermelha e boné amarelo',
    entityKind: 'xepeiro',
    presetKey: 'xepeiro_bike_2',
  },
];

let editorUidSeq = 1;
export function nextEditorId(prefix: string): string {
  editorUidSeq += 1;
  return `${prefix}-ed-${Date.now().toString(36)}-${editorUidSeq}`;
}

export function createHouseFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): HouseSpec {
  const id = nextEditorId('house');
  switch (presetKey) {
    case 'sobrado':
      return {
        id,
        x,
        z,
        baseY,
        width: 9.2,
        depth: 8.6,
        height: 3.35,
        rotationY,
        wallColor: '#f3d8a3',
        trimColor: '#faf6ee',
        accentColor: '#1f4e79',
        roofStyle: 'laje',
        stories: 2,
        hasWaterTank: true,
        hasBalcony: true,
        hasGarage: true,
        styleVariant: 'sobrado',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'geminada':
      return {
        id,
        x,
        z,
        baseY,
        width: 11.4,
        depth: 8.2,
        height: 3.3,
        rotationY,
        wallColor: '#e7f0ea',
        trimColor: '#ffffff',
        accentColor: '#1e6b52',
        roofStyle: 'colonial',
        stories: 2,
        hasWaterTank: true,
        hasBalcony: false,
        styleVariant: 'geminada',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'comercio':
      return {
        id,
        x,
        z,
        baseY,
        width: 10.2,
        depth: 8.5,
        height: 3.7,
        rotationY,
        wallColor: '#f5e1a4',
        trimColor: '#fffdf7',
        accentColor: '#b93829',
        roofStyle: 'laje',
        stories: 1,
        hasWaterTank: true,
        hasAwning: true,
        styleVariant: 'comercio',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'galpao':
      return {
        id,
        x,
        z,
        baseY,
        width: 13.5,
        depth: 10.5,
        height: 4.3,
        rotationY,
        wallColor: '#d9dde3',
        trimColor: '#334155',
        accentColor: '#1d4ed8',
        roofStyle: 'brasilit',
        stories: 1,
        hasWaterTank: false,
        styleVariant: 'galpao',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'favela':
      return {
        id,
        x,
        z,
        baseY,
        width: 6.4,
        depth: 5.8,
        height: 3.05,
        rotationY,
        wallColor: '#d28b62',
        trimColor: '#e2e8f0',
        accentColor: '#2563eb',
        roofStyle: 'laje',
        stories: 2,
        hasWaterTank: true,
        isBrickExposed: true,
        styleVariant: 'favela',
        region: 'favela',
      };
    case 'favela_mista':
      return {
        id,
        x,
        z,
        baseY,
        width: 7.0,
        depth: 6.2,
        height: 3.05,
        rotationY,
        wallColor: '#e9b44c',
        trimColor: '#e4dfd3',
        accentColor: '#1f4e79',
        roofStyle: 'laje',
        stories: 2,
        hasWaterTank: true,
        hasBalcony: true,
        styleVariant: 'favela_mista',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'puxadinho':
      return {
        id,
        x,
        z,
        baseY,
        width: 9.8,
        depth: 7.6,
        height: 3.25,
        rotationY,
        wallColor: '#df977a',
        trimColor: '#f7f4ec',
        accentColor: '#8f3026',
        roofStyle: 'colonial',
        stories: 1,
        hasWaterTank: true,
        styleVariant: 'puxadinho',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'sobrado_varanda':
      return {
        id,
        x,
        z,
        baseY,
        width: 10.4,
        depth: 8.8,
        height: 3.35,
        rotationY,
        wallColor: '#bfd5e2',
        trimColor: '#ffffff',
        accentColor: '#1f4e79',
        roofStyle: 'colonial',
        stories: 2,
        hasWaterTank: true,
        hasBalcony: true,
        hasGarage: true,
        styleVariant: 'sobrado_varanda',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'casarao':
      return {
        id,
        x,
        z,
        baseY,
        width: 12.0,
        depth: 9.4,
        height: 3.6,
        rotationY,
        wallColor: '#edd6b4',
        trimColor: '#faf6ee',
        accentColor: '#2b6b4c',
        roofStyle: 'platibanda',
        stories: 1,
        hasWaterTank: true,
        hasVeranda: true,
        hasGarage: true,
        styleVariant: 'casarao',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'vila':
      return {
        id,
        x,
        z,
        baseY,
        width: 8.0,
        depth: 8.2,
        height: 3.45,
        rotationY,
        wallColor: '#c7decb',
        trimColor: '#f7f4ec',
        accentColor: '#0f766e',
        roofStyle: 'platibanda',
        stories: 1,
        hasWaterTank: false,
        styleVariant: 'vila',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'laje_escada':
      return {
        id,
        x,
        z,
        baseY,
        width: 8.6,
        depth: 7.8,
        height: 3.2,
        rotationY,
        wallColor: '#e9b44c',
        trimColor: '#f7f4ec',
        accentColor: '#1f4e79',
        roofStyle: 'laje',
        stories: 2,
        hasWaterTank: false,
        isWalkableLaje: true,
        hasLadder: true,
        ladderSide: 'front',
        styleVariant: z < -210 ? 'favela_mista' : 'sobrado',
        region: z < -210 ? 'favela' : 'bairro',
      };
    case 'terrea':
    default:
      return {
        id,
        x,
        z,
        baseY,
        width: 8.8,
        depth: 7.8,
        height: 3.35,
        rotationY,
        wallColor: '#f2ece1',
        trimColor: '#ffffff',
        accentColor: '#b93829',
        roofStyle: 'colonial',
        stories: 1,
        hasWaterTank: true,
        hasVeranda: true,
        styleVariant: 'terrea',
        region: z < -210 ? 'favela' : 'bairro',
      };
  }
}

export function createTreeFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): TreeSpec {
  const kind: TreeSpec['kind'] =
    presetKey === 'palm' ? 'palm' : presetKey === 'ipe' ? 'ipe' : 'mango';
  return {
    id: nextEditorId('tree'),
    x,
    z,
    baseY,
    kind,
    scale: kind === 'palm' ? 1.15 : 1.08,
    rotationY,
  };
}

export function createPoleFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): PoleSpec {
  return {
    id: nextEditorId('pole'),
    x,
    z,
    baseY,
    rotationY,
    hasTransformer: presetKey === 'pole_transformer',
  };
}

export function createRoadFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): { bucket: 'asphaltRoads' | 'dirtRoads' | 'sidewalks'; spec: RoadSegmentSpec } {
  const id = nextEditorId('road');
  switch (presetKey) {
    case 'asphalt_50':
      return {
        bucket: 'asphaltRoads',
        spec: {
          id,
          name: 'Avenida Editada',
          kind: 'asphalt',
          x,
          z,
          baseY,
          width: 50,
          length: 10.5,
          rotationY,
        },
      };
    case 'asphalt_plaza':
      return {
        bucket: 'asphaltRoads',
        spec: {
          id,
          name: 'Largo Asfaltado',
          kind: 'asphalt',
          x,
          z,
          baseY,
          width: 18,
          length: 18,
          rotationY,
        },
      };
    case 'dirt_30':
      return {
        bucket: 'dirtRoads',
        spec: {
          id,
          name: 'Estrada de Terra',
          kind: 'dirt',
          x,
          z,
          baseY,
          width: 6.8,
          length: 30,
          rotationY,
          followTerrain: true,
        },
      };
    case 'dirt_60':
      return {
        bucket: 'dirtRoads',
        spec: {
          id,
          name: 'Estradão de Terra',
          kind: 'dirt',
          x,
          z,
          baseY,
          width: 7.4,
          length: 60,
          rotationY,
          followTerrain: true,
        },
      };
    case 'alley_22':
      return {
        bucket: 'dirtRoads',
        spec: {
          id,
          name: 'Viela',
          kind: 'alley',
          x,
          z,
          baseY,
          width: 3.4,
          length: 22,
          rotationY,
          followTerrain: true,
        },
      };
    case 'sidewalk_20':
      return {
        bucket: 'sidewalks',
        spec: {
          id,
          name: 'Calçada',
          kind: 'sidewalk',
          x,
          z,
          baseY,
          width: 20,
          length: 3.2,
          rotationY,
        },
      };
    case 'asphalt_24':
    default:
      return {
        bucket: 'asphaltRoads',
        spec: {
          id,
          name: 'Rua Asfaltada',
          kind: 'asphalt',
          x,
          z,
          baseY,
          width: 24,
          length: 8.6,
          rotationY,
        },
      };
  }
}

export function createWallFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): WallSpec {
  const id = nextEditorId('wall');
  if (presetKey === 'portao') {
    return {
      id,
      x,
      z,
      baseY,
      length: 12,
      height: 2.0,
      thickness: 0.28,
      rotationY,
      style: 'alvenaria',
      color: '#e5dccb',
      hasGate: true,
    };
  }
  if (presetKey === 'tijolo') {
    return {
      id,
      x,
      z,
      baseY,
      length: 10,
      height: 1.9,
      thickness: 0.28,
      rotationY,
      style: 'tijolo',
      color: '#b85c38',
      hasGate: false,
    };
  }
  if (presetKey === 'grade') {
    return {
      id,
      x,
      z,
      baseY,
      length: 10,
      height: 2.0,
      thickness: 0.24,
      rotationY,
      style: 'grade',
      color: '#e2e8f0',
      hasGate: false,
    };
  }
  if (presetKey === 'madeira') {
    return {
      id,
      x,
      z,
      baseY,
      length: 10,
      height: 1.4,
      thickness: 0.2,
      rotationY,
      style: 'madeira',
      color: '#8b5a34',
      hasGate: false,
    };
  }
  return {
    id,
    x,
    z,
    baseY,
    length: 10,
    height: 1.95,
    thickness: 0.28,
    rotationY,
    style: 'alvenaria',
    color: '#dfd6c5',
    hasGate: false,
  };
}

const PROP_KIND_SET = new Set<WorldPropSpec['kind']>([
  'bench',
  'soccer_goal',
  'soccer_field',
  'bus_stop',
  'water_tower',
  'rock',
  'crate_stack',
  'trash_bin',
  'kite_stall',
  'support_tent',
  'festival_flags',
  'festival_banner',
  'festival_balloons',
  'festival_sign',
  'decorative_drums',
  'speaker_stack',
  'festival_table_chairs',
  'festival_gazebo',
  'festival_barrier',
  'decorative_lights',
  'festival_spotlight',
]);

const PROP_DEFAULT_COLORS: Partial<Record<WorldPropSpec['kind'], string>> = {
  kite_stall: '#dc2626',
  support_tent: '#0284c7',
  festival_banner: '#2563eb',
  decorative_drums: '#2563eb',
  festival_table_chairs: '#f8fafc',
  festival_gazebo: '#2563eb',
  festival_barrier: '#f59e0b',
};

export function supportsPropColorCustomization(kind: WorldPropSpec['kind']): boolean {
  return Boolean(PROP_DEFAULT_COLORS[kind]);
}

export function getPropDisplayName(kind: WorldPropSpec['kind']): string {
  switch (kind) {
    case 'kite_stall':
      return 'Barraca Loja de Pipas';
    case 'support_tent':
      return 'Barraca de Apoio';
    case 'festival_flags':
      return 'Bandeirinhas Coloridas';
    case 'festival_banner':
      return 'Faixa de Festival';
    case 'festival_balloons':
      return 'Balões e Enfeites';
    case 'festival_sign':
      return 'Placa de Sinalização';
    case 'decorative_drums':
      return 'Tambores Decorativos';
    case 'speaker_stack':
      return 'Caixas de Som';
    case 'festival_table_chairs':
      return 'Mesas e Cadeiras';
    case 'festival_gazebo':
      return 'Tenda de Festival';
    case 'festival_barrier':
      return 'Cerca / Divisória';
    case 'decorative_lights':
      return 'Varal de Luzes';
    case 'festival_spotlight':
      return 'Refletor de Festival';
    case 'bench':
      return 'Banco de Praça';
    case 'soccer_goal':
      return 'Trave de Futebol';
    case 'soccer_field':
      return 'Campo de Terra';
    case 'bus_stop':
      return 'Ponto de Ônibus';
    case 'water_tower':
      return 'Caixa d’Água';
    case 'crate_stack':
      return 'Caixas e Engradados';
    case 'trash_bin':
      return 'Lixeira';
    case 'rock':
      return 'Pedra / Rocha';
    default:
      return kind;
  }
}

export function getPropBoundingDimensions(
  prop: Pick<WorldPropSpec, 'kind' | 'scale' | 'width' | 'length'>,
): { width: number; depth: number; height: number } {
  const s = prop.scale ?? 1;
  switch (prop.kind) {
    case 'kite_stall':
      return { width: 4.5 * s, depth: 2.8 * s, height: 2.75 * s };
    case 'support_tent':
      return { width: 3.5 * s, depth: 2.5 * s, height: 2.6 * s };
    case 'festival_flags':
      return { width: 5.8 * s, depth: 0.7 * s, height: 3.4 * s };
    case 'festival_banner':
      return { width: 6.0 * s, depth: 0.7 * s, height: 3.7 * s };
    case 'decorative_lights':
      return { width: 5.4 * s, depth: 0.7 * s, height: 3.35 * s };
    case 'festival_gazebo':
      return { width: 3.5 * s, depth: 3.5 * s, height: 3.1 * s };
    case 'festival_table_chairs':
      return { width: 2.1 * s, depth: 2.1 * s, height: 1.0 * s };
    case 'festival_barrier':
      return { width: 2.9 * s, depth: 0.65 * s, height: 1.15 * s };
    case 'festival_balloons':
      return { width: 1.2 * s, depth: 1.2 * s, height: 2.85 * s };
    case 'festival_sign':
      return { width: 1.4 * s, depth: 0.8 * s, height: 2.4 * s };
    case 'decorative_drums':
      return { width: 1.45 * s, depth: 1.3 * s, height: 1.0 * s };
    case 'speaker_stack':
      return { width: 1.1 * s, depth: 0.9 * s, height: 1.85 * s };
    case 'festival_spotlight':
      return { width: 1.15 * s, depth: 0.95 * s, height: 3.0 * s };
    case 'soccer_goal':
      return { width: 5.2 * s, depth: 1.8 * s, height: 2.45 * s };
    case 'soccer_field':
      return { width: prop.width ?? 28, depth: prop.length ?? 20, height: 0.25 };
    case 'water_tower':
      return { width: 3.2 * s, depth: 3.2 * s, height: 10.5 * s };
    case 'bus_stop':
      return { width: 3.2 * s, depth: 1.8 * s, height: 2.65 * s };
    case 'bench':
      return { width: 2.5 * s, depth: 0.9 * s, height: 1.0 * s };
    case 'crate_stack':
      return { width: 1.7 * s, depth: 1.5 * s, height: 1.1 * s };
    case 'trash_bin':
      return { width: 0.8 * s, depth: 0.8 * s, height: 1.1 * s };
    case 'rock':
      return { width: 2.6 * s, depth: 2.2 * s, height: 1.7 * s };
    default:
      return { width: 2.8 * s, depth: 2.2 * s, height: 2.2 * s };
  }
}

export function createPropFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): WorldPropSpec {
  const id = nextEditorId('prop');
  const raw = presetKey as WorldPropSpec['kind'];
  const kind: WorldPropSpec['kind'] = PROP_KIND_SET.has(raw) ? raw : 'bench';

  return {
    id,
    kind,
    x,
    z,
    baseY,
    rotationY,
    scale: 1.0,
    color: PROP_DEFAULT_COLORS[kind],
    width: kind === 'soccer_field' ? 28 : undefined,
    length: kind === 'soccer_field' ? 20 : undefined,
  };
}

export function createTerrainModFromPreset(
  presetKey: string,
  x: number,
  z: number,
  currentGroundY: number,
  customRadius?: number,
  customHeight?: number,
): TerrainModSpec {
  const kind: TerrainModKind =
    presetKey === 'mountain' ||
    presetKey === 'hill' ||
    presetKey === 'raise' ||
    presetKey === 'lower' ||
    presetKey === 'flatten'
      ? presetKey
      : 'hill';

  if (kind === 'mountain') {
    return {
      id: nextEditorId('tmod'),
      kind: 'mountain',
      x,
      z,
      radius: customRadius ?? 68,
      heightDelta: customHeight ?? 48,
      falloff: 'ridge',
      seed: Math.round(Math.abs(x * 0.37 + z * 0.53)) + 11,
    };
  }
  if (kind === 'hill') {
    return {
      id: nextEditorId('tmod'),
      kind: 'hill',
      x,
      z,
      radius: customRadius ?? 44,
      heightDelta: customHeight ?? 16,
      falloff: 'smooth',
    };
  }
  if (kind === 'raise') {
    return {
      id: nextEditorId('tmod'),
      kind: 'raise',
      x,
      z,
      radius: customRadius ?? 22,
      heightDelta: Math.abs(customHeight ?? 5),
      falloff: 'smooth',
    };
  }
  if (kind === 'lower') {
    return {
      id: nextEditorId('tmod'),
      kind: 'lower',
      x,
      z,
      radius: customRadius ?? 22,
      heightDelta: Math.abs(customHeight ?? 5),
      falloff: 'smooth',
    };
  }
  return {
    id: nextEditorId('tmod'),
    kind: 'flatten',
    x,
    z,
    radius: customRadius ?? 24,
    heightDelta: 0.9,
    targetY: currentGroundY,
    falloff: 'smooth',
  };
}

export function createBotFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): BotPlacementSpec {
  const id = nextEditorId('bot');
  const randomDefaults = {
    randomModel: presetKey === 'aleatorio',
    randomCustomization: true,
    randomRods: true,
    randomPattern: true,
    randomColors: true,
    randomRabiola: true,
  };
  switch (presetKey) {
    case 'pipao_latao':
      return {
        id,
        name: 'Mestre do Latão',
        presetKey: 'pipao_latao',
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#facc15',
        shortsHex: '#0f172a',
        capHex: '#111827',
        skinHex: '#b87d52',
        modelId: 'tradicional',
        kiteName: 'Pipão Latão',
        targetLineLength: 145,
        carretilhaVariantId: 'madeira-ouro',
        kiteScale: 2.68,
        ...randomDefaults,
        randomModel: false,
      };
    case 'aleatorio':
      return {
        id,
        name: 'Pipeiro Variado',
        presetKey,
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#38bdf8',
        shortsHex: '#0f172a',
        capHex: '#eab308',
        skinHex: '#b87d52',
        modelId: 'tradicional',
        kiteName: 'Pipa Aleatória',
        targetLineLength: 115,
        kiteScale: 2.24,
        carretilhaVariantId: 'madeira-ouro',
        ...randomDefaults,
        randomModel: true,
      };
    case 'biel':
      return {
        id,
        name: 'Biel',
        presetKey,
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#0ea5e9',
        shortsHex: '#334155',
        capHex: '#facc15',
        skinHex: '#8d5a3b',
        modelId: 'tradicional',
        kiteName: 'Pipão do Biel',
        targetLineLength: 90,
        kiteScale: 2.66,
        carretilhaVariantId: 'metal-azul',
        ...randomDefaults,
      };
    case 'zequinha':
      return {
        id,
        name: 'Zequinha',
        presetKey,
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#22c55e',
        shortsHex: '#0f172a',
        capHex: '#0284c7',
        skinHex: '#d9a47c',
        modelId: 'tradicional',
        kiteName: 'Pipão Verde do Zequinha',
        targetLineLength: 120,
        kiteScale: 2.66,
        carretilhaVariantId: 'neon-verde',
        ...randomDefaults,
      };
    case 'pedrinho':
      return {
        id,
        name: 'Pedrinho',
        presetKey,
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#ef4444',
        shortsHex: '#1e3a8a',
        capHex: '#f8fafc',
        skinHex: '#b87d52',
        modelId: 'tradicional',
        kiteName: 'Pipão Clássico do Pedrinho',
        targetLineLength: 135,
        kiteScale: 2.68,
        carretilhaVariantId: 'vermelha-fogo',
        ...randomDefaults,
      };
    case 'menorzera':
      return {
        id,
        name: 'Menorzera',
        presetKey,
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#dc2626',
        shortsHex: '#0f172a',
        capHex: '#f8fafc',
        skinHex: '#8d5a3b',
        modelId: 'tradicional',
        kiteName: 'Pipão da Laje',
        targetLineLength: 185,
        kiteScale: 2.68,
        carretilhaVariantId: 'madeira-ouro',
        ...randomDefaults,
      };
    case 'juninho':
    default:
      return {
        id,
        name: 'Juninho',
        presetKey: 'juninho',
        personality: 'agressivo',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#f59e0b',
        shortsHex: '#1e293b',
        capHex: '#dc2626',
        skinHex: '#c68b5e',
        modelId: 'tradicional',
        kiteName: 'Pipão do Juninho',
        targetLineLength: 95,
        kiteScale: 2.66,
        carretilhaVariantId: 'madeira-ouro',
        ...randomDefaults,
      };
  }
}

export function createXepeiroFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): XepeiroPlacementSpec {
  const id = nextEditorId('xepeiro');
  switch (presetKey) {
    case 'xepeiro_pe_2':
      return {
        id,
        name: 'Wesley',
        presetKey,
        transport: 'foot',
        role: 'hibrido',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#10b981',
        shortsHex: '#111827',
        capHex: '#1e293b',
        skinHex: '#b57b50',
        modelId: 'flechinha',
        targetLineLength: 85,
        carretilhaVariantId: 'neon-verde',
      };
    case 'xepeiro_bike_1':
      return {
        id,
        name: 'Gabriel',
        presetKey,
        transport: 'bike',
        role: 'xepeiro',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#3b82f6',
        shortsHex: '#0f172a',
        capHex: '#f8fafc',
        skinHex: '#c68b59',
        bikeColor: '#2563eb',
        bikeAccent: '#facc15',
      };
    case 'xepeiro_bike_2':
      return {
        id,
        name: 'Vitinho',
        presetKey,
        transport: 'bike',
        role: 'xepeiro',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#f59e0b',
        shortsHex: '#1e293b',
        capHex: '#facc15',
        skinHex: '#8d5a3b',
        bikeColor: '#dc2626',
        bikeAccent: '#ffffff',
      };
    case 'xepeiro_pe_1':
    default:
      return {
        id,
        name: 'Ruan',
        presetKey: 'xepeiro_pe_1',
        transport: 'foot',
        role: 'hibrido',
        x,
        z,
        baseY,
        rotationY,
        shirtHex: '#ef4444',
        shortsHex: '#0f172a',
        capHex: '#f8fafc',
        skinHex: '#c68b59',
        modelId: 'peixinho',
        targetLineLength: 80,
        carretilhaVariantId: 'metal-azul',
      };
  }
}

export function createCollectorBotFromPreset(
  presetKey: string,
  x: number,
  z: number,
  baseY: number,
  rotationY = 0,
): CollectorBotPlacementSpec {
  const id = nextEditorId('collector');
  const vehicleKind =
    presetKey === 'coletor_pipao_hatch'
      ? 'hatch'
      : presetKey === 'coletor_pipao_sedan'
        ? 'sedan'
        : presetKey === 'coletor_pipao_van'
          ? 'van'
          : 'gol_g2';
  return {
    id,
    name: 'Coletor do Canavial',
    presetKey: presetKey || 'coletor_pipao_gol',
    x,
    z,
    baseY,
    rotationY,
    vehicleKind,
    vehicleColorHex: '#c4c9ce',
    shirtHex: '#0284c7',
    shortsHex: '#0f172a',
    capHex: '#facc15',
    skinHex: '#b97b4c',
    marimbaSpecId: 'marimba-carretel-reforcado',
    marimbaColorId: 'verde',
  };
}

export function connectPolesWithWire(
  doc: WorldMapDocument,
  fromPoleId: string,
  toPoleId: string,
): { added: boolean; wire?: WireLinkSpec } {
  if (!fromPoleId || !toPoleId || fromPoleId === toPoleId) {
    return { added: false };
  }
  const hasFrom = doc.poles.some((p) => p.id === fromPoleId);
  const hasTo = doc.poles.some((p) => p.id === toPoleId);
  if (!hasFrom || !hasTo) return { added: false };

  const duplicate = doc.wireLinks.some(
    (w) =>
      (w.fromPoleId === fromPoleId && w.toPoleId === toPoleId) ||
      (w.fromPoleId === toPoleId && w.toPoleId === fromPoleId),
  );
  if (duplicate) return { added: false };

  const wire: WireLinkSpec = {
    id: nextEditorId('wire'),
    fromPoleId,
    toPoleId,
  };
  doc.wireLinks.push(wire);
  return { added: true, wire };
}

export function disconnectPolesWires(
  doc: WorldMapDocument,
  poleAId: string,
  poleBId?: string | null,
): number {
  const before = doc.wireLinks.length;
  if (poleBId) {
    doc.wireLinks = doc.wireLinks.filter(
      (w) =>
        !(
          (w.fromPoleId === poleAId && w.toPoleId === poleBId) ||
          (w.fromPoleId === poleBId && w.toPoleId === poleAId)
        ),
    );
  } else {
    doc.wireLinks = doc.wireLinks.filter(
      (w) => w.fromPoleId !== poleAId && w.toPoleId !== poleAId,
    );
  }
  return before - doc.wireLinks.length;
}

export function deleteEntityFromMap(
  doc: WorldMapDocument,
  sel: EditorSelection,
): boolean {
  const filterById = <T extends { id: string }>(arr: T[]): [T[], boolean] => {
    const next = arr.filter((item) => item.id !== sel.id);
    return [next, next.length !== arr.length];
  };

  if (sel.kind === 'house') {
    const [next, ok] = filterById(doc.houses);
    doc.houses = next;
    return ok;
  }
  if (sel.kind === 'tree') {
    const [next, ok] = filterById(doc.trees);
    doc.trees = next;
    return ok;
  }
  if (sel.kind === 'pole') {
    const [next, ok] = filterById(doc.poles);
    doc.poles = next;
    if (ok) {
      doc.wireLinks = doc.wireLinks.filter(
        (w) => w.fromPoleId !== sel.id && w.toPoleId !== sel.id,
      );
    }
    return ok;
  }
  if (sel.kind === 'wire') {
    const [next, ok] = filterById(doc.wireLinks);
    doc.wireLinks = next;
    return ok;
  }
  if (sel.kind === 'asphalt') {
    const [next, ok] = filterById(doc.asphaltRoads);
    doc.asphaltRoads = next;
    return ok;
  }
  if (sel.kind === 'dirt') {
    const [next, ok] = filterById(doc.dirtRoads);
    doc.dirtRoads = next;
    return ok;
  }
  if (sel.kind === 'sidewalk') {
    const [next, ok] = filterById(doc.sidewalks);
    doc.sidewalks = next;
    return ok;
  }
  if (sel.kind === 'wall') {
    const [next, ok] = filterById(doc.walls);
    doc.walls = next;
    return ok;
  }
  if (sel.kind === 'prop') {
    const [next, ok] = filterById(doc.props);
    doc.props = next;
    return ok;
  }
  if (sel.kind === 'terrain') {
    const [next, ok] = filterById(doc.terrainMods);
    doc.terrainMods = next;
    return ok;
  }
  if (sel.kind === 'bot') {
    const [next, ok] = filterById(doc.bots ?? []);
    doc.bots = next;
    return ok;
  }
  if (sel.kind === 'xepeiro') {
    const [next, ok] = filterById(doc.xepeiros ?? []);
    doc.xepeiros = next;
    return ok;
  }
  if (sel.kind === 'collector_bot') {
    const [next, ok] = filterById(doc.collectorBots ?? []);
    doc.collectorBots = next;
    return ok;
  }
  return false;
}

const duplicateIdFor = (sourceId: string, prefix: string): string => {
  const id = nextEditorId(prefix);
  return sourceId.toLowerCase().includes('pipao') && !id.toLowerCase().includes('pipao')
    ? `pipao-${id}`
    : id;
};

export function duplicateEntityInMap(
  doc: WorldMapDocument,
  sel: EditorSelection,
  offsetX = 4.5,
  offsetZ = 4.5,
): EditorSelection | null {
  if (sel.kind === 'house') {
    const found = doc.houses.find((h) => h.id === sel.id);
    if (!found) return null;
    const copy: HouseSpec = {
      ...found,
      id: duplicateIdFor(found.id, 'house'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    doc.houses.push(copy);
    return { kind: 'house', id: copy.id };
  }
  if (sel.kind === 'tree') {
    const found = doc.trees.find((t) => t.id === sel.id);
    if (!found) return null;
    const copy: TreeSpec = {
      ...found,
      id: duplicateIdFor(found.id, 'tree'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    doc.trees.push(copy);
    return { kind: 'tree', id: copy.id };
  }
  if (sel.kind === 'pole') {
    const found = doc.poles.find((p) => p.id === sel.id);
    if (!found) return null;
    const copy: PoleSpec = {
      ...found,
      id: duplicateIdFor(found.id, 'pole'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    doc.poles.push(copy);
    return { kind: 'pole', id: copy.id };
  }
  if (sel.kind === 'asphalt' || sel.kind === 'dirt' || sel.kind === 'sidewalk') {
    const list =
      sel.kind === 'asphalt'
        ? doc.asphaltRoads
        : sel.kind === 'dirt'
          ? doc.dirtRoads
          : doc.sidewalks;
    const found = list.find((r) => r.id === sel.id);
    if (!found) return null;
    const copy: RoadSegmentSpec = {
      ...found,
      id: duplicateIdFor(found.id, 'road'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    list.push(copy);
    return { kind: sel.kind, id: copy.id };
  }
  if (sel.kind === 'wall') {
    const found = doc.walls.find((w) => w.id === sel.id);
    if (!found) return null;
    const copy: WallSpec = {
      ...found,
      id: duplicateIdFor(found.id, 'wall'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    doc.walls.push(copy);
    return { kind: 'wall', id: copy.id };
  }
  if (sel.kind === 'prop') {
    const found = doc.props.find((p) => p.id === sel.id);
    if (!found) return null;
    const copy: WorldPropSpec = {
      ...found,
      id: duplicateIdFor(found.id, 'prop'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    doc.props.push(copy);
    return { kind: 'prop', id: copy.id };
  }
  if (sel.kind === 'terrain') {
    const found = doc.terrainMods.find((m) => m.id === sel.id);
    if (!found) return null;
    const copy: TerrainModSpec = {
      ...found,
      id: nextEditorId('tmod'),
      x: found.x + offsetX * 2,
      z: found.z + offsetZ * 2,
    };
    doc.terrainMods.push(copy);
    return { kind: 'terrain', id: copy.id };
  }
  if (sel.kind === 'bot') {
    const bots = (doc.bots ??= []);
    const found = bots.find((b) => b.id === sel.id);
    if (!found) return null;
    const copy: BotPlacementSpec = {
      ...found,
      id: nextEditorId('bot'),
      x: found.x + Math.min(2.2, offsetX),
      z: found.z + Math.min(2.2, offsetZ),
    };
    bots.push(copy);
    return { kind: 'bot', id: copy.id };
  }
  if (sel.kind === 'xepeiro') {
    const xepeiros = (doc.xepeiros ??= []);
    const found = xepeiros.find((xep) => xep.id === sel.id);
    if (!found) return null;
    const copy: XepeiroPlacementSpec = {
      ...found,
      id: nextEditorId('xepeiro'),
      x: found.x + Math.min(2.2, offsetX),
      z: found.z + Math.min(2.2, offsetZ),
    };
    xepeiros.push(copy);
    return { kind: 'xepeiro', id: copy.id };
  }
  if (sel.kind === 'collector_bot') {
    const collectors = (doc.collectorBots ??= []);
    const found = collectors.find((col) => col.id === sel.id);
    if (!found) return null;
    const copy: CollectorBotPlacementSpec = {
      ...found,
      id: nextEditorId('collector'),
      x: found.x + offsetX,
      z: found.z + offsetZ,
    };
    collectors.push(copy);
    return { kind: 'collector_bot', id: copy.id };
  }
  return null;
}

/**
 * Picks the closest editable entity near a world (x, z) point hit by the editor cursor ray.
 */
export function pickEntityAtWorldPoint(
  doc: WorldMapDocument,
  x: number,
  z: number,
): EditorSelection | null {
  let best: EditorSelection | null = null;
  let bestScore = Infinity;

  // 0. Manually placed Bots, Collector Bots & Xepeiros
  for (const col of doc.collectorBots ?? []) {
    const d = Math.hypot(x - col.x, z - col.z);
    if (d <= 2.45 && d < bestScore) {
      bestScore = d;
      best = { kind: 'collector_bot', id: col.id };
    }
  }
  for (const b of doc.bots ?? []) {
    const d = Math.hypot(x - b.x, z - b.z);
    if (d <= 1.65 && d < bestScore) {
      bestScore = d;
      best = { kind: 'bot', id: b.id };
    }
  }
  for (const xep of doc.xepeiros ?? []) {
    const d = Math.hypot(x - xep.x, z - xep.z);
    const hitR = xep.transport === 'bike' ? 1.85 : 1.65;
    if (d <= hitR && d < bestScore) {
      bestScore = d;
      best = { kind: 'xepeiro', id: xep.id };
    }
  }

  // 1. Poles (priority when small radius close to cursor)
  for (const p of doc.poles) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d <= 2.6 && d < bestScore) {
      bestScore = d;
      best = { kind: 'pole', id: p.id };
    }
  }

  // 2. Trees
  for (const t of doc.trees) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d <= 3.2 * t.scale && d < bestScore) {
      bestScore = d;
      best = { kind: 'tree', id: t.id };
    }
  }

  // 3. Props (rotated footprint bounds so wide stalls/banners/flags pick reliably anywhere along their span)
  for (const pr of doc.props) {
    const dims = getPropBoundingDimensions(pr);
    const cos = Math.cos(-pr.rotationY);
    const sin = Math.sin(-pr.rotationY);
    const dx = x - pr.x;
    const dz = z - pr.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    const halfW = Math.max(1.0, dims.width * 0.5 + 0.55);
    const halfD = Math.max(1.0, dims.depth * 0.5 + 0.55);
    if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfD) {
      const score = pr.kind === 'soccer_field' ? 8 + Math.hypot(dx, dz) * 0.05 : Math.hypot(dx, dz) * 0.45;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'prop', id: pr.id };
      }
    }
  }

  // 4. Walls (distance to rotated center segment)
  for (const w of doc.walls) {
    const cos = Math.cos(-w.rotationY);
    const sin = Math.sin(-w.rotationY);
    const dx = x - w.x;
    const dz = z - w.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= w.length * 0.5 + 1.0 && Math.abs(lz) <= 1.8) {
      const score = Math.abs(lz) + 0.4;
      if (score < bestScore) {
        bestScore = score;
        best = { kind: 'wall', id: w.id };
      }
    }
  }

  // 5. Houses (rotated AABB hit)
  for (const h of doc.houses) {
    const cos = Math.cos(-h.rotationY);
    const sin = Math.sin(-h.rotationY);
    const dx = x - h.x;
    const dz = z - h.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= h.width * 0.5 + 0.8 && Math.abs(lz) <= h.depth * 0.5 + 0.8) {
      const d = Math.hypot(dx, dz) * 0.35;
      if (d < bestScore) {
        bestScore = d;
        best = { kind: 'house', id: h.id };
      }
    }
  }

  // 6. Terrain mods (center marker)
  for (const m of doc.terrainMods) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d <= Math.min(10, m.radius * 0.45) && d + 2.0 < bestScore) {
      bestScore = d + 2.0;
      best = { kind: 'terrain', id: m.id };
    }
  }

  // 7. Roads & sidewalks (if nothing above matched closely)
  if (!best) {
    const checkRoadList = (
      list: RoadSegmentSpec[],
      kind: 'asphalt' | 'dirt' | 'sidewalk',
    ) => {
      for (const r of list) {
        const cos = Math.cos(-r.rotationY);
        const sin = Math.sin(-r.rotationY);
        const dx = x - r.x;
        const dz = z - r.z;
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) <= r.width * 0.5 && Math.abs(lz) <= r.length * 0.5) {
          const score = 10 + Math.hypot(dx, dz) * 0.05;
          if (score < bestScore) {
            bestScore = score;
            best = { kind: kind, id: r.id };
          }
        }
      }
    };
    checkRoadList(doc.sidewalks, 'sidewalk');
    checkRoadList(doc.dirtRoads, 'dirt');
    checkRoadList(doc.asphaltRoads, 'asphalt');
  }

  return best;
}

export class UndoStack {
  private stack: WorldMapDocument[] = [];
  private readonly maxItems: number;

  constructor(maxItems = 40) {
    this.maxItems = maxItems;
  }

  public push(doc: WorldMapDocument): void {
    this.stack.push(cloneWorldMapDocument(doc));
    if (this.stack.length > this.maxItems) {
      this.stack.shift();
    }
  }

  public pop(): WorldMapDocument | null {
    return this.stack.pop() ?? null;
  }

  public clear(): void {
    this.stack.length = 0;
  }

  public get length(): number {
    return this.stack.length;
  }
}
