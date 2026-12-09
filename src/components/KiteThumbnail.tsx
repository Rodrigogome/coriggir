import React, { useId, useMemo } from 'react';
import type { KiteCustomizationConfig, KiteModelId } from '../game/kiteCustomization';
import {
  buildKiteThumbnailSvg,
  getKiteThumbnailRealSedaLayers,
} from '../game/kiteThumbnail';

interface KiteThumbnailProps {
  modelId: KiteModelId;
  customization: KiteCustomizationConfig;
  alt: string;
  className?: string;
}

export const KiteThumbnail: React.FC<KiteThumbnailProps> = ({
  modelId,
  customization,
  alt,
  className = 'w-14 h-14 object-contain pointer-events-none',
}) => {
  const uid = useId().replace(/:/g, '');
  const realSedaLayers = useMemo(
    () => getKiteThumbnailRealSedaLayers(modelId, customization),
    [modelId, customization],
  );

  const src = useMemo(() => {
    if (realSedaLayers) return null;
    const svg = buildKiteThumbnailSvg(modelId, customization, `kt_${uid}`);
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }, [modelId, customization, uid, realSedaLayers]);

  if (realSedaLayers) {
    const clipId = `kt_real_${uid}`;
    const glowFilterId = `kt_glow_${uid}`;
    const glowHex = realSedaLayers.glowColor || '#38bdf8';
    return (
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={alt}
        data-testid={`kite-thumb-${modelId}`}
        data-custom-base={customization.silkBaseColor}
        data-classic-silk={String(customization.useClassicSilk)}
        data-shapes-count={customization.shapes.length}
        data-luminous={realSedaLayers.isLuminous ? 'true' : undefined}
        className={className}
      >
        <defs>
          <clipPath id={clipId}>
            {realSedaLayers.clipPathD ? (
              <path d={realSedaLayers.clipPathD} />
            ) : (
              <polygon points={realSedaLayers.clipPoints} />
            )}
          </clipPath>
          {realSedaLayers.isLuminous && (
            <filter id={glowFilterId} x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="0" stdDeviation="2.6" floodColor={glowHex} floodOpacity="0.85" />
            </filter>
          )}
        </defs>
        {realSedaLayers.tailDataUri && (
          <image href={realSedaLayers.tailDataUri} x="0" y="0" width="100" height="100" />
        )}
        <g clipPath={`url(#${clipId})`} filter={realSedaLayers.isLuminous ? `url(#${glowFilterId})` : undefined}>
          <rect
            x={realSedaLayers.minX}
            y={realSedaLayers.minY}
            width={realSedaLayers.spanW}
            height={realSedaLayers.spanH}
            fill={realSedaLayers.sedaBaseColor}
          />
          {realSedaLayers.sedaImageUrl && (
            <image
              href={realSedaLayers.sedaImageUrl}
              x={realSedaLayers.minX}
              y={realSedaLayers.minY}
              width={realSedaLayers.spanW}
              height={realSedaLayers.spanH}
              preserveAspectRatio="xMidYMid slice"
            />
          )}
          {realSedaLayers.shapesDataUri && (
            <image href={realSedaLayers.shapesDataUri} x="0" y="0" width="100" height="100" />
          )}
        </g>
        <image href={realSedaLayers.frameDataUri} x="0" y="0" width="100" height="100" />
      </svg>
    );
  }

  return (
    <img
      src={src ?? ''}
      alt={alt}
      data-testid={`kite-thumb-${modelId}`}
      data-custom-base={customization.silkBaseColor}
      data-classic-silk={String(customization.useClassicSilk)}
      data-shapes-count={customization.shapes.length}
      className={className}
    />
  );
};
