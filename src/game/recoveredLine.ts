import type { KiteCustomizationConfig, KiteModelId } from './kiteCustomization';
import { getLineTypeSpec } from './kiteLineTypes';
import type { CutKiteEntityState } from './kiteCruzo';

import type { SerializedRecoveredLineSegment } from './kiteInventory';

export interface LineVisualProfile {
  lineId: string;
  label: string;
  colorHex: number;
  thickness: number; // relative diameter multiplier (~0.85..1.6)
  fiberScale: number; // twisted cotton/nylon grain spatial frequency
}

export interface LineChainSegment {
  id: string;
  lineId: string;
  label: string;
  colorHex: number;
  thickness: number;
  fiberScale: number;
  lengthMeters: number;
  source: 'carretilha' | 'captured';
  cutId?: string;
}

export interface CarretilhaLineChain {
  segments: LineChainSegment[]; // Ordered strictly from spool core [0] -> outermost tip [N-1]
  totalLengthMeters: number;
}

export interface AirborneLineSpan {
  uStart: number; // 0..1 along physical line (0 = spool/hand, 1 = kite)
  uEnd: number; // 0..1
  segment: LineChainSegment;
}

export interface WoundSpoolLayer {
  segment: LineChainSegment;
  woundMeters: number;
  fillFraction: number; // fraction of spool capacity / total wound meters
}

export interface AirborneLineLayout {
  spans: AirborneLineSpan[];
  knotParamsU: number[];
  knotSegments: Array<{ u: number; prevColorHex: number; nextColorHex: number }>;
  woundLayers: WoundSpoolLayer[];
  totalWoundMeters: number;
  totalChainMeters: number;
  airborneMeters: number;
}

export interface CapturedVoadaSession {
  cutId: string;
  modelId: KiteModelId;
  kiteName: string;
  fromPlayer: boolean;
  customization: KiteCustomizationConfig;
  rabiolaMeters: number;
  kiteScale: number;
  capturedSegment: LineChainSegment;
  isTiedToCarretilha: boolean;
  tiedSegmentId: string | null;
  knotTieAnimTimer: number; // counts down from KNOT_TIE_ANIM_DURATION -> 0
  knotTieAnimDuration: number;
}

export const KNOT_TIE_ANIM_DURATION_SEC = 0.72;
export const DEFAULT_TIE_GREEN_LEAD_METERS = 1.45;

const LINE_PROFILE_TRAITS: Record<string, { thickness: number; fiberScale: number }> = {
  'linha-comum': { thickness: 0.9, fiberScale: 0.85 },
  'linha-pura-55': { thickness: 0.94, fiberScale: 0.92 },
  'linha-krypton-x': { thickness: 1.0, fiberScale: 1.0 },
  'linha-blazor': { thickness: 1.12, fiberScale: 1.32 },
  'linha-furyon': { thickness: 1.16, fiberScale: 1.24 },
  'linha-zorvex': { thickness: 1.26, fiberScale: 1.15 },
  'linha-omega-z': { thickness: 1.32, fiberScale: 1.4 },
  'linha-drako-z': { thickness: 1.4, fiberScale: 1.48 },
  'linha-cyberfio': { thickness: 1.44, fiberScale: 1.52 },
  'linha-viper-pro': { thickness: 1.36, fiberScale: 1.22 },
  'linha-nexus-line': { thickness: 1.38, fiberScale: 1.26 },
  'linha-shadowx': { thickness: 1.42, fiberScale: 1.38 },
  'linha-vortexia': { thickness: 1.48, fiberScale: 1.44 },
  'linha-hyperion': { thickness: 1.52, fiberScale: 1.48 },
  'linha-titanio-v9': { thickness: 1.56, fiberScale: 1.56 },
  'linha-kronos-4d': { thickness: 1.58, fiberScale: 1.6 },
  'linha-aetheron': { thickness: 1.64, fiberScale: 1.66 },
  'linha-encerada': { thickness: 1.18, fiberScale: 1.12 },
  'linha-chilena': { thickness: 1.35, fiberScale: 1.42 },
  'linha-indiana': { thickness: 1.5, fiberScale: 1.55 },
};

export function getLineVisualProfile(
  lineId?: string | null,
  overrideColorHex?: number | null,
): LineVisualProfile {
  const spec = getLineTypeSpec(lineId);
  const traits = LINE_PROFILE_TRAITS[spec.id] ?? {
    thickness: 1.0 + Math.min(0.55, Math.max(0, (spec.cutPower - 1.0) * 0.35)),
    fiberScale: 1.0 + Math.min(0.6, Math.max(0, (spec.frictionGrip - 1.0) * 0.6)),
  };
  return {
    lineId: spec.id,
    label: spec.name,
    colorHex: overrideColorHex != null ? overrideColorHex : spec.colorHex,
    thickness: traits.thickness,
    fiberScale: traits.fiberScale,
  };
}

let lineSegmentSeq = 1;

function nextSegmentId(prefix: string): string {
  lineSegmentSeq += 1;
  return `${prefix}-${lineSegmentSeq}`;
}

export function createCarretilhaLineChain(
  baseLineId?: string | null,
  overrideColorHex?: number | null,
  availableBaseMeters?: number,
): CarretilhaLineChain {
  const spec = getLineTypeSpec(baseLineId);
  const profile = getLineVisualProfile(spec.id, overrideColorHex);
  const len =
    availableBaseMeters !== undefined && Number.isFinite(availableBaseMeters)
      ? Math.max(0, Math.min(spec.maxLineMeters, Math.round(availableBaseMeters * 100) / 100))
      : Math.max(10, spec.maxLineMeters);
  const baseSegment: LineChainSegment = {
    id: 'carretilha-base',
    lineId: spec.id,
    label: spec.name,
    colorHex: profile.colorHex,
    thickness: profile.thickness,
    fiberScale: profile.fiberScale,
    lengthMeters: len,
    source: 'carretilha',
  };
  return {
    segments: [baseSegment],
    totalLengthMeters: baseSegment.lengthMeters,
  };
}

export function recomputeChainTotal(chain: CarretilhaLineChain): number {
  let sum = 0;
  for (let i = 0; i < chain.segments.length; i++) {
    const s = chain.segments[i];
    if (s.lengthMeters > 0) sum += s.lengthMeters;
  }
  chain.totalLengthMeters = Math.round(sum * 1000) / 1000;
  return chain.totalLengthMeters;
}

/**
 * Updates the carretilha's base spool line when the player swaps line in Inventory/Shop,
 * preserving any previously incorporated voada segments wound on top.
 */
export function syncCarretilhaBaseLine(
  chain: CarretilhaLineChain,
  baseLineId?: string | null,
  availableBaseMeters?: number,
): CarretilhaLineChain {
  const spec = getLineTypeSpec(baseLineId);
  const profile = getLineVisualProfile(spec.id);
  const baseIdx = chain.segments.findIndex((s) => s.source === 'carretilha');
  const len =
    availableBaseMeters !== undefined && Number.isFinite(availableBaseMeters)
      ? Math.max(0, Math.min(spec.maxLineMeters, Math.round(availableBaseMeters * 100) / 100))
      : Math.max(10, spec.maxLineMeters);
  const nextBase: LineChainSegment = {
    id: baseIdx >= 0 ? chain.segments[baseIdx].id : 'carretilha-base',
    lineId: spec.id,
    label: spec.name,
    colorHex: profile.colorHex,
    thickness: profile.thickness,
    fiberScale: profile.fiberScale,
    lengthMeters: len,
    source: 'carretilha',
  };
  if (baseIdx >= 0) {
    chain.segments[baseIdx] = nextBase;
  } else {
    chain.segments.unshift(nextBase);
  }
  recomputeChainTotal(chain);
  return chain;
}

export function hydrateCarretilhaLineChain(
  baseLineId?: string | null,
  availableBaseMeters?: number,
  savedRecoveredSegments?: readonly SerializedRecoveredLineSegment[] | null,
): CarretilhaLineChain {
  const chain = createCarretilhaLineChain(baseLineId, null, availableBaseMeters);
  if (savedRecoveredSegments && savedRecoveredSegments.length > 0) {
    const seenIds = new Set<string>(chain.segments.map((s) => s.id));
    for (let i = 0; i < savedRecoveredSegments.length; i++) {
      const seg = savedRecoveredSegments[i];
      if (!seg || seg.lengthMeters < 0.1 || seenIds.has(seg.id)) continue;
      seenIds.add(seg.id);
      const profile = getLineVisualProfile(seg.lineId, seg.colorHex);
      chain.segments.push({
        id: seg.id,
        lineId: profile.lineId,
        label: seg.label || profile.label,
        colorHex: seg.colorHex ?? profile.colorHex,
        thickness: seg.thickness ?? profile.thickness,
        fiberScale: seg.fiberScale ?? profile.fiberScale,
        lengthMeters: Math.round(seg.lengthMeters * 100) / 100,
        source: 'captured',
        ...(seg.cutId ? { cutId: seg.cutId } : {}),
      });
    }
    recomputeChainTotal(chain);
  }
  return chain;
}

export function extractSavedRecoveredSegments(
  chain: CarretilhaLineChain,
): SerializedRecoveredLineSegment[] {
  const out: SerializedRecoveredLineSegment[] = [];
  for (let i = 0; i < chain.segments.length; i++) {
    const s = chain.segments[i];
    if (s.source !== 'captured' || s.lengthMeters < 0.1) continue;
    out.push({
      id: s.id,
      lineId: s.lineId,
      label: s.label,
      colorHex: s.colorHex,
      thickness: s.thickness,
      fiberScale: s.fiberScale,
      lengthMeters: Math.round(s.lengthMeters * 100) / 100,
      source: 'captured',
      ...(s.cutId ? { cutId: s.cutId } : {}),
    });
  }
  return out;
}

export function hasRecoveredCutId(
  chain: CarretilhaLineChain,
  cutId: string | null | undefined,
  savedCutIds?: readonly string[] | null,
): boolean {
  if (!cutId) return false;
  if (savedCutIds && savedCutIds.includes(cutId)) return true;
  const prefix = `voada-${cutId}-`;
  for (let i = 0; i < chain.segments.length; i++) {
    const seg = chain.segments[i];
    if (seg.source !== 'captured') continue;
    if (seg.cutId === cutId || seg.id.startsWith(prefix)) return true;
  }
  return false;
}

export interface GrabbedTrailingStretchResult {
  recoveredMeters: number;
  positions: Float32Array;
  nodeCount: number;
  grabParamU: number;
}

/**
 * Computes the physically reachable/gathered stretch of a voada trailing line (from kite bridle
 * node 0 up to the grabbed point paramU), clamping strictly to [0.5, totalTrailingMeters] so no
 * extra meters can ever be invented. When the player reaches near the severed tip (u >= 0.88),
 * the full trailing line is gathered.
 */
export function measureGrabbedTrailingStretch(
  trailingPositions: Float32Array,
  trailingNodeCount: number,
  totalTrailingMeters: number,
  grabParamU: number,
): GrabbedTrailingStretchResult {
  const safeTotal = Math.max(0.5, totalTrailingMeters);
  const clampedU = Math.max(0.05, Math.min(1, Number.isFinite(grabParamU) ? grabParamU : 1));
  const effectiveU = clampedU >= 0.88 ? 1.0 : clampedU;
  const recoveredMeters = Math.max(
    0.5,
    Math.min(safeTotal, Math.round(safeTotal * effectiveU * 100) / 100),
  );

  if (trailingNodeCount < 2 || trailingPositions.length < trailingNodeCount * 3) {
    return {
      recoveredMeters,
      positions: trailingPositions,
      nodeCount: trailingNodeCount,
      grabParamU: effectiveU,
    };
  }

  if (effectiveU >= 0.999) {
    return {
      recoveredMeters: safeTotal,
      positions: trailingPositions,
      nodeCount: trailingNodeCount,
      grabParamU: 1.0,
    };
  }

  const span = trailingNodeCount - 1;
  const exactIdx = effectiveU * span;
  const lastFullIdx = Math.min(span - 1, Math.floor(exactIdx));
  const frac = Math.max(0, Math.min(1, exactIdx - lastFullIdx));
  const outCount = Math.max(2, lastFullIdx + 2);
  const sliced = new Float32Array(outCount * 3);
  for (let i = 0; i <= lastFullIdx; i++) {
    sliced[i * 3] = trailingPositions[i * 3];
    sliced[i * 3 + 1] = trailingPositions[i * 3 + 1];
    sliced[i * 3 + 2] = trailingPositions[i * 3 + 2];
  }
  const a0 = lastFullIdx * 3;
  const b0 = Math.min(span, lastFullIdx + 1) * 3;
  const endIdx = (outCount - 1) * 3;
  sliced[endIdx] = trailingPositions[a0] + (trailingPositions[b0] - trailingPositions[a0]) * frac;
  sliced[endIdx + 1] =
    trailingPositions[a0 + 1] + (trailingPositions[b0 + 1] - trailingPositions[a0 + 1]) * frac;
  sliced[endIdx + 2] =
    trailingPositions[a0 + 2] + (trailingPositions[b0 + 2] - trailingPositions[a0 + 2]) * frac;

  return {
    recoveredMeters,
    positions: sliced,
    nodeCount: outCount,
    grabParamU: effectiveU,
  };
}

export function createCapturedSegmentFromCutKite(
  cutState: Pick<CutKiteEntityState, 'cutId' | 'lineId' | 'lineColorHex' | 'trailingLineMeters'>,
  trailingLengthMeters: number,
): LineChainSegment {
  const lineId = cutState.lineId ?? 'linha-zorvex';
  const profile = getLineVisualProfile(lineId, cutState.lineColorHex ?? null);
  const len = Math.max(0.5, Math.round(trailingLengthMeters * 100) / 100);
  return {
    id: nextSegmentId(`voada-${cutState.cutId}`),
    lineId: profile.lineId,
    label: profile.label,
    colorHex: profile.colorHex,
    thickness: profile.thickness,
    fiberScale: profile.fiberScale,
    lengthMeters: len,
    source: 'captured',
    cutId: cutState.cutId,
  };
}

export function incorporateCapturedLineSegment(
  chain: CarretilhaLineChain,
  captured: LineChainSegment,
): { added: boolean; segmentId: string; newTotalMeters: number } {
  const existing = chain.segments.find(
    (s) => s.id === captured.id || (captured.cutId && s.cutId === captured.cutId),
  );
  if (existing) {
    return {
      added: false,
      segmentId: existing.id,
      newTotalMeters: recomputeChainTotal(chain),
    };
  }
  const cloned: LineChainSegment = {
    ...captured,
    lengthMeters: Math.max(0.5, captured.lengthMeters),
    source: 'captured',
  };
  chain.segments.push(cloned);
  const newTotalMeters = recomputeChainTotal(chain);
  return {
    added: true,
    segmentId: cloned.id,
    newTotalMeters,
  };
}

/**
 * Trims severed outer meters from the player's carretilha chain if the player's flying
 * line is cut in cruzo/wire, keeping the base spool segment healthy (>= 10m).
 */
export function trimOuterLineFromChain(
  chain: CarretilhaLineChain,
  lostOuterMeters: number,
): number {
  let remainingToTrim = Math.max(0, lostOuterMeters);
  if (remainingToTrim <= 0) return recomputeChainTotal(chain);

  while (chain.segments.length > 1 && remainingToTrim > 0.01) {
    const outer = chain.segments[chain.segments.length - 1];
    if (outer.source === 'carretilha') break;
    if (outer.lengthMeters <= remainingToTrim + 0.05) {
      remainingToTrim -= outer.lengthMeters;
      chain.segments.pop();
    } else {
      outer.lengthMeters = Math.round((outer.lengthMeters - remainingToTrim) * 100) / 100;
      remainingToTrim = 0;
    }
  }
  return recomputeChainTotal(chain);
}

/**
 * Consumes lost line meters from a cut/break: outer captured voada segments are trimmed first,
 * and any remaining lost meters permanently consume the carretilha's base spool stock (down to 0m).
 */
export function consumeChainFromCut(
  chain: CarretilhaLineChain,
  lostOuterMeters: number,
): { newTotalMeters: number; baseLostMeters: number; baseRemainingMeters: number } {
  let remainingToTrim = Math.max(0, lostOuterMeters);
  if (remainingToTrim > 0) {
    while (chain.segments.length > 0 && remainingToTrim > 0.01) {
      const outer = chain.segments[chain.segments.length - 1];
      if (outer.source === 'carretilha') break;
      if (outer.lengthMeters <= remainingToTrim + 0.05) {
        remainingToTrim -= outer.lengthMeters;
        chain.segments.pop();
      } else {
        outer.lengthMeters = Math.round((outer.lengthMeters - remainingToTrim) * 100) / 100;
        remainingToTrim = 0;
      }
    }
  }
  let baseLostMeters = 0;
  const baseSeg = chain.segments.find((s) => s.source === 'carretilha');
  if (baseSeg && remainingToTrim > 0) {
    baseLostMeters = Math.min(baseSeg.lengthMeters, remainingToTrim);
    baseSeg.lengthMeters = Math.max(0, Math.round((baseSeg.lengthMeters - baseLostMeters) * 100) / 100);
  }
  const newTotalMeters = recomputeChainTotal(chain);
  return {
    newTotalMeters,
    baseLostMeters: Math.round(baseLostMeters * 100) / 100,
    baseRemainingMeters: baseSeg ? baseSeg.lengthMeters : 0,
  };
}

/**
 * Pure 1D solver projecting a player's multi-segment carretilha chain onto the airborne
 * tether [0..1] (spool/hand -> kite) and onto the spool's remaining wound layers.
 */
export function computeAirborneLineLayout(
  chain: CarretilhaLineChain,
  activeLineLengthMeters: number,
  heldUntiedSegment: LineChainSegment | null = null,
): AirborneLineLayout {
  if (heldUntiedSegment) {
    const clampedAir = Math.max(0.5, Math.min(heldUntiedSegment.lengthMeters, activeLineLengthMeters));
    const totalWoundMeters = recomputeChainTotal(chain);
    const woundLayers: WoundSpoolLayer[] = chain.segments.map((seg) => ({
      segment: seg,
      woundMeters: seg.lengthMeters,
      fillFraction: totalWoundMeters > 0 ? seg.lengthMeters / totalWoundMeters : 0,
    }));
    return {
      spans: [
        {
          uStart: 0,
          uEnd: 1,
          segment: heldUntiedSegment,
        },
      ],
      knotParamsU: [],
      knotSegments: [],
      woundLayers,
      totalWoundMeters,
      totalChainMeters: totalWoundMeters,
      airborneMeters: clampedAir,
    };
  }

  const totalChainMeters = recomputeChainTotal(chain);
  const airborneMeters = Math.max(0, Math.min(totalChainMeters, activeLineLengthMeters));
  const normAirborne = Math.max(0.05, airborneMeters);
  const unwoundStartM = Math.max(0, totalChainMeters - airborneMeters);

  const spans: AirborneLineSpan[] = [];
  const woundLayers: WoundSpoolLayer[] = [];

  let cursorM = 0;
  for (let i = 0; i < chain.segments.length; i++) {
    const seg = chain.segments[i];
    const segStartM = cursorM;
    const segEndM = cursorM + seg.lengthMeters;
    cursorM = segEndM;

    // Portion of this segment still wound on the spool: [segStartM, min(segEndM, unwoundStartM)]
    const woundMeters = Math.max(0, Math.min(segEndM, unwoundStartM) - segStartM);
    if (woundMeters > 0.01 || (i === 0 && seg.source === 'carretilha')) {
      woundLayers.push({
        segment: seg,
        woundMeters,
        fillFraction: 0,
      });
    }

    // Portion of this segment currently extended in the air: [max(segStartM, unwoundStartM), segEndM]
    const airStartM = Math.max(segStartM, unwoundStartM);
    const airEndM = segEndM;
    if (airEndM - airStartM > 0.005) {
      const uStart = Math.max(0, Math.min(1, (airStartM - unwoundStartM) / normAirborne));
      const uEnd = Math.max(0, Math.min(1, (airEndM - unwoundStartM) / normAirborne));
      if (uEnd - uStart > 1e-4) {
        spans.push({ uStart, uEnd, segment: seg });
      }
    }
  }

  // Fallback if airborneMeters < 0.05 edge
  if (spans.length === 0 && chain.segments.length > 0) {
    spans.push({
      uStart: 0,
      uEnd: 1,
      segment: chain.segments[chain.segments.length - 1],
    });
  } else {
    // Normalize outer boundaries tightly to [0..1]
    spans[0].uStart = 0;
    spans[spans.length - 1].uEnd = 1;
  }

  let totalWoundMeters = 0;
  for (let i = 0; i < woundLayers.length; i++) {
    totalWoundMeters += woundLayers[i].woundMeters;
  }
  const denomWound = Math.max(0.01, totalWoundMeters);
  for (let i = 0; i < woundLayers.length; i++) {
    woundLayers[i].fillFraction = woundLayers[i].woundMeters / denomWound;
  }

  const knotParamsU: number[] = [];
  const knotSegments: Array<{ u: number; prevColorHex: number; nextColorHex: number }> = [];
  for (let i = 0; i < spans.length - 1; i++) {
    const u = spans[i].uEnd;
    if (u > 0.002 && u < 0.998) {
      knotParamsU.push(u);
      knotSegments.push({
        u,
        prevColorHex: spans[i].segment.colorHex,
        nextColorHex: spans[i + 1].segment.colorHex,
      });
    }
  }

  return {
    spans,
    knotParamsU,
    knotSegments,
    woundLayers,
    totalWoundMeters,
    totalChainMeters,
    airborneMeters,
  };
}

export function resolveChainSegmentAtAirborneParam(
  chain: CarretilhaLineChain,
  activeLineLengthMeters: number,
  paramU: number,
  heldUntiedSegment: LineChainSegment | null = null,
): { lineId: string; isNearKnot: boolean; playerDurabilityMult: number } {
  if (heldUntiedSegment) {
    return {
      lineId: heldUntiedSegment.lineId,
      isNearKnot: false,
      playerDurabilityMult: 1.0,
    };
  }
  const layout = computeAirborneLineLayout(chain, activeLineLengthMeters, null);
  const u = Math.max(0, Math.min(1, Number.isFinite(paramU) ? paramU : 0.5));
  let matched = layout.spans[layout.spans.length - 1]?.segment;
  for (let i = 0; i < layout.spans.length; i++) {
    const sp = layout.spans[i];
    if (u >= sp.uStart - 1e-4 && u <= sp.uEnd + 1e-4) {
      matched = sp.segment;
      break;
    }
  }
  let isNearKnot = false;
  for (let i = 0; i < layout.knotParamsU.length; i++) {
    if (Math.abs(u - layout.knotParamsU[i]) <= 0.045) {
      isNearKnot = true;
      break;
    }
  }
  return {
    lineId: matched?.lineId ?? chain.segments[chain.segments.length - 1]?.lineId ?? 'linha-krypton-x',
    isNearKnot,
    playerDurabilityMult: isNearKnot ? 0.88 : 1.0,
  };
}

export interface TieLineAttemptResult {
  ok: boolean;
  reason: 'not_holding' | 'already_tied' | 'tied';
  newTotalMeters: number;
  initialCombinedLineLength: number;
  knotLeadMeters: number;
  message: string;
}

/**
 * Verifies the player is holding an untied recovered line and incorporates it onto
 * the player's carretilha line chain, leaving a visible green+blue knot span right
 * ahead of the player's carretilha/hand.
 */
export function attemptTieCapturedLine(
  session: CapturedVoadaSession | null,
  chain: CarretilhaLineChain,
  currentAirborneLineLength: number,
  currentDistanceToKite: number,
): TieLineAttemptResult {
  if (!session) {
    return {
      ok: false,
      reason: 'not_holding',
      newTotalMeters: recomputeChainTotal(chain),
      initialCombinedLineLength: currentAirborneLineLength,
      knotLeadMeters: 0,
      message: 'Você não está segurando nenhuma linha de pipa voada! Use [T] perto de uma linha solta.',
    };
  }
  if (session.isTiedToCarretilha) {
    return {
      ok: false,
      reason: 'already_tied',
      newTotalMeters: recomputeChainTotal(chain),
      initialCombinedLineLength: currentAirborneLineLength,
      knotLeadMeters: 0,
      message: 'Esta linha já foi amarrada à sua carretilha.',
    };
  }

  const inc = incorporateCapturedLineSegment(chain, session.capturedSegment);
  session.isTiedToCarretilha = true;
  session.tiedSegmentId = inc.segmentId;
  session.knotTieAnimDuration = KNOT_TIE_ANIM_DURATION_SEC;
  session.knotTieAnimTimer = KNOT_TIE_ANIM_DURATION_SEC;

  // Give just enough of the player's carretilha base line in front of the hand so
  // [carretilha -> base line -> KNOT -> captured line -> kite] is visibly continuous right away!
  const desiredBaseLead = Math.max(
    DEFAULT_TIE_GREEN_LEAD_METERS,
    currentDistanceToKite - session.capturedSegment.lengthMeters + 0.85,
  );
  const initialCombinedLineLength = Math.min(
    inc.newTotalMeters,
    Math.max(
      session.capturedSegment.lengthMeters + DEFAULT_TIE_GREEN_LEAD_METERS,
      session.capturedSegment.lengthMeters + desiredBaseLead,
    ),
  );

  return {
    ok: true,
    reason: 'tied',
    newTotalMeters: inc.newTotalMeters,
    initialCombinedLineLength,
    knotLeadMeters: Math.max(0, initialCombinedLineLength - session.capturedSegment.lengthMeters),
    message: `Linha amarrada! Nó feito (+${session.capturedSegment.lengthMeters.toFixed(1)}m · total ${Math.round(inc.newTotalMeters)}m na carretilha).`,
  };
}

export type TActionDecision =
  | { action: 'grab'; cutId: string }
  | { action: 'blocked_snagged'; kiteName: string; snagHeight: number }
  | { action: 'already_holding' }
  | { action: 'already_flying_own_kite' }
  | { action: 'none_nearby' };

/**
 * Pure decision gate for pressing T: T NEVER teleports a cut kite toward the player.
 * It allows physically grabbing any reachable trailing line segment (even when the kite
 * is snagged on a wire, roof, building, or tree), or reports why it cannot.
 */
export function resolveTActionDecision(params: {
  isFlyingKite: boolean;
  isHoldingRecoveredLine: boolean;
  nearbyMatch: { cutState: CutKiteEntityState } | null;
  nearbySnaggedKite: CutKiteEntityState | null;
}): TActionDecision {
  if (params.isHoldingRecoveredLine) {
    return { action: 'already_holding' };
  }
  if (params.isFlyingKite) {
    return { action: 'already_flying_own_kite' };
  }
  if (params.nearbyMatch) {
    return { action: 'grab', cutId: params.nearbyMatch.cutState.cutId };
  }
  if (params.nearbySnaggedKite) {
    return {
      action: 'blocked_snagged',
      kiteName: params.nearbySnaggedKite.kiteName,
      snagHeight: params.nearbySnaggedKite.snagHeightAboveGround ?? 4.0,
    };
  }
  return { action: 'none_nearby' };
}

export function formatLineColorBadgeHex(colorHex: number): string {
  return `#${Math.max(0, Math.min(0xffffff, Math.round(colorHex))).toString(16).padStart(6, '0')}`;
}
