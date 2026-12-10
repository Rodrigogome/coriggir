import {
  computeFrameLayout,
  computeRaiaLayout,
  getModelId,
  isTwoStickEditableModel,
  normalizeNoseOrnament,
  type KiteCustomizationConfig,
  type KiteModelId,
  type NoseOrnamentConfig,
  raiaHalfWidthAtY,
  type SilkShape,
} from './kiteCustomization';
import {
  evaluateKiteSilkColor,
  KITE_PROPORTIONS,
  VARIANT_KITE_SPECS,
  variantHalfWidthAtY,
} from './kiteModel';
import { getSedaSpecById } from './shopCatalog';

export const WHITE_LINE_TUBE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" fill="none">
  <defs>
    <linearGradient id="tubeCore" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#9C7A54"/>
      <stop offset="50%" stop-color="#CFA97E"/>
      <stop offset="100%" stop-color="#8A6743"/>
    </linearGradient>
    <linearGradient id="threadBody" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#D7DEE8"/>
      <stop offset="28%" stop-color="#FFFFFF"/>
      <stop offset="68%" stop-color="#F8FAFC"/>
      <stop offset="100%" stop-color="#CBD5E1"/>
    </linearGradient>
  </defs>
  <!-- Top & bottom cardboard/plastic inner tube rims -->
  <ellipse cx="48" cy="14" rx="15" ry="4.5" fill="#7C5E3C"/>
  <rect x="33" y="14" width="30" height="68" rx="2" fill="url(#tubeCore)"/>
  <ellipse cx="48" cy="82" rx="15" ry="4.5" fill="#7C5E3C"/>
  <ellipse cx="48" cy="14" rx="10" ry="2.6" fill="#3B2A1A"/>
  <!-- Wound white thread cylinder -->
  <rect x="26" y="21" width="44" height="54" rx="5" fill="url(#threadBody)" stroke="#94A3B8" stroke-width="1.4"/>
  <!-- Horizontal thread wrap ridges -->
  <g stroke="#CBD5E1" stroke-width="1.15" opacity="0.85">
    <path d="M27 27 Q48 30 69 27"/>
    <path d="M27 33 Q48 36 69 33"/>
    <path d="M27 39 Q48 42 69 39"/>
    <path d="M27 45 Q48 48 69 45"/>
    <path d="M27 51 Q48 54 69 51"/>
    <path d="M27 57 Q48 60 69 57"/>
    <path d="M27 63 Q48 66 69 63"/>
    <path d="M27 69 Q48 72 69 69"/>
  </g>
  <!-- Small paper band label -->
  <rect x="35" y="42" width="26" height="12" rx="2" fill="#0EA5E9" opacity="0.9"/>
  <text x="48" y="50.5" text-anchor="middle" font-family="sans-serif" font-size="7" font-weight="900" fill="#FFFFFF">FIO 10</text>
  <!-- Loose white thread tail -->
  <path d="M69 31 C79 34, 83 45, 76 56 C71 63, 77 73, 84 78" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/>
</svg>`;

export const WHITE_LINE_TUBE_IMAGE_URL = `data:image/svg+xml;utf8,${encodeURIComponent(WHITE_LINE_TUBE_SVG)}`;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSedaPatternSvgOverlay(
  sedaId: string,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
): string {
  const spec = getSedaSpecById(sedaId);
  if (!spec) return '';
  let out = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${spanW.toFixed(1)}" height="${spanH.toFixed(1)}" fill="${escapeXml(spec.baseColor)}"/>`;
  if (spec.shapes && spec.shapes.length > 0) {
    out += spec.shapes.map((s) => renderShapeSvg(s, minX, minY, spanW, spanH)).join('');
  }
  if (spec.imageUrl) {
    out += `<image href="${escapeXml(spec.imageUrl)}" x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${spanW.toFixed(1)}" height="${spanH.toFixed(1)}" preserveAspectRatio="xMidYMid slice"/>`;
  }
  return out;
}

function renderNoseOrnamentSvgOverlay(
  ornamentInput: Partial<NoseOrnamentConfig> | undefined,
  topTip: { x: number; y: number },
  upperLeft: { x: number; y: number },
  upperRight: { x: number; y: number },
): string {
  const orn = normalizeNoseOrnament(ornamentInput);
  if (orn.modelId === 'none') return '';
  const col = escapeXml(orn.colorHex || '#1d4ed8');
  const stick = '#C8A165';

  if (orn.modelId === 'pipinha_diamante') {
    const apexY = Math.max(4, topTip.y - 17);
    const miniMidY = apexY + 4.8;
    const miniBotY = apexY + 9.2;
    const miniHW = 3.8;
    return `<g>
      <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${topTip.x.toFixed(1)}" y2="${miniBotY.toFixed(1)}" stroke="${stick}" stroke-width="1.35" stroke-linecap="round"/>
      <line x1="${(topTip.x - miniHW).toFixed(1)}" y1="${miniMidY.toFixed(1)}" x2="${upperLeft.x.toFixed(1)}" y2="${upperLeft.y.toFixed(1)}" stroke="#F8FAFC" stroke-width="0.9" opacity="0.92"/>
      <line x1="${(topTip.x + miniHW).toFixed(1)}" y1="${miniMidY.toFixed(1)}" x2="${upperRight.x.toFixed(1)}" y2="${upperRight.y.toFixed(1)}" stroke="#F8FAFC" stroke-width="0.9" opacity="0.92"/>
      <polygon points="${topTip.x.toFixed(1)},${apexY.toFixed(1)} ${(topTip.x + miniHW).toFixed(1)},${miniMidY.toFixed(1)} ${topTip.x.toFixed(1)},${miniBotY.toFixed(1)} ${(topTip.x - miniHW).toFixed(1)},${miniMidY.toFixed(1)}" fill="${col}" stroke="rgba(15,23,42,0.45)" stroke-width="0.6"/>
    </g>`;
  }

  if (orn.modelId === 'bandeirola_bico') {
    const apexY = Math.max(4, topTip.y - 14);
    return `<g>
      <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${topTip.x.toFixed(1)}" y2="${apexY.toFixed(1)}" stroke="${stick}" stroke-width="1.3" stroke-linecap="round"/>
      <polygon points="${topTip.x.toFixed(1)},${apexY.toFixed(1)} ${(topTip.x + 6.5).toFixed(1)},${(apexY + 6.5).toFixed(1)} ${topTip.x.toFixed(1)},${(apexY + 3.6).toFixed(1)} ${(topTip.x - 6.5).toFixed(1)},${(apexY + 6.5).toFixed(1)}" fill="${col}" stroke="rgba(15,23,42,0.45)" stroke-width="0.6"/>
    </g>`;
  }

  if (orn.modelId === 'estrela_bico') {
    const cy = Math.max(8, topTip.y - 10.5);
    const rOut = 4.6;
    const rIn = 2.0;
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? rOut : rIn;
      pts.push(`${(topTip.x + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    return `<g>
      <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${topTip.x.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${stick}" stroke-width="1.3" stroke-linecap="round"/>
      <polygon points="${pts.join(' ')}" fill="${col}" stroke="rgba(15,23,42,0.45)" stroke-width="0.6"/>
    </g>`;
  }

  // coroa_pontas
  const yTip = Math.max(5, topTip.y - 12);
  const w = 6.5;
  return `<g>
    <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${(topTip.x - w).toFixed(1)}" y2="${yTip.toFixed(1)}" stroke="${stick}" stroke-width="1.2" stroke-linecap="round"/>
    <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${(topTip.x + w).toFixed(1)}" y2="${yTip.toFixed(1)}" stroke="${stick}" stroke-width="1.2" stroke-linecap="round"/>
    <polygon points="${(topTip.x - w).toFixed(1)},${yTip.toFixed(1)} ${(topTip.x - w * 0.42).toFixed(1)},${(yTip + 3.5).toFixed(1)} ${topTip.x.toFixed(1)},${(yTip - 2.2).toFixed(1)} ${(topTip.x + w * 0.42).toFixed(1)},${(yTip + 3.5).toFixed(1)} ${(topTip.x + w).toFixed(1)},${yTip.toFixed(1)} ${topTip.x.toFixed(1)},${(topTip.y - 1.5).toFixed(1)}" fill="${col}" stroke="rgba(15,23,42,0.45)" stroke-width="0.6"/>
  </g>`;
}

function resolveStickStrokeColor(
  customization: KiteCustomizationConfig,
  stick: 'spine' | 'upper' | 'lower',
): string {
  const rodStyle = customization.frame.rodStyle;
  if (!rodStyle || rodStyle.finish === 'bambu_natural') return '#B68F52';
  if (rodStyle.finish === 'bambu_tostado') return '#7A542E';
  if (rodStyle.finish === 'envernizada') return '#9C5E22';
  if (rodStyle.finish === 'fibra_preta') return '#1E242C';
  if (rodStyle.finish === 'fibra_branca') return '#F1F5F9';
  if (rodStyle.finish === 'fibra_colorida') {
    if (stick === 'spine') return rodStyle.spineColor || '#38BDF8';
    if (stick === 'upper') return rodStyle.upperColor || '#38BDF8';
    return rodStyle.lowerColor || '#38BDF8';
  }
  return '#B68F52';
}

function renderShapeSvg(
  shape: SilkShape,
  minX: number,
  minY: number,
  spanW: number,
  spanH: number,
): string {
  const cx = minX + (shape.x * 0.5 + 0.5) * spanW;
  const cy = minY + (0.5 - shape.y * 0.5) * spanH;
  const w = Math.max(2, shape.width * shape.scale * spanW * 0.5);
  const h = Math.max(2, shape.height * shape.scale * spanH * 0.5);
  const color = escapeXml(shape.color || '#ef4444');
  const transform = `translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) rotate(${(-shape.rotationDeg).toFixed(1)})`;

  switch (shape.kind) {
    case 'band':
    case 'stripe_v':
    case 'half':
      return `<rect x="${(-w * 0.5).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${color}" transform="${transform}"/>`;
    case 'circle':
      return `<ellipse cx="0" cy="0" rx="${(w * 0.5).toFixed(2)}" ry="${(h * 0.5).toFixed(2)}" fill="${color}" transform="${transform}"/>`;
    case 'triangle':
      return `<polygon points="0,${(-h * 0.55).toFixed(2)} ${(w * 0.52).toFixed(2)},${(h * 0.45).toFixed(2)} ${(-w * 0.52).toFixed(2)},${(h * 0.45).toFixed(2)}" fill="${color}" transform="${transform}"/>`;
    case 'corner_tri':
      return `<polygon points="${(-w * 0.5).toFixed(2)},${(-h * 0.5).toFixed(2)} ${(w * 0.5).toFixed(2)},${(-h * 0.5).toFixed(2)} ${(-w * 0.5).toFixed(2)},${(h * 0.5).toFixed(2)}" fill="${color}" transform="${transform}"/>`;
    case 'diamond':
      return `<polygon points="0,${(-h * 0.55).toFixed(2)} ${(w * 0.5).toFixed(2)},0 0,${(h * 0.55).toFixed(2)} ${(-w * 0.5).toFixed(2)},0" fill="${color}" transform="${transform}"/>`;
    case 'star': {
      const spikes = 5;
      const rxO = w * 0.52;
      const ryO = h * 0.52;
      const rxI = rxO * 0.42;
      const ryI = ryO * 0.42;
      const pts: string[] = [];
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes - Math.PI / 2;
        const rx = i % 2 === 0 ? rxO : rxI;
        const ry = i % 2 === 0 ? ryO : ryI;
        pts.push(`${(Math.cos(ang) * rx).toFixed(2)},${(Math.sin(ang) * ry).toFixed(2)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${color}" transform="${transform}"/>`;
    }
    case 'hex_star': {
      const rx = w * 0.5;
      const ry = h * 0.5;
      const up: string[] = [];
      const dn: string[] = [];
      for (let i = 0; i < 3; i++) {
        const a1 = (i * Math.PI * 2) / 3 - Math.PI / 2;
        const a2 = (i * Math.PI * 2) / 3 + Math.PI / 2;
        up.push(`${(Math.cos(a1) * rx).toFixed(2)},${(Math.sin(a1) * ry).toFixed(2)}`);
        dn.push(`${(Math.cos(a2) * rx).toFixed(2)},${(Math.sin(a2) * ry).toFixed(2)}`);
      }
      return `<g transform="${transform}"><polygon points="${up.join(' ')}" fill="${color}"/><polygon points="${dn.join(' ')}" fill="${color}"/></g>`;
    }
    case 'chevron': {
      const hw = w * 0.5;
      const hh = h * 0.5;
      const tipDrop = h * 0.48;
      const pts = [
        `${(-hw).toFixed(2)},${(-h * 0.48).toFixed(2)}`,
        `0,${(tipDrop * 0.15).toFixed(2)}`,
        `${hw.toFixed(2)},${(-h * 0.48).toFixed(2)}`,
        `${hw.toFixed(2)},${(h * 0.08).toFixed(2)}`,
        `0,${(h * 0.58).toFixed(2)}`,
        `${(-hw).toFixed(2)},${(h * 0.08).toFixed(2)}`,
      ].join(' ');
      void hh;
      return `<polygon points="${pts}" fill="${color}" transform="${transform}"/>`;
    }
    case 'cross': {
      const armW = Math.max(2, w * 0.22);
      const armH = Math.max(2, h * 0.22);
      return `<g transform="${transform}"><rect x="${(-armW * 0.5).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${armW.toFixed(2)}" height="${h.toFixed(2)}" fill="${color}"/><rect x="${(-w * 0.5).toFixed(2)}" y="${(-armH * 0.5).toFixed(2)}" width="${w.toFixed(2)}" height="${armH.toFixed(2)}" fill="${color}"/></g>`;
    }
    case 'saltire': {
      const diag = Math.hypot(w, h) * 1.15;
      const arm = Math.max(2, Math.min(w, h) * 0.16);
      return `<g transform="${transform}"><rect x="${(-diag * 0.5).toFixed(2)}" y="${(-arm * 0.5).toFixed(2)}" width="${diag.toFixed(2)}" height="${arm.toFixed(2)}" fill="${color}" transform="rotate(45)"/><rect x="${(-diag * 0.5).toFixed(2)}" y="${(-arm * 0.5).toFixed(2)}" width="${diag.toFixed(2)}" height="${arm.toFixed(2)}" fill="${color}" transform="rotate(-45)"/></g>`;
    }
    case 'bolt': {
      const pts = [
        `${(-w * 0.06).toFixed(2)},${(-h * 0.52).toFixed(2)}`,
        `${(w * 0.24).toFixed(2)},${(-h * 0.52).toFixed(2)}`,
        `${(w * 0.02).toFixed(2)},${(-h * 0.06).toFixed(2)}`,
        `${(w * 0.28).toFixed(2)},${(-h * 0.06).toFixed(2)}`,
        `${(-w * 0.16).toFixed(2)},${(h * 0.52).toFixed(2)}`,
        `${(-w * 0.02).toFixed(2)},${(h * 0.07).toFixed(2)}`,
        `${(-w * 0.28).toFixed(2)},${(h * 0.07).toFixed(2)}`,
      ].join(' ');
      return `<polygon points="${pts}" fill="${color}" transform="${transform}"/>`;
    }
    case 'maltese': {
      const rx = w * 0.5;
      const ry = h * 0.5;
      const n = 0.72;
      const f = 0.38;
      const pts = [
        `0,0`,
        `${(-rx * f).toFixed(2)},${(-ry).toFixed(2)}`,
        `0,${(-ry * n).toFixed(2)}`,
        `${(rx * f).toFixed(2)},${(-ry).toFixed(2)}`,
        `0,0`,
        `${rx.toFixed(2)},${(-ry * f).toFixed(2)}`,
        `${(rx * n).toFixed(2)},0`,
        `${rx.toFixed(2)},${(ry * f).toFixed(2)}`,
        `0,0`,
        `${(rx * f).toFixed(2)},${ry.toFixed(2)}`,
        `0,${(ry * n).toFixed(2)}`,
        `${(-rx * f).toFixed(2)},${ry.toFixed(2)}`,
        `0,0`,
        `${(-rx).toFixed(2)},${(ry * f).toFixed(2)}`,
        `${(-rx * n).toFixed(2)},0`,
        `${(-rx).toFixed(2)},${(-ry * f).toFixed(2)}`,
      ].join(' ');
      return `<polygon points="${pts}" fill="${color}" transform="${transform}"/>`;
    }
    case 't_block': {
      const barH = h * 0.24;
      const stemW = w * 0.26;
      return `<g transform="${transform}"><rect x="${(-w * 0.5).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${w.toFixed(2)}" height="${barH.toFixed(2)}" fill="${color}"/><rect x="${(-stemW * 0.5).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${stemW.toFixed(2)}" height="${h.toFixed(2)}" fill="${color}"/></g>`;
    }
    case 'h_block': {
      const pillarW = w * 0.22;
      const offsetX = w * 0.27;
      const barH = h * 0.24;
      return `<g transform="${transform}"><rect x="${(-offsetX - pillarW * 0.5).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${pillarW.toFixed(2)}" height="${h.toFixed(2)}" fill="${color}"/><rect x="${(offsetX - pillarW * 0.5).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${pillarW.toFixed(2)}" height="${h.toFixed(2)}" fill="${color}"/><rect x="${(-offsetX).toFixed(2)}" y="${(-barH * 0.5).toFixed(2)}" width="${(offsetX * 2).toFixed(2)}" height="${barH.toFixed(2)}" fill="${color}"/></g>`;
    }
    case 'quadrants':
      return `<g transform="${transform}"><rect x="0" y="${(-h * 0.5).toFixed(2)}" width="${(w * 0.5).toFixed(2)}" height="${(h * 0.5).toFixed(2)}" fill="${color}"/><rect x="${(-w * 0.5).toFixed(2)}" y="0" width="${(w * 0.5).toFixed(2)}" height="${(h * 0.5).toFixed(2)}" fill="${color}"/></g>`;
    case 'concentric_squares': {
      const d = [0.5, 0.37, 0.25, 0.14, 0.06]
        .map((f) => {
          const x = (-w * f).toFixed(2);
          const y = (-h * f).toFixed(2);
          const sw = (w * f * 2).toFixed(2);
          const sh = (h * f * 2).toFixed(2);
          return `M${x} ${y} h${sw} v${sh} h-${sw} Z`;
        })
        .join(' ');
      return `<path d="${d}" fill="${color}" fill-rule="evenodd" transform="${transform}"/>`;
    }
    case 'concentric_diamonds': {
      const d = [0.52, 0.38, 0.25, 0.13]
        .map((f) => `M0 ${(-h * f).toFixed(2)} L${(w * f).toFixed(2)} 0 L0 ${(h * f).toFixed(2)} L${(-w * f).toFixed(2)} 0 Z`)
        .join(' ');
      return `<path d="${d}" fill="${color}" fill-rule="evenodd" transform="${transform}"/>`;
    }
    case 'pinstripes': {
      const count = 6;
      const step = w / count;
      const stripeW = step * 0.44;
      const x0 = -w * 0.5 + step * 0.28;
      let rects = '';
      for (let i = 0; i < count; i++) {
        rects += `<rect x="${(x0 + i * step).toFixed(2)}" y="${(-h * 0.5).toFixed(2)}" width="${stripeW.toFixed(2)}" height="${h.toFixed(2)}" fill="${color}"/>`;
      }
      return `<g transform="${transform}">${rects}</g>`;
    }
    case 'tri_lattice': {
      const grid = 4;
      const cw = w / grid;
      const ch = h / grid;
      const x0 = -w * 0.5;
      const y0 = -h * 0.5;
      let tris = '';
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          const lx = x0 + c * cw;
          const ly = y0 + r * ch;
          const pts =
            (r + c) % 2 === 0
              ? `${lx.toFixed(2)},${ly.toFixed(2)} ${(lx + cw).toFixed(2)},${ly.toFixed(2)} ${lx.toFixed(2)},${(ly + ch).toFixed(2)}`
              : `${(lx + cw).toFixed(2)},${ly.toFixed(2)} ${(lx + cw).toFixed(2)},${(ly + ch).toFixed(2)} ${lx.toFixed(2)},${(ly + ch).toFixed(2)}`;
          tris += `<polygon points="${pts}" fill="${color}"/>`;
        }
      }
      return `<g transform="${transform}">${tris}</g>`;
    }
    case 'pinwheel': {
      const sectors = 8;
      const rad = Math.hypot(w, h) * 0.55;
      let tris = '';
      for (let i = 0; i < sectors; i += 2) {
        const a0 = (i * Math.PI * 2) / sectors;
        const a1 = ((i + 1) * Math.PI * 2) / sectors;
        tris += `<polygon points="0,0 ${(Math.cos(a0) * rad).toFixed(2)},${(Math.sin(a0) * rad).toFixed(2)} ${(Math.cos(a1) * rad).toFixed(2)},${(Math.sin(a1) * rad).toFixed(2)}" fill="${color}"/>`;
      }
      return `<g transform="${transform}">${tris}</g>`;
    }
    case 'radial_flame': {
      let paths = '';
      for (const sx of [-1, 1]) {
        paths += `<path d="M ${(sx * w * 0.04).toFixed(2)} ${(-h * 0.48).toFixed(2)} Q ${(sx * w * 0.24).toFixed(2)} ${(-h * 0.22).toFixed(2)} ${(sx * w * 0.14).toFixed(2)} 0 Q ${(sx * w * 0.34).toFixed(2)} ${(-h * 0.16).toFixed(2)} ${(sx * w * 0.48).toFixed(2)} ${(-h * 0.44).toFixed(2)} Q ${(sx * w * 0.42).toFixed(2)} ${(h * 0.06).toFixed(2)} ${(sx * w * 0.22).toFixed(2)} ${(h * 0.26).toFixed(2)} Q ${(sx * w * 0.14).toFixed(2)} ${(h * 0.08).toFixed(2)} ${(sx * w * 0.04).toFixed(2)} ${(h * 0.48).toFixed(2)} Z" fill="${color}"/>`;
      }
      return `<g transform="${transform}">${paths}</g>`;
    }
    case 'checker': {
      const grid = w > spanW * 0.72 && h > spanH * 0.72 ? 6 : 4;
      const cw = w / grid;
      const ch = h / grid;
      let rects = '';
      for (let r = 0; r < grid; r++) {
        for (let c = 0; c < grid; c++) {
          if ((r + c) % 2 === 0) {
            const rx = -w * 0.5 + c * cw;
            const ry = -h * 0.5 + r * ch;
            rects += `<rect x="${rx.toFixed(2)}" y="${ry.toFixed(2)}" width="${(cw + 0.3).toFixed(2)}" height="${(ch + 0.3).toFixed(2)}" fill="${color}"/>`;
          }
        }
      }
      return `<g transform="${transform}">${rects}</g>`;
    }
    case 'sunburst': {
      const rays = 8;
      let tris = '';
      for (let i = 0; i < rays; i++) {
        const a0 = (i / rays) * Math.PI * 2;
        const a1 = a0 + Math.PI / (rays * 1.35);
        const p1 = `${(Math.cos(a0) * w * 0.65).toFixed(2)},${(Math.sin(a0) * h * 0.65).toFixed(2)}`;
        const p2 = `${(Math.cos(a1) * w * 0.65).toFixed(2)},${(Math.sin(a1) * h * 0.65).toFixed(2)}`;
        tris += `<polygon points="0,0 ${p1} ${p2}" fill="${color}"/>`;
      }
      return `<g transform="${transform}">${tris}</g>`;
    }
    case 'frame_border': {
      const stroke = Math.max(2, Math.min(w, h) * 0.14);
      return `<rect x="${(-w * 0.5 + stroke * 0.5).toFixed(2)}" y="${(-h * 0.5 + stroke * 0.5).toFixed(2)}" width="${Math.max(1, w - stroke).toFixed(2)}" height="${Math.max(1, h - stroke).toFixed(2)}" fill="none" stroke="${color}" stroke-width="${stroke.toFixed(2)}" transform="${transform}"/>`;
    }
    case 'concentric_circles': {
      const d = [0.5, 0.37, 0.25, 0.13]
        .map((f) => {
          const rx = (w * f).toFixed(2);
          const ry = (h * f).toFixed(2);
          return `M ${rx} 0 A ${rx} ${ry} 0 1 0 -${rx} 0 A ${rx} ${ry} 0 1 0 ${rx} 0 Z`;
        })
        .join(' ');
      return `<path d="${d}" fill="${color}" fill-rule="evenodd" transform="${transform}"/>`;
    }
    case 'zigzag_bars': {
      const teeth = 5;
      const step = w / teeth;
      const amp = h * 0.28;
      const bandHalf = h * 0.36;
      const topPts: string[] = [];
      const botPts: string[] = [];
      for (let i = 0; i <= teeth * 2; i++) {
        const px = (-w * 0.5 + i * (step * 0.5)).toFixed(2);
        const zig = i % 2 === 0 ? -amp : amp;
        topPts.push(`${px},${(-bandHalf + zig).toFixed(2)}`);
        botPts.unshift(`${px},${(bandHalf + zig).toFixed(2)}`);
      }
      return `<polygon points="${[...topPts, ...botPts].join(' ')}" fill="${color}" transform="${transform}"/>`;
    }
    case 'compass_star': {
      const spikes = 8;
      const rxMajor = w * 0.52;
      const ryMajor = h * 0.52;
      const rxMinor = w * 0.34;
      const ryMinor = h * 0.34;
      const rxInner = w * 0.14;
      const ryInner = h * 0.14;
      const pts: string[] = [];
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes - Math.PI / 2;
        const isTip = i % 2 === 0;
        const isMajor = (i >> 1) % 2 === 0;
        const rx = isTip ? (isMajor ? rxMajor : rxMinor) : rxInner;
        const ry = isTip ? (isMajor ? ryMajor : ryMinor) : ryInner;
        pts.push(`${(Math.cos(ang) * rx).toFixed(2)},${(Math.sin(ang) * ry).toFixed(2)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${color}" transform="${transform}"/>`;
    }
    case 'harlequin': {
      const cols = 4;
      const rows = 3;
      const cw = w / cols;
      const ch = h / rows;
      let dias = '';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = -w * 0.5 + (c + 0.5) * cw;
          const cy = -h * 0.5 + (r + 0.5) * ch;
          const pts = `${cx.toFixed(2)},${(cy - ch * 0.5).toFixed(2)} ${(cx + cw * 0.48).toFixed(2)},${cy.toFixed(2)} ${cx.toFixed(2)},${(cy + ch * 0.5).toFixed(2)} ${(cx - cw * 0.48).toFixed(2)},${cy.toFixed(2)}`;
          dias += `<polygon points="${pts}" fill="${color}"/>`;
        }
      }
      return `<g transform="${transform}">${dias}</g>`;
    }
    case 'lightning_split': {
      const pts = [
        `${(-w * 0.5).toFixed(2)},${(-h * 0.5).toFixed(2)}`,
        `${(w * 0.38).toFixed(2)},${(-h * 0.5).toFixed(2)}`,
        `${(-w * 0.06).toFixed(2)},${(-h * 0.08).toFixed(2)}`,
        `${(w * 0.24).toFixed(2)},${(-h * 0.08).toFixed(2)}`,
        `${(-w * 0.34).toFixed(2)},${(h * 0.5).toFixed(2)}`,
        `${(-w * 0.5).toFixed(2)},${(h * 0.5).toFixed(2)}`,
      ].join(' ');
      return `<polygon points="${pts}" fill="${color}" transform="${transform}"/>`;
    }
    case 'bracket_wings': {
      let wings = '';
      for (const sx of [-1, 1]) {
        const pts = [
          `${(sx * w * 0.5).toFixed(2)},${(-h * 0.5).toFixed(2)}`,
          `${(sx * w * 0.12).toFixed(2)},${(-h * 0.16).toFixed(2)}`,
          `${(sx * w * 0.24).toFixed(2)},0`,
          `${(sx * w * 0.12).toFixed(2)},${(h * 0.16).toFixed(2)}`,
          `${(sx * w * 0.5).toFixed(2)},${(h * 0.5).toFixed(2)}`,
        ].join(' ');
        wings += `<polygon points="${pts}" fill="${color}"/>`;
      }
      return `<g transform="${transform}">${wings}</g>`;
    }
    case 'top_fan': {
      const wedges = 7;
      const apexY = -h * 0.5;
      const spanX = w * 0.9;
      let tris = '';
      for (let i = 0; i < wedges; i += 2) {
        const x0 = -spanX + (i * spanX * 2) / wedges;
        const x1 = -spanX + ((i + 1) * spanX * 2) / wedges;
        tris += `<polygon points="0,${apexY.toFixed(2)} ${x0.toFixed(2)},${(h * 0.68).toFixed(2)} ${x1.toFixed(2)},${(h * 0.68).toFixed(2)}" fill="${color}"/>`;
      }
      return `<g transform="${transform}">${tris}</g>`;
    }
  }
}

function buildTradicionalClassicSvg(
  silkBounds: { minX: number; maxX: number; minY: number; maxY: number },
  yBot: number,
  yUpper: number,
  upperWidth: number,
): string {
  const cols = 10;
  const rows = 12;
  const cellW = (silkBounds.maxX - silkBounds.minX) / cols;
  const cellH = (silkBounds.maxY - silkBounds.minY) / rows;
  const palette = {
    yellow: '#d6c610',
    purple: '#6e2ca6',
    red: '#c61814',
  };
  let rects = '';
  for (let r = 0; r < rows; r++) {
    const tTop = (r + 0.5) / rows;
    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      const xNorm = (u - 0.5) * upperWidth;
      const colorKey = evaluateKiteSilkColor(xNorm, tTop);
      const x = silkBounds.minX + c * cellW;
      const y = silkBounds.minY + r * cellH;
      rects += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cellW + 0.4).toFixed(2)}" height="${(cellH + 0.4).toFixed(2)}" fill="${palette[colorKey]}"/>`;
    }
  }
  void yBot;
  void yUpper;
  return rects;
}

function buildPeixinhoClassicSvg(size: number): string {
  const half = size * 0.5;
  const blue = '#669ec2';
  const cream = '#ded9cf';
  const charcoal = '#585046';
  const quads: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  let out = `<rect x="0" y="0" width="${size}" height="${size}" fill="${blue}"/>`;
  const wingOffset = size * 0.105;
  for (const [sx, sy] of quads) {
    out += `<g transform="translate(${half},${half}) scale(${sx},${sy})">
      <polygon points="${(size * 0.06).toFixed(1)},${(size * 0.06).toFixed(1)} ${(size * 0.48).toFixed(1)},${(size * 0.04).toFixed(1)} ${(size * 0.48).toFixed(1)},${(size * 0.48).toFixed(1)} ${(size * 0.04).toFixed(1)},${(size * 0.48).toFixed(1)}" fill="${cream}"/>
      <polygon points="${wingOffset.toFixed(1)},${wingOffset.toFixed(1)} ${(size * 0.48).toFixed(1)},${(wingOffset - size * 0.02).toFixed(1)} ${(size * 0.48).toFixed(1)},${(size * 0.48).toFixed(1)} ${(wingOffset - size * 0.02).toFixed(1)},${(size * 0.48).toFixed(1)}" fill="${charcoal}"/>
      <rect x="0" y="0" width="${(size * 0.058).toFixed(1)}" height="${(size * 0.48).toFixed(1)}" fill="${blue}"/>
      <rect x="0" y="0" width="${(size * 0.48).toFixed(1)}" height="${(size * 0.058).toFixed(1)}" fill="${blue}"/>
    </g>`;
  }
  const cell = size * 0.046;
  const c0 = half - cell * 1.5;
  for (let gx = 0; gx < 3; gx++) {
    for (let gy = 0; gy < 3; gy++) {
      const fill = gx === 1 && gy === 1 ? cream : gx === 1 || gy === 1 ? charcoal : '#7bb3d4';
      out += `<rect x="${(c0 + gx * cell).toFixed(1)}" y="${(c0 + gy * cell).toFixed(1)}" width="${(cell + 0.5).toFixed(1)}" height="${(cell + 0.5).toFixed(1)}" fill="${fill}"/>`;
    }
  }
  return out;
}

/**
 * Generates an accurate SVG thumbnail string reflecting a kite's model silhouette
 * AND current customization (colors, seda print patterns, rod styles, and frame geometry for tradicional).
 */
export function buildKiteThumbnailSvg(
  modelIdInput: KiteModelId,
  customization: KiteCustomizationConfig,
  clipUid = 'kclip',
): string {
  const size = 100;
  const modelId = getModelId({ modelId: modelIdInput });
  const clipId = `${clipUid}_${modelId}`;

  const hasOrnament = normalizeNoseOrnament(customization.noseOrnament).modelId !== 'none';

  if (modelId === 'tradicional') {
    const layout = computeFrameLayout(customization.frame);
    const scale = hasOrnament ? 108 : 128;
    const cx = size * 0.5;
    const cy = size * (hasOrnament ? 0.59 : 0.51);
    const toSvgX = (xNorm: number) => cx + xNorm * scale;
    const toSvgY = (yNorm: number) => cy - yNorm * scale;

    const topTip = { x: toSvgX(layout.spineOffsetX), y: toSvgY(layout.yTop) };
    const botTip = { x: toSvgX(layout.spineOffsetX), y: toSvgY(layout.yBot) };
    const upperLeft = {
      x: toSvgX(layout.upperOffsetX - layout.upperWidth * 0.5),
      y: toSvgY(layout.yUpper - layout.upperArchDown),
    };
    const upperRight = {
      x: toSvgX(layout.upperOffsetX + layout.upperWidth * 0.5),
      y: toSvgY(layout.yUpper - layout.upperArchDown),
    };
    const upperCtrl = {
      x: toSvgX(layout.upperOffsetX),
      y: toSvgY(layout.yUpper + layout.upperArchDown),
    };
    const lowerLeft = {
      x: toSvgX(layout.lowerOffsetX - layout.lowerWidth * 0.5),
      y: toSvgY(layout.yLower - layout.lowerArchDown),
    };
    const lowerRight = {
      x: toSvgX(layout.lowerOffsetX + layout.lowerWidth * 0.5),
      y: toSvgY(layout.yLower - layout.lowerArchDown),
    };
    const lowerCtrl = {
      x: toSvgX(layout.lowerOffsetX),
      y: toSvgY(layout.yLower + layout.lowerArchDown),
    };

    // Silk covers ONLY below yUpper arch down to yBot (leaving uncovered top bico triangle)
    const silkClipPathD = `M ${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)} Q ${upperCtrl.x.toFixed(1)},${upperCtrl.y.toFixed(1)} ${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)} L ${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)} L ${botTip.x.toFixed(1)},${botTip.y.toFixed(1)} L ${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)} Z`;

    const minX = Math.min(upperLeft.x, lowerLeft.x);
    const maxX = Math.max(upperRight.x, lowerRight.x);
    const minY = toSvgY(layout.yUpper);
    const maxY = botTip.y;

    let silkContent = '';
    if (customization.useClassicSilk) {
      silkContent = buildTradicionalClassicSvg(
        { minX, maxX, minY, maxY },
        layout.yBot,
        layout.yUpper,
        KITE_PROPORTIONS.upperWidth,
      );
    } else if (customization.silkPatternId && getSedaSpecById(customization.silkPatternId)) {
      silkContent = renderSedaPatternSvgOverlay(
        customization.silkPatternId,
        minX,
        minY,
        maxX - minX,
        maxY - minY,
      );
      for (const s of customization.shapes) {
        silkContent += renderShapeSvg(s, minX, minY, maxX - minX, maxY - minY);
      }
    } else {
      const baseColor = escapeXml(customization.silkBaseColor || '#f8fafc');
      silkContent = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${(maxX - minX).toFixed(1)}" height="${(maxY - minY).toFixed(1)}" fill="${baseColor}"/>`;
      for (const s of customization.shapes) {
        silkContent += renderShapeSvg(s, minX, minY, maxX - minX, maxY - minY);
      }
    }

    const spineCol = resolveStickStrokeColor(customization, 'spine');
    const upperCol = resolveStickStrokeColor(customization, 'upper');
    const lowerCol = resolveStickStrokeColor(customization, 'lower');
    const ornamentSvg = renderNoseOrnamentSvgOverlay(
      customization.noseOrnament,
      topTip,
      upperLeft,
      upperRight,
    );

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <defs>
        <clipPath id="${clipId}">
          <path d="${silkClipPathD}"/>
        </clipPath>
      </defs>
      <!-- Tiny rabiola tail cue -->
      <path d="M ${botTip.x.toFixed(1)} ${botTip.y.toFixed(1)} Q ${(botTip.x - 6).toFixed(1)} ${(botTip.y + 7).toFixed(1)}, ${(botTip.x - 13).toFixed(1)} ${(botTip.y + 9).toFixed(1)}" stroke="#CBD5E1" stroke-width="1.3" fill="none" stroke-linecap="round"/>
      <!-- Silk surface clipped strictly below upper stick -->
      <g clip-path="url(#${clipId})">${silkContent}</g>
      <!-- Perimeter cord outline around uncovered top bico -->
      <polygon points="${topTip.x.toFixed(1)},${topTip.y.toFixed(1)} ${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)} ${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)} ${botTip.x.toFixed(1)},${botTip.y.toFixed(1)} ${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)} ${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)}" fill="none" stroke="#94A3B8" stroke-width="1.1"/>
      <!-- 3 Bamboo sticks visible -->
      <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${botTip.x.toFixed(1)}" y2="${botTip.y.toFixed(1)}" stroke="${spineCol}" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M ${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)} Q ${upperCtrl.x.toFixed(1)},${upperCtrl.y.toFixed(1)} ${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)}" fill="none" stroke="${upperCol}" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M ${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)} Q ${lowerCtrl.x.toFixed(1)},${lowerCtrl.y.toFixed(1)} ${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)}" fill="none" stroke="${lowerCol}" stroke-width="1.5" stroke-linecap="round"/>
      ${ornamentSvg}
    </svg>`;
  }

  // Variant models: peixinho, raia, raia_azul, raia_veloster, flechinha (NO sticks on front!)
  const spec = VARIANT_KITE_SPECS[modelId];
  const raiaLayout = isTwoStickEditableModel(modelId)
    ? computeRaiaLayout(customization.frame, modelId)
    : null;
  const vYTop = raiaLayout ? raiaLayout.yTop : spec.yTop;
  const vYBot = raiaLayout ? raiaLayout.yBot : spec.yBot;
  const vYWaist = raiaLayout ? raiaLayout.yWaist : spec.yWaist;
  const vHalfW = raiaLayout ? raiaLayout.halfW : spec.halfW;
  const maxDim = Math.max(vHalfW, Math.abs(vYTop), Math.abs(vYBot), 0.25);
  const scale = Math.min(hasOrnament ? 112 : 132, (hasOrnament ? 35 : 41) / maxDim);
  const cx = size * 0.5;
  const cy = size * (hasOrnament ? 0.58 : 0.49);

  const sampleCount = 16;
  const rightPts: string[] = [];
  const leftPts: string[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const frac = i / sampleCount;
    const yNorm = vYTop + (vYBot - vYTop) * frac;
    const hw = raiaLayout ? raiaHalfWidthAtY(raiaLayout, yNorm) : variantHalfWidthAtY(modelId, yNorm);
    const sxR = cx + hw * scale;
    const sxL = cx - hw * scale;
    const sy = cy - yNorm * scale;
    rightPts.push(`${sxR.toFixed(1)},${sy.toFixed(1)}`);
    leftPts.unshift(`${sxL.toFixed(1)},${sy.toFixed(1)}`);
  }
  const polyPts = [...rightPts, ...leftPts].join(' ');
  const minX = cx - vHalfW * scale;
  const maxX = cx + vHalfW * scale;
  const minY = cy - vYTop * scale;
  const maxY = cy - vYBot * scale;

  const defColor =
    modelId === 'raia'
      ? '#59c800'
      : modelId === 'raia_azul'
      ? '#1d4ed8'
      : modelId === 'raia_veloster'
      ? '#dc2626'
      : modelId === 'flechinha'
      ? '#e64005'
      : '#669ec2';

  let silkContent = '';
  if (customization.useClassicSilk) {
    if (modelId === 'peixinho') {
      silkContent = buildPeixinhoClassicSvg(size);
    } else if (modelId === 'raia_veloster') {
      silkContent = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${(maxX - minX).toFixed(1)}" height="${(maxY - minY).toFixed(1)}" fill="#0f172a"/>`;
      silkContent += `<polygon points="${cx.toFixed(1)},${minY.toFixed(1)} ${maxX.toFixed(1)},${(cy - vYWaist * scale).toFixed(1)} ${cx.toFixed(1)},${(cy - (vYBot * 0.35) * scale).toFixed(1)} ${minX.toFixed(1)},${(cy - vYWaist * scale).toFixed(1)}" fill="#dc2626"/>`;
      silkContent += `<polygon points="${cx.toFixed(1)},${(minY + (maxY - minY) * 0.14).toFixed(1)} ${(cx + vHalfW * scale * 0.72).toFixed(1)},${(cy - vYWaist * scale).toFixed(1)} ${cx.toFixed(1)},${(minY + (maxY - minY) * 0.44).toFixed(1)} ${(cx - vHalfW * scale * 0.72).toFixed(1)},${(cy - vYWaist * scale).toFixed(1)}" fill="#f8fafc"/>`;
      silkContent += `<polygon points="${cx.toFixed(1)},${(minY + (maxY - minY) * 0.22).toFixed(1)} ${(cx + vHalfW * scale * 0.56).toFixed(1)},${(cy - vYWaist * scale).toFixed(1)} ${cx.toFixed(1)},${(minY + (maxY - minY) * 0.38).toFixed(1)} ${(cx - vHalfW * scale * 0.56).toFixed(1)},${(cy - vYWaist * scale).toFixed(1)}" fill="#111827"/>`;
      silkContent += `<polygon points="${cx.toFixed(1)},${(minY + (maxY - minY) * 0.48).toFixed(1)} ${(cx + vHalfW * scale * 0.42).toFixed(1)},${(cy - vYWaist * scale).toFixed(1)} ${cx.toFixed(1)},${(minY + (maxY - minY) * 0.72).toFixed(1)} ${(cx - vHalfW * scale * 0.42).toFixed(1)},${(cy - vYWaist * scale).toFixed(1)}" fill="#facc15"/>`;
    } else {
      silkContent = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${(maxX - minX).toFixed(1)}" height="${(maxY - minY).toFixed(1)}" fill="${defColor}"/>`;
      if (modelId === 'raia_azul') {
        silkContent += `<polygon points="${cx.toFixed(1)},${minY.toFixed(1)} ${maxX.toFixed(1)},${(cy - vYWaist * scale).toFixed(1)} ${cx.toFixed(1)},${maxY.toFixed(1)}" fill="rgba(147,197,253,0.22)"/>`;
      }
    }
  } else if (customization.silkPatternId && getSedaSpecById(customization.silkPatternId)) {
    silkContent = renderSedaPatternSvgOverlay(
      customization.silkPatternId,
      minX,
      minY,
      maxX - minX,
      maxY - minY,
    );
    for (const s of customization.shapes) {
      silkContent += renderShapeSvg(s, minX, minY, maxX - minX, maxY - minY);
    }
  } else {
    const baseColor = escapeXml(customization.silkBaseColor || defColor);
    silkContent = `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${(maxX - minX).toFixed(1)}" height="${(maxY - minY).toFixed(1)}" fill="${baseColor}"/>`;
    for (const s of customization.shapes) {
      silkContent += renderShapeSvg(s, minX, minY, maxX - minX, maxY - minY);
    }
  }

  const tailSvg = spec.hasRabiola
    ? `<path d="M ${cx.toFixed(1)} ${maxY.toFixed(1)} Q ${(cx - 5).toFixed(1)} ${(maxY + 6).toFixed(1)}, ${(cx - 11).toFixed(1)} ${(maxY + 8).toFixed(1)}" stroke="#CBD5E1" stroke-width="1.3" fill="none" stroke-linecap="round"/>`
    : '';
  const tipNubsSvg =
    raiaLayout && raiaLayout.exposedTipExt > 0
      ? `<line x1="${cx.toFixed(1)}" y1="${(minY - 2.2).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${minY.toFixed(1)}" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/><line x1="${cx.toFixed(1)}" y1="${maxY.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(maxY + 2.2).toFixed(1)}" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>`
      : '';
  const ornamentSvg = renderNoseOrnamentSvgOverlay(
    customization.noseOrnament,
    { x: cx, y: minY },
    { x: minX, y: cy - vYWaist * scale },
    { x: maxX, y: cy - vYWaist * scale },
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs>
      <clipPath id="${clipId}">
        <polygon points="${polyPts}"/>
      </clipPath>
    </defs>
    ${tailSvg}
    ${tipNubsSvg}
    <g clip-path="url(#${clipId})">${silkContent}</g>
    <polygon points="${polyPts}" fill="none" stroke="${modelId === 'raia_azul' ? '#38BDF8' : 'rgba(15,23,42,0.45)'}" stroke-width="${modelId === 'raia_azul' ? '1.3' : '1.2'}"/>
    ${ornamentSvg}
  </svg>`;
}

export interface KiteThumbnailRealSedaLayers {
  clipPoints: string;
  clipPathD?: string;
  minX: number;
  minY: number;
  spanW: number;
  spanH: number;
  sedaImageUrl: string;
  sedaBaseColor: string;
  tailDataUri: string | null;
  shapesDataUri: string | null;
  frameDataUri: string;
  isLuminous?: boolean;
  glowColor?: string;
}

/**
 * Provides clipped geometry & data-URI frame/shape layers so React KiteThumbnail
 * can render real /assets/shop/sedas/*.png artwork inside an inline <svg>.
 */
export function getKiteThumbnailRealSedaLayers(
  modelIdInput: KiteModelId,
  customization: KiteCustomizationConfig,
): KiteThumbnailRealSedaLayers | null {
  if (customization.useClassicSilk || !customization.silkPatternId) return null;
  const specSeda = getSedaSpecById(customization.silkPatternId);
  if (!specSeda) return null;

  const size = 100;
  const modelId = getModelId({ modelId: modelIdInput });
  const toSvgUri = (inner: string) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${inner}</svg>`,
    )}`;

  const hasOrnament = normalizeNoseOrnament(customization.noseOrnament).modelId !== 'none';

  if (modelId === 'tradicional') {
    const layout = computeFrameLayout(customization.frame);
    const scale = hasOrnament ? 108 : 128;
    const cx = size * 0.5;
    const cy = size * (hasOrnament ? 0.59 : 0.51);
    const toSvgX = (xNorm: number) => cx + xNorm * scale;
    const toSvgY = (yNorm: number) => cy - yNorm * scale;

    const topTip = { x: toSvgX(layout.spineOffsetX), y: toSvgY(layout.yTop) };
    const botTip = { x: toSvgX(layout.spineOffsetX), y: toSvgY(layout.yBot) };
    const upperLeft = {
      x: toSvgX(layout.upperOffsetX - layout.upperWidth * 0.5),
      y: toSvgY(layout.yUpper - layout.upperArchDown),
    };
    const upperRight = {
      x: toSvgX(layout.upperOffsetX + layout.upperWidth * 0.5),
      y: toSvgY(layout.yUpper - layout.upperArchDown),
    };
    const upperCtrl = {
      x: toSvgX(layout.upperOffsetX),
      y: toSvgY(layout.yUpper + layout.upperArchDown),
    };
    const lowerLeft = {
      x: toSvgX(layout.lowerOffsetX - layout.lowerWidth * 0.5),
      y: toSvgY(layout.yLower - layout.lowerArchDown),
    };
    const lowerRight = {
      x: toSvgX(layout.lowerOffsetX + layout.lowerWidth * 0.5),
      y: toSvgY(layout.yLower - layout.lowerArchDown),
    };
    const lowerCtrl = {
      x: toSvgX(layout.lowerOffsetX),
      y: toSvgY(layout.yLower + layout.lowerArchDown),
    };

    const clipPoints = [
      `${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)}`,
      `${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)}`,
      `${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)}`,
      `${botTip.x.toFixed(1)},${botTip.y.toFixed(1)}`,
      `${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)}`,
    ].join(' ');
    const clipPathD = `M ${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)} Q ${upperCtrl.x.toFixed(1)},${upperCtrl.y.toFixed(1)} ${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)} L ${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)} L ${botTip.x.toFixed(1)},${botTip.y.toFixed(1)} L ${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)} Z`;

    const minX = Math.min(upperLeft.x, lowerLeft.x);
    const maxX = Math.max(upperRight.x, lowerRight.x);
    const minY = toSvgY(layout.yUpper);
    const maxY = botTip.y;
    const spanW = maxX - minX;
    const spanH = maxY - minY;

    const tailSvg = `<path d="M ${botTip.x.toFixed(1)} ${botTip.y.toFixed(1)} Q ${(botTip.x - 6).toFixed(1)} ${(botTip.y + 7).toFixed(1)}, ${(botTip.x - 13).toFixed(1)} ${(botTip.y + 9).toFixed(1)}" stroke="#CBD5E1" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
    const allShapes = [...(specSeda.shapes ?? []), ...customization.shapes];
    const shapesSvg = allShapes
      .map((s) => renderShapeSvg(s, minX, minY, spanW, spanH))
      .join('');

    const spineCol = resolveStickStrokeColor(customization, 'spine');
    const upperCol = resolveStickStrokeColor(customization, 'upper');
    const lowerCol = resolveStickStrokeColor(customization, 'lower');
    const ornamentSvg = renderNoseOrnamentSvgOverlay(
      customization.noseOrnament,
      topTip,
      upperLeft,
      upperRight,
    );
    const frameSvg = `
      <polygon points="${topTip.x.toFixed(1)},${topTip.y.toFixed(1)} ${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)} ${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)} ${botTip.x.toFixed(1)},${botTip.y.toFixed(1)} ${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)} ${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)}" fill="none" stroke="#94A3B8" stroke-width="1.1"/>
      <line x1="${topTip.x.toFixed(1)}" y1="${topTip.y.toFixed(1)}" x2="${botTip.x.toFixed(1)}" y2="${botTip.y.toFixed(1)}" stroke="${spineCol}" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M ${upperLeft.x.toFixed(1)},${upperLeft.y.toFixed(1)} Q ${upperCtrl.x.toFixed(1)},${upperCtrl.y.toFixed(1)} ${upperRight.x.toFixed(1)},${upperRight.y.toFixed(1)}" fill="none" stroke="${upperCol}" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M ${lowerLeft.x.toFixed(1)},${lowerLeft.y.toFixed(1)} Q ${lowerCtrl.x.toFixed(1)},${lowerCtrl.y.toFixed(1)} ${lowerRight.x.toFixed(1)},${lowerRight.y.toFixed(1)}" fill="none" stroke="${lowerCol}" stroke-width="1.5" stroke-linecap="round"/>
      ${ornamentSvg}
    `;

    return {
      clipPoints,
      clipPathD,
      minX,
      minY,
      spanW,
      spanH,
      sedaImageUrl: specSeda.imageUrl,
      sedaBaseColor: specSeda.baseColor,
      tailDataUri: toSvgUri(tailSvg),
      shapesDataUri: shapesSvg ? toSvgUri(shapesSvg) : null,
      frameDataUri: toSvgUri(frameSvg),
      isLuminous: Boolean(specSeda.isLuminous),
      glowColor: specSeda.glowColor || specSeda.accentColor,
    };
  }

  const spec = VARIANT_KITE_SPECS[modelId];
  const raiaLayout = isTwoStickEditableModel(modelId)
    ? computeRaiaLayout(customization.frame, modelId)
    : null;
  const vYTop = raiaLayout ? raiaLayout.yTop : spec.yTop;
  const vYBot = raiaLayout ? raiaLayout.yBot : spec.yBot;
  const vYWaist = raiaLayout ? raiaLayout.yWaist : spec.yWaist;
  const vHalfW = raiaLayout ? raiaLayout.halfW : spec.halfW;
  const maxDim = Math.max(vHalfW, Math.abs(vYTop), Math.abs(vYBot), 0.25);
  const scale = Math.min(hasOrnament ? 112 : 132, (hasOrnament ? 35 : 41) / maxDim);
  const cx = size * 0.5;
  const cy = size * (hasOrnament ? 0.58 : 0.49);

  const sampleCount = 16;
  const rightPts: string[] = [];
  const leftPts: string[] = [];
  for (let i = 0; i <= sampleCount; i++) {
    const frac = i / sampleCount;
    const yNorm = vYTop + (vYBot - vYTop) * frac;
    const hw = raiaLayout ? raiaHalfWidthAtY(raiaLayout, yNorm) : variantHalfWidthAtY(modelId, yNorm);
    const sxR = cx + hw * scale;
    const sxL = cx - hw * scale;
    const sy = cy - yNorm * scale;
    rightPts.push(`${sxR.toFixed(1)},${sy.toFixed(1)}`);
    leftPts.unshift(`${sxL.toFixed(1)},${sy.toFixed(1)}`);
  }
  const clipPoints = [...rightPts, ...leftPts].join(' ');
  const minX = cx - vHalfW * scale;
  const maxX = cx + vHalfW * scale;
  const minY = cy - vYTop * scale;
  const maxY = cy - vYBot * scale;
  const spanW = maxX - minX;
  const spanH = maxY - minY;

  const tailSvg = spec.hasRabiola
    ? `<path d="M ${cx.toFixed(1)} ${maxY.toFixed(1)} Q ${(cx - 5).toFixed(1)} ${(maxY + 6).toFixed(1)}, ${(cx - 11).toFixed(1)} ${(maxY + 8).toFixed(1)}" stroke="#CBD5E1" stroke-width="1.3" fill="none" stroke-linecap="round"/>`
    : '';
  const allShapes = [...(specSeda.shapes ?? []), ...customization.shapes];
  const shapesSvg = allShapes
    .map((s) => renderShapeSvg(s, minX, minY, spanW, spanH))
    .join('');
  const ornamentSvg = renderNoseOrnamentSvgOverlay(
    customization.noseOrnament,
    { x: cx, y: minY },
    { x: minX, y: cy - vYWaist * scale },
    { x: maxX, y: cy - vYWaist * scale },
  );
  const frameSvg = `<polygon points="${clipPoints}" fill="none" stroke="rgba(15,23,42,0.45)" stroke-width="1.2"/>${ornamentSvg}`;

  return {
    clipPoints,
    minX,
    minY,
    spanW,
    spanH,
    sedaImageUrl: specSeda.imageUrl,
    sedaBaseColor: specSeda.baseColor,
    tailDataUri: tailSvg ? toSvgUri(tailSvg) : null,
    shapesDataUri: shapesSvg ? toSvgUri(shapesSvg) : null,
    frameDataUri: toSvgUri(frameSvg),
    isLuminous: Boolean(specSeda.isLuminous),
    glowColor: specSeda.glowColor || specSeda.accentColor,
  };
}

export function kiteThumbnailDataUri(
  modelId: KiteModelId,
  customization: KiteCustomizationConfig,
): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    buildKiteThumbnailSvg(modelId, customization),
  )}`;
}
