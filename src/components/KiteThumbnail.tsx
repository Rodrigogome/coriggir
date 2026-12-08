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
    return (
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={alt}
        data-testid={`kite-thumb-${modelId}`}
        data-custom-base={customization.silkBaseColor}
        data-classic-silk={String(customization.useClassicSilk)}
        data-shapes-count={customization.shapes.length}
        className={className}
      >
        <defs>
          <clipPath id={clipId}>
            <polygon points={realSedaLayers.clipPoints} />
          </clipPath>
        </defs>
        {realSedaLayers.tailDataUri && (
          <image href={realSedaLayers.tailDataUri} x="0" y="0" width="100" height="100" />
        )}
        <g clipPath={`url(#${clipId})`}>
          <rect
            x={realSedaLayers.minX}
            y={realSedaLayers.minY}
            width={realSedaLayers.spanW}
            height={realSedaLayers.spanH}
            fill={realSedaLayers.sedaBaseColor}
          />
          <image
            href={realSedaLayers.sedaImageUrl}
            x={realSedaLayers.minX}
            y={realSedaLayers.minY}
            width={realSedaLayers.spanW}
            height={realSedaLayers.spanH}
            preserveAspectRatio="xMidYMid slice"
          />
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
