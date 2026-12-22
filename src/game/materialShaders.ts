import * as THREE from 'three';

const _tmpColor = new THREE.Color();
const _tmpHsl = { h: 0, s: 0, l: 0 };

/**
 * Calibrates bright/saturated hex colors into natural, sun-weathered Brazilian tones
 * while preserving hue identity and subtle per-building variation.
 */
export function naturalizeArchitecturalColor(
  hex: string,
  variationSeed = 0,
  saturationScale = 0.58,
): string {
  _tmpColor.set(hex);
  _tmpColor.getHSL(_tmpHsl);

  const maxSat = 0.44;
  const nextS = Math.min(maxSat, _tmpHsl.s * saturationScale);

  const jitter = Math.sin(variationSeed * 12.9898) * 0.035;
  const nextL = THREE.MathUtils.clamp(_tmpHsl.l * 0.94 + 0.02 + jitter, 0.16, 0.84);

  _tmpColor.setHSL(_tmpHsl.h, nextS, nextL);
  return `#${_tmpColor.getHexString()}`;
}

/**
 * Softens hyper-saturated clothing / prop colors so NPCs, bikes, and laundry look photographic.
 */
export function naturalizeFabricColor(hex: string | number, saturationScale = 0.72): string {
  _tmpColor.set(hex);
  _tmpColor.getHSL(_tmpHsl);
  const nextS = Math.min(0.62, _tmpHsl.s * saturationScale);
  const nextL = THREE.MathUtils.clamp(_tmpHsl.l * 0.95 + 0.015, 0.14, 0.82);
  _tmpColor.setHSL(_tmpHsl.h, nextS, nextL);
  return `#${_tmpColor.getHexString()}`;
}

export interface BoxWorldUvOptions {
  /** Number of world meters covered by 1 repeat of the texture tile (e.g. 2.6m for brick, 3.8m for plaster). */
  metersPerTile: number;
  /** Enables subtle ground splash grime near box bottom and under-eave AO near top of side walls. */
  weatheringStrength?: number;
  /** Optional random per-instance tint & grime modulation amplitude. */
  worldVariation?: number;
  /** Cache key so Three.js shares compiled shader programs per configuration. */
  cacheKey: string;
}

/**
 * Injects world-meter UV scaling for unitBox / scaled meshes (both regular Mesh & InstancedMesh)
 * plus realistic vertical ground-splash darkening, top eave AO, subtle sun-bleach gradient,
 * and mineral patch variation.
 */
export function applyBoxWorldUvAndWeathering(
  material: THREE.MeshStandardMaterial,
  opts: BoxWorldUvOptions,
): THREE.MeshStandardMaterial {
  const tileInv = 1.0 / Math.max(0.25, opts.metersPerTile);
  const weatherStr = opts.weatheringStrength ?? 0.24;
  const worldVar = opts.worldVariation ?? 0.08;

  material.customProgramCacheKey = () => `${opts.cacheKey}-v3`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBoxTileInv = { value: tileInv };
    shader.uniforms.uBoxWeatherStrength = { value: weatherStr };
    shader.uniforms.uBoxWorldVar = { value: worldVar };

    shader.vertexShader =
      `varying vec3 vBoxWeatherWorldPos;\nvarying float vBoxLocalY;\nvarying float vBoxTotalH;\nvarying float vBoxIsSide;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      #ifdef USE_INSTANCING
        mat4 boxInstMat = modelMatrix * instanceMatrix;
      #else
        mat4 boxInstMat = modelMatrix;
      #endif
      vec3 boxScaleVec = vec3(
        length(boxInstMat[0].xyz),
        length(boxInstMat[1].xyz),
        length(boxInstMat[2].xyz)
      );
      vec4 boxWp = boxInstMat * vec4(transformed, 1.0);
      vBoxWeatherWorldPos = boxWp.xyz;
      vBoxLocalY = (position.y + 0.5) * boxScaleVec.y;
      vBoxTotalH = max(boxScaleVec.y, 0.2);
      vBoxIsSide = step(abs(objectNormal.y), 0.5);

      vec2 boxFaceMeters = abs(objectNormal.x) > 0.5
        ? vec2(boxScaleVec.z, boxScaleVec.y)
        : (abs(objectNormal.y) > 0.5
          ? vec2(boxScaleVec.x, boxScaleVec.z)
          : vec2(boxScaleVec.x, boxScaleVec.y));
      vec2 boxOffset = fract(vec2(
        dot(boxInstMat[3].xz, vec2(0.037, 0.023)),
        dot(boxInstMat[3].xz, vec2(0.019, 0.041))
      ));
      vec2 boxTileUv = uv * boxFaceMeters * ${tileInv.toFixed(6)} + boxOffset;

      #ifdef USE_MAP
        vMapUv = boxTileUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = boxTileUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = boxTileUv;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv = boxTileUv;
      #endif
      `,
    );

    shader.fragmentShader =
      `uniform float uBoxWeatherStrength;\nuniform float uBoxWorldVar;\nvarying vec3 vBoxWeatherWorldPos;\nvarying float vBoxLocalY;\nvarying float vBoxTotalH;\nvarying float vBoxIsSide;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float wWaveA = sin(vBoxWeatherWorldPos.x * 0.31 + vBoxWeatherWorldPos.z * 0.27);
      float wWaveB = cos(vBoxWeatherWorldPos.y * 0.65 + vBoxWeatherWorldPos.x * 0.19 - vBoxWeatherWorldPos.z * 0.21);
      float wMicro = sin(vBoxWeatherWorldPos.x * 2.1 + vBoxWeatherWorldPos.z * 1.9) * cos(vBoxWeatherWorldPos.y * 1.7);
      float wPatch = 0.5 + 0.5 * (wWaveA * 0.52 + wWaveB * 0.34 + wMicro * 0.14);
      diffuseColor.rgb *= mix(1.0 - uBoxWorldVar, 1.0 + uBoxWorldVar * 0.45, wPatch);

      float splashFade = 1.0 - smoothstep(0.0, 0.95, vBoxLocalY);
      float plinthContact = 1.0 - smoothstep(0.0, 0.24, vBoxLocalY);
      float eaveFade = smoothstep(max(0.3, vBoxTotalH - 0.62), vBoxTotalH, vBoxLocalY);
      float sunBleach = smoothstep(0.35, 0.95, vBoxLocalY / vBoxTotalH) * 0.045;
      float grime = (splashFade * 0.58 + plinthContact * 0.26 + eaveFade * 0.34) * vBoxIsSide * uBoxWeatherStrength;
      vec3 dampEarthTint = vec3(0.85, 0.81, 0.76);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * dampEarthTint, clamp(splashFade * vBoxIsSide * uBoxWeatherStrength * 0.72, 0.0, 0.36));
      diffuseColor.rgb *= (1.0 - clamp(grime * (0.72 + 0.28 * wPatch), 0.0, 0.50) + sunBleach * (1.0 - eaveFade));
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float wRoughShift = 0.5 + 0.5 * sin(vBoxWeatherWorldPos.x * 0.47 - vBoxWeatherWorldPos.z * 0.39 + vBoxWeatherWorldPos.y * 0.51);
      roughnessFactor = clamp(roughnessFactor + (wRoughShift - 0.5) * 0.07, 0.35, 0.99);
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

/**
 * Adds lightweight macro world-space weathering & roughness modulation onto pre-baked world meshes
 * (roads, sidewalks, dirt roads, gable roofs) to break up repetitive tiling cleanly.
 */
export function applySurfaceWorldWeatheringShader(
  material: THREE.MeshStandardMaterial,
  opts: {
    cacheKey: string;
    patchContrast?: number;
    warmDustStrength?: number;
    roughnessJitter?: number;
  },
): THREE.MeshStandardMaterial {
  const contrast = opts.patchContrast ?? 0.09;
  const warmDust = opts.warmDustStrength ?? 0.08;
  const roughJitter = opts.roughnessJitter ?? 0.08;

  material.customProgramCacheKey = () => `${opts.cacheKey}-surf-v1`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSurfContrast = { value: contrast };
    shader.uniforms.uSurfWarmDust = { value: warmDust };
    shader.uniforms.uSurfRoughJitter = { value: roughJitter };

    shader.vertexShader =
      `varying vec3 vSurfWeatherPos;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      #ifdef USE_INSTANCING
        vSurfWeatherPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vSurfWeatherPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif
      `,
    );

    shader.fragmentShader =
      `uniform float uSurfContrast;\nuniform float uSurfWarmDust;\nuniform float uSurfRoughJitter;\nvarying vec3 vSurfWeatherPos;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float swA = sin(vSurfWeatherPos.x * 0.085 + vSurfWeatherPos.z * 0.071);
      float swB = cos(vSurfWeatherPos.x * 0.23 - vSurfWeatherPos.z * 0.19);
      float swC = sin(vSurfWeatherPos.x * 0.67 + vSurfWeatherPos.z * 0.59);
      float swPatch = 0.5 + 0.5 * (swA * 0.50 + swB * 0.34 + swC * 0.16);
      diffuseColor.rgb *= mix(1.0 - uSurfContrast, 1.0 + uSurfContrast * 0.72, swPatch);
      float dustZone = smoothstep(0.60, 0.96, 0.5 + 0.5 * sin(vSurfWeatherPos.x * 0.14 - vSurfWeatherPos.z * 0.11));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.02, 0.92), dustZone * uSurfWarmDust);
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float srPatch = 0.5 + 0.5 * cos(vSurfWeatherPos.x * 0.17 + vSurfWeatherPos.z * 0.15);
      roughnessFactor = clamp(roughnessFactor + (srPatch - 0.5) * uSurfRoughJitter, 0.38, 0.99);
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

export const sharedTerrainShaderUniforms = {
  uTriplanarWeight: { value: 1.0 },
};

export interface TerrainGroundTextures {
  grassMap: THREE.Texture;
  grassNormal: THREE.Texture;
  caneFloorMap: THREE.Texture;
  caneFloorNormal: THREE.Texture;
  dirtMap: THREE.Texture;
  dirtNormal: THREE.Texture;
}

/**
 * Adds crisp world-space triplanar granite strata on cliffs/slopes AND multi-scale anti-tiled
 * PBR biome detail (crisp grass blades, Canavial straw mulch + grass floor, and terra roxa dirt)
 * across open terrain so ground textures never appear blurry or stretched up close.
 */
export function applyTerrainTriplanarRockDetail(
  material: THREE.MeshStandardMaterial,
  rockMap: THREE.Texture,
  rockNormal: THREE.Texture,
  rockRoughness: THREE.Texture,
  groundTextures?: TerrainGroundTextures,
): THREE.MeshStandardMaterial {
  const hasGround = Boolean(groundTextures);
  material.customProgramCacheKey = () =>
    hasGround ? 'terrain-triplanar-biome-v5' : 'terrain-triplanar-rock-v3';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRockMap = { value: rockMap };
    shader.uniforms.uRockNormal = { value: rockNormal };
    shader.uniforms.uRockRoughness = { value: rockRoughness };
    shader.uniforms.uTriplanarWeight = sharedTerrainShaderUniforms.uTriplanarWeight;
    if (groundTextures) {
      shader.uniforms.uGrassMap = { value: groundTextures.grassMap };
      shader.uniforms.uGrassNormal = { value: groundTextures.grassNormal };
      shader.uniforms.uCaneFloorMap = { value: groundTextures.caneFloorMap };
      shader.uniforms.uCaneFloorNormal = { value: groundTextures.caneFloorNormal };
      shader.uniforms.uDirtMap = { value: groundTextures.dirtMap };
      shader.uniforms.uDirtNormal = { value: groundTextures.dirtNormal };
    }

    shader.vertexShader =
      `varying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNormal;\nvarying vec3 vTerrainVertexColor;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vec4 terrainWp = modelMatrix * vec4(transformed, 1.0);
      vTerrainWorldPos = terrainWp.xyz;
      vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      #ifdef USE_COLOR
        vTerrainVertexColor = color.rgb;
      #else
        vTerrainVertexColor = vec3(1.0);
      #endif
      `,
    );

    const extraUniforms = groundTextures
      ? `uniform sampler2D uGrassMap;\nuniform sampler2D uGrassNormal;\nuniform sampler2D uCaneFloorMap;\nuniform sampler2D uCaneFloorNormal;\nuniform sampler2D uDirtMap;\nuniform sampler2D uDirtNormal;\n`
      : '';
    shader.fragmentShader =
      `uniform sampler2D uRockMap;\nuniform sampler2D uRockNormal;\nuniform sampler2D uRockRoughness;\nuniform float uTriplanarWeight;\n${extraUniforms}varying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNormal;\nvarying vec3 vTerrainVertexColor;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec3 tWn = normalize(vTerrainWorldNormal);
      float steepMask = smoothstep(0.80, 0.46, tWn.y);
      float cliffZone = max(steepMask, smoothstep(56.0, 74.0, vTerrainWorldPos.y));

      // World-space multi-scale earth & grass variation across flat/rolling terrain
      float macroA = sin(vTerrainWorldPos.x * 0.031 + vTerrainWorldPos.z * 0.023);
      float macroB = cos(vTerrainWorldPos.x * 0.071 - vTerrainWorldPos.z * 0.063);
      float medPatch = sin(vTerrainWorldPos.x * 0.21 + macroA * 1.4) * cos(vTerrainWorldPos.z * 0.19 - macroB * 1.2);
      float earthMix = 0.5 + 0.5 * (macroA * 0.45 + macroB * 0.35 + medPatch * 0.20);
      float groundTone = mix(0.88, 1.09, earthMix);
      diffuseColor.rgb *= mix(groundTone, 1.0, cliffZone * 0.75);

      ${
        groundTextures
          ? `
      if (cliffZone < 0.98 && uTriplanarWeight > 0.05) {
        vec2 uvFine = vTerrainWorldPos.xz * 0.24;
        vec2 uvMacro = mat2(0.8, -0.6, 0.6, 0.8) * (vTerrainWorldPos.xz * 0.072) + vec2(0.37, 0.61);
        float blendT = 0.35 + 0.30 * macroA;

        // Classify terrain biome cleanly from vertex color ratios + Canavial domain
        float gDom = smoothstep(0.012, 0.062, vTerrainVertexColor.g - max(vTerrainVertexColor.r, vTerrainVertexColor.b));
        float rDom = smoothstep(0.024, 0.095, vTerrainVertexColor.r - vTerrainVertexColor.g);
        float warmth = smoothstep(0.008, 0.055, max(vTerrainVertexColor.r, vTerrainVertexColor.g) - vTerrainVertexColor.b);
        float inEastCanavial = smoothstep(460.0, 520.0, vTerrainWorldPos.x);
        // Dark Canavial plantation floor vs brighter Arena grass turf
        float isCaneFloor = inEastCanavial * gDom * (1.0 - smoothstep(0.11, 0.18, vTerrainVertexColor.g));

        vec3 grassSamp = mix(texture2D(uGrassMap, uvFine).rgb, texture2D(uGrassMap, uvMacro).rgb, blendT);
        vec3 caneSamp = mix(texture2D(uCaneFloorMap, uvFine * 1.15).rgb, texture2D(uCaneFloorMap, uvMacro * 1.10).rgb, blendT);
        vec3 dirtSamp = mix(texture2D(uDirtMap, uvFine * 0.92).rgb, texture2D(uDirtMap, uvMacro * 0.95).rgb, blendT);

        vec3 activeGrass = mix(grassSamp, caneSamp, isCaneFloor * 0.92);
        // Neutralized detail normalization so brightness matches scene daylight without darkening grass
        vec3 grassMod = clamp(activeGrass * 1.38, vec3(0.62), vec3(1.36));
        vec3 dirtMod = clamp(dirtSamp * 1.36, vec3(0.64), vec3(1.24));
        float dirtWeight = max(rDom, warmth * (1.0 - gDom));
        vec3 neutralMod = mix(vec3(0.95), dirtMod, dirtWeight);
        vec3 biomeMod = mix(neutralMod, grassMod, gDom);

        float biomeDetailWeight = (1.0 - cliffZone) * clamp(uTriplanarWeight * 1.15, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * biomeMod, biomeDetailWeight * 0.88);
      }
      `
          : ''
      }

      if (cliffZone > 0.01 && uTriplanarWeight > 0.05) {
        vec3 triBlend = pow(abs(tWn), vec3(4.0));
        triBlend /= max(triBlend.x + triBlend.y + triBlend.z, 0.0001);

        vec2 uvX = vTerrainWorldPos.zy * 0.026;
        vec2 uvY = vTerrainWorldPos.xz * 0.026;
        vec2 uvZ = vTerrainWorldPos.xy * 0.026;
        vec3 rockDetail =
          texture2D(uRockMap, uvX).rgb * triBlend.x +
          texture2D(uRockMap, uvY).rgb * triBlend.y +
          texture2D(uRockMap, uvZ).rgb * triBlend.z;

        float macroStreak = 0.78 + 0.24 * sin(vTerrainWorldPos.x * 0.07 + vTerrainWorldPos.y * 0.04)
          * (0.85 + 0.15 * cos(vTerrainWorldPos.z * 0.06));
        vec3 rockTint = diffuseColor.rgb * (0.54 + rockDetail * 0.78) * macroStreak;
        diffuseColor.rgb = mix(diffuseColor.rgb, rockTint, cliffZone * 0.82);
      } else if (cliffZone > 0.01) {
        float macroStreak = 0.76 + 0.22 * sin(vTerrainWorldPos.x * 0.07 + vTerrainWorldPos.y * 0.04);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82 * macroStreak, cliffZone * 0.65);
      }
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      vec3 tWnR = normalize(vTerrainWorldNormal);
      float rCliffMask = max(smoothstep(0.80, 0.46, tWnR.y), smoothstep(56.0, 74.0, vTerrainWorldPos.y));
      float groundMicroRough = 0.5 + 0.5 * sin(vTerrainWorldPos.x * 0.17 + vTerrainWorldPos.z * 0.14);
      roughnessFactor = clamp(roughnessFactor + (groundMicroRough - 0.5) * 0.06, 0.84, 0.99);
      if (rCliffMask > 0.01 && uTriplanarWeight > 0.05) {
        vec3 triBlendR = pow(abs(tWnR), vec3(4.0));
        triBlendR /= max(triBlendR.x + triBlendR.y + triBlendR.z, 0.0001);
        float rSample =
          texture2D(uRockRoughness, vTerrainWorldPos.zy * 0.026).g * triBlendR.x +
          texture2D(uRockRoughness, vTerrainWorldPos.xz * 0.026).g * triBlendR.y +
          texture2D(uRockRoughness, vTerrainWorldPos.xy * 0.026).g * triBlendR.z;
        roughnessFactor = mix(roughnessFactor, clamp(rSample * 0.96, 0.76, 0.97), rCliffMask * 0.85);
      }
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      vec3 tWnN = normalize(vTerrainWorldNormal);
      float nCliffMask = max(smoothstep(0.80, 0.46, tWnN.y), smoothstep(56.0, 74.0, vTerrainWorldPos.y));
      ${
        groundTextures
          ? `
      if (nCliffMask < 0.95 && uTriplanarWeight > 0.45) {
        vec2 nUv = vTerrainWorldPos.xz * 0.24;
        float ngDom = smoothstep(0.015, 0.065, vTerrainVertexColor.g - max(vTerrainVertexColor.r, vTerrainVertexColor.b));
        float nrDom = smoothstep(0.03, 0.11, vTerrainVertexColor.r - vTerrainVertexColor.g);
        float nCanavial = smoothstep(460.0, 520.0, vTerrainWorldPos.x) * ngDom * (1.0 - smoothstep(0.11, 0.18, vTerrainVertexColor.g));
        vec3 nGrass = texture2D(uGrassNormal, nUv).xyz * 2.0 - 1.0;
        vec3 nCane = texture2D(uCaneFloorNormal, nUv * 1.15).xyz * 2.0 - 1.0;
        vec3 nDirt = texture2D(uDirtNormal, nUv * 0.92).xyz * 2.0 - 1.0;
        vec3 nGround = mix(mix(nGrass, nDirt, nrDom), mix(nGrass, nCane, nCanavial * 0.9), ngDom);
        vec3 worldGroundPerturb = vec3(nGround.x, 0.0, nGround.y);
        vec3 viewGroundPerturb = normalize((viewMatrix * vec4(worldGroundPerturb, 0.0)).xyz + vec3(0.00001));
        float groundNormStr = (1.0 - nCliffMask) * 0.22 * clamp((uTriplanarWeight - 0.35) * 1.6, 0.0, 1.0);
        normal = normalize(normal + viewGroundPerturb * groundNormStr);
      }
      `
          : ''
      }
      if (nCliffMask > 0.01 && uTriplanarWeight > 0.75) {
        vec3 triBlendN = pow(abs(tWnN), vec3(4.0));
        triBlendN /= max(triBlendN.x + triBlendN.y + triBlendN.z, 0.0001);
        vec3 nX = texture2D(uRockNormal, vTerrainWorldPos.zy * 0.026).xyz * 2.0 - 1.0;
        vec3 nY = texture2D(uRockNormal, vTerrainWorldPos.xz * 0.026).xyz * 2.0 - 1.0;
        vec3 nZ = texture2D(uRockNormal, vTerrainWorldPos.xy * 0.026).xyz * 2.0 - 1.0;
        vec3 worldPerturb =
          vec3(0.0, nX.y, nX.x) * triBlendN.x +
          vec3(nY.x, 0.0, nY.y) * triBlendN.y +
          vec3(nZ.x, nZ.y, 0.0) * triBlendN.z;
        vec3 viewPerturb = normalize((viewMatrix * vec4(worldPerturb, 0.0)).xyz + vec3(0.00001));
        normal = normalize(normal + viewPerturb * (0.24 * nCliffMask));
      }
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

export interface SharedFoliageWindUniforms {
  uWindTime: { value: number };
  uWindDirXZ: { value: THREE.Vector2 };
  uWindStrength: { value: number };
  uWindDetail: { value: number };
}

/**
 * Global GPU wind uniform references updated once per frame in ThreeEngine from `evaluateWindFieldAt`.
 * Drives coherent breeze gusts across instanced trees, palms, Mata bushes/ferns, corn/horta, and flags
 * with zero per-frame matrix allocations.
 */
export const sharedFoliageWindUniforms: SharedFoliageWindUniforms = {
  uWindTime: { value: 0 },
  uWindDirXZ: { value: new THREE.Vector2(0, 1) },
  uWindStrength: { value: 1.0 },
  uWindDetail: { value: 1.0 },
};

export interface FoliageWindShaderOptions {
  /** Sway displacement in local space at full bend height (e.g. 0.18 for canopy, 0.14 for crop). */
  swayAmp: number;
  /** Flutter amplitude of individual leaves/tips along local normals/sides. */
  flutterAmp: number;
  /** Local Y pivot below which sway is zero (roots/base). */
  pivotY?: number;
  /** Inverse height scale (1 / maxHeight) converting local Y - pivotY to 0..1 bend factor. */
  invHeight?: number;
  /** Optional world-space gust wave spatial frequency. */
  gustFreq?: number;
  /** 'vertical' bends along Y height; 'banner' ripples horizontally from pole; 'radial' bends outward from petiole origin; 'pendant' hangs down from top pivotY. */
  mode?: 'vertical' | 'banner' | 'radial' | 'pendant';
  cacheKey: string;
}

/**
 * Injects wind-field-synchronized GPU vertex animation onto any MeshStandardMaterial
 * (supports both InstancedMesh and regular Mesh).
 */
export function applyFoliageWindShader<T extends THREE.MeshStandardMaterial>(
  material: T,
  opts: FoliageWindShaderOptions,
): T {
  const swayAmp = opts.swayAmp;
  const flutterAmp = opts.flutterAmp;
  const pivotY = opts.pivotY ?? 0.0;
  const invHeight = opts.invHeight ?? 1.0;
  const gustFreq = opts.gustFreq ?? 0.085;
  const mode = opts.mode ?? 'vertical';
  const isBanner = mode === 'banner';

  const swayExpr =
    mode === 'banner'
      ? `clamp((abs(transformed.x) + abs(transformed.z)) * ${invHeight.toFixed(4)}, 0.0, 1.0)`
      : mode === 'radial'
        ? `clamp(length(transformed.xz) * ${invHeight.toFixed(4)}, 0.0, 1.0)`
        : mode === 'pendant'
          ? `clamp(((${pivotY.toFixed(4)}) - transformed.y) * ${invHeight.toFixed(4)}, 0.0, 1.0)`
          : `clamp((transformed.y - (${pivotY.toFixed(4)})) * ${invHeight.toFixed(4)}, 0.0, 1.0)`;

  material.customProgramCacheKey = () => opts.cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = sharedFoliageWindUniforms.uWindTime;
    shader.uniforms.uWindDirXZ = sharedFoliageWindUniforms.uWindDirXZ;
    shader.uniforms.uWindStrength = sharedFoliageWindUniforms.uWindStrength;
    shader.uniforms.uWindDetail = sharedFoliageWindUniforms.uWindDetail;

    shader.vertexShader =
      `uniform float uWindTime;\nuniform vec2 uWindDirXZ;\nuniform float uWindStrength;\nuniform float uWindDetail;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      if (uWindStrength > 0.005) {
        #ifdef USE_INSTANCING
          vec3 wAnchor = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          vec3 wAnchor = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #endif
        float gustProj = dot(wAnchor.xz, uWindDirXZ);
        float phaseSeed = dot(wAnchor.xz, vec2(0.37, 0.53));
        float gustWave = sin(uWindTime * 1.45 - gustProj * ${gustFreq.toFixed(4)}) * 0.55
          + cos(uWindTime * 0.82 + phaseSeed * 0.41) * 0.45;
        float swayWeight = ${swayExpr};
        float bendCurve = swayWeight * (0.45 + 0.55 * swayWeight);
        float lean = (${swayAmp.toFixed(4)}) * uWindStrength * (0.38 + 0.62 * gustWave) * bendCurve;

        #ifdef USE_INSTANCING
          float col0Len = max(length(instanceMatrix[0].xyz), 0.001);
          float col2Len = max(length(instanceMatrix[2].xyz), 0.001);
          vec2 rawLocalWind = vec2(
            dot(uWindDirXZ, instanceMatrix[0].xz) / (col0Len * col0Len),
            dot(uWindDirXZ, instanceMatrix[2].xz) / (col2Len * col2Len)
          );
          float lwLen = length(rawLocalWind);
          vec2 localWind = lwLen > 0.0001 ? rawLocalWind / lwLen : uWindDirXZ;
        #else
          vec2 localWind = uWindDirXZ;
        #endif

        transformed.x += localWind.x * lean;
        transformed.z += localWind.y * lean;
        ${
          isBanner
            ? `transformed.y += sin(uWindTime * 6.5 + transformed.x * 5.2 + phaseSeed) * (${flutterAmp.toFixed(4)}) * uWindStrength * swayWeight;`
            : mode === 'pendant'
              ? `transformed.y += abs(lean) * 0.12 * swayWeight;`
              : `transformed.y -= abs(lean) * 0.14 * swayWeight;`
        }

        if (uWindDetail > 0.05) {
          float leafFlutter = sin(uWindTime * 4.4 + phaseSeed * 2.3 + transformed.x * 3.1 + transformed.z * 2.9)
            * (${flutterAmp.toFixed(4)}) * uWindStrength * uWindDetail * swayWeight;
          transformed.x += leafFlutter * 0.65;
          transformed.y += leafFlutter * 0.42;
          transformed.z -= leafFlutter * 0.55;
        }
      }
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

/**
 * Generates an outdoor Sky + Sun + Brazilian Hillside Earth Bounce PMREM environment texture
 * so windows, steel gates, water tanks, and bicycles reflect natural daylight rather than indoor studio boxes.
 */
export function createOutdoorEnvironmentTexture(
  renderer: THREE.WebGLRenderer,
  sunDirection: THREE.Vector3,
): THREE.Texture {
  const envScene = new THREE.Scene();
  const sunDir = sunDirection.clone().normalize();

  const skyEnvGeo = new THREE.SphereGeometry(50, 24, 16);
  const skyEnvMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDir },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 zenith = vec3(0.10, 0.31, 0.68);
        vec3 midSky = vec3(0.30, 0.54, 0.84);
        vec3 horizon = vec3(0.72, 0.83, 0.92);
        vec3 earth = vec3(0.28, 0.21, 0.16);
        vec3 greenery = vec3(0.16, 0.25, 0.13);

        vec3 col;
        if (d.y >= 0.0) {
          col = mix(horizon, midSky, smoothstep(0.0, 0.26, d.y));
          col = mix(col, zenith, smoothstep(0.22, 0.84, d.y));
          float cloudLobe = smoothstep(0.20, 0.76, sin(d.x * 5.2 + d.z * 3.8) * cos(d.z * 4.4 - d.y * 2.1));
          col = mix(col, vec3(0.92, 0.95, 0.98), cloudLobe * 0.30 * smoothstep(0.04, 0.35, d.y));
        } else {
          float gMix = smoothstep(0.0, -0.55, d.y);
          col = mix(horizon * 0.72, mix(greenery, earth, gMix), smoothstep(0.0, -0.18, d.y));
        }

        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.92, 0.78) * (pow(sunDot, 18.0) * 0.58 + pow(sunDot, 160.0) * 2.8);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
  });

  const dome = new THREE.Mesh(skyEnvGeo, skyEnvMat);
  envScene.add(dome);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const envRt = pmrem.fromScene(envScene, 0.02);

  skyEnvGeo.dispose();
  skyEnvMat.dispose();
  pmrem.dispose();

  return envRt.texture;
}

/**
 * Dedicated per-pixel PBR terrain shader for "MORROS E ESTRADA DE TERRA".
 * Paints the winding packed dirt road ("estrada de terra batida") directly onto the
 * terrain geometry in world space with:
 * - Organic FBM-warped irregular dirt-to-grass shoulders (no floating road strips, no F10 road objects!)
 * - Natural brown & beige compacted soil tones with subtle pebbles & earth variation
 * - Realistic dual tire tracks (slightly darker, smoother compacted ruts)
 * - Raised beige/sparse-grass center crown
 * - Slope-aware hillside grass & exposed earth transitions
 */
export function applyMorrosTerrainRoadShader(
  material: THREE.MeshStandardMaterial,
  textures: {
    grassMap: THREE.Texture;
    grassNormal: THREE.Texture;
    dirtMap: THREE.Texture;
    dirtNormal: THREE.Texture;
    rockMap: THREE.Texture;
    rockNormal: THREE.Texture;
  },
  branchStartZ: number,
  branchEndZ: number,
  northBranchStartZ = 48,
  northBranchEndZ = -720,
  coreEndSlope = 0.0,
): THREE.MeshStandardMaterial {
  material.customProgramCacheKey = () => 'morros-painted-dirt-road-v3';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGrassMap = { value: textures.grassMap };
    shader.uniforms.uGrassNormal = { value: textures.grassNormal };
    shader.uniforms.uDirtMap = { value: textures.dirtMap };
    shader.uniforms.uDirtNormal = { value: textures.dirtNormal };
    shader.uniforms.uRockMap = { value: textures.rockMap };
    shader.uniforms.uRockNormal = { value: textures.rockNormal };
    shader.uniforms.uBranchStartZ = { value: branchStartZ };
    shader.uniforms.uBranchEndZ = { value: branchEndZ };
    shader.uniforms.uNorthBranchStartZ = { value: northBranchStartZ };
    shader.uniforms.uNorthBranchEndZ = { value: northBranchEndZ };
    shader.uniforms.uCoreEndSlope = { value: coreEndSlope };
    shader.uniforms.uTriplanarWeight = sharedTerrainShaderUniforms.uTriplanarWeight;

    shader.vertexShader =
      `varying vec3 vMorrosWorldPos;\nvarying vec3 vMorrosWorldNormal;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vec4 mWp = modelMatrix * vec4(transformed, 1.0);
      vMorrosWorldPos = mWp.xyz;
      vMorrosWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      `,
    );

    const helpers = `
      uniform sampler2D uGrassMap;
      uniform sampler2D uGrassNormal;
      uniform sampler2D uDirtMap;
      uniform sampler2D uDirtNormal;
      uniform sampler2D uRockMap;
      uniform sampler2D uRockNormal;
      uniform float uBranchStartZ;
      uniform float uBranchEndZ;
      uniform float uNorthBranchStartZ;
      uniform float uNorthBranchEndZ;
      uniform float uCoreEndSlope;
      uniform float uTriplanarWeight;
      varying vec3 vMorrosWorldPos;
      varying vec3 vMorrosWorldNormal;

      float mRoadCenterZ(float x) {
        float coreX = min(x, 2780.0);
        float u = clamp((coreX - 1140.0) / (2780.0 - 1140.0), 0.0, 1.0);
        float macroCurve = sin(u * 3.14159265 * 2.15 - 0.35) * 62.0;
        float secondaryBend = cos(u * 3.14159265 * 4.1 + 0.8) * 26.0 * sin(u * 3.14159265 * 0.92 + 0.08);
        float gentleWiggle = sin(coreX * 0.011 + 1.2) * 11.0;
        float baseZ = 48.0 + macroCurve + secondaryBend + gentleWiggle;
        if (x <= 2780.0) return baseZ;
        float dx = x - 2780.0;
        float extT = clamp(dx / (4140.0 - 2780.0), 0.0, 1.0);
        float slopeDecay = exp(-extT * 3.8);
        float eastSweep = sin(extT * 3.14159265 * 2.0) * 68.0 + sin(dx * 0.0085) * 18.0 * smoothstep(0.0, 0.18, extT);
        return baseZ + uCoreEndSlope * dx * slopeDecay + eastSweep * smoothstep(0.0, 0.2, extT);
      }

      float mBranchCenterX(float z) {
        float span = max(1.0, uBranchEndZ - uBranchStartZ);
        float t = clamp((z - uBranchStartZ) / span, 0.0, 1.0);
        float bend = sin(t * 3.14159265 * 1.85) * 52.0 + sin(t * 3.14159265 * 3.4) * 15.0;
        float eastDrift = smoothstep(0.0, 1.0, t) * 92.0;
        return 1910.0 + bend + eastDrift;
      }

      float mNorthBranchCenterX(float z) {
        float span = max(1.0, uNorthBranchStartZ - uNorthBranchEndZ);
        float t = clamp((uNorthBranchStartZ - z) / span, 0.0, 1.0);
        float bend = sin(t * 3.14159265 * 1.65) * 64.0 - sin(t * 3.14159265 * 3.1) * 18.0;
        float westDrift = smoothstep(0.0, 1.0, t) * -140.0;
        return 2590.0 + bend + westDrift;
      }

      vec2 mHash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453123);
      }

      float mNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = dot(mHash2(i) - 0.5, f);
        float b = dot(mHash2(i + vec2(1.0, 0.0)) - 0.5, f - vec2(1.0, 0.0));
        float c = dot(mHash2(i + vec2(0.0, 1.0)) - 0.5, f - vec2(0.0, 1.0));
        float d = dot(mHash2(i + vec2(1.0, 1.0)) - 0.5, f - vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) + 0.5;
      }

      float mFbm(vec2 p) {
        float v = 0.0;
        v += 0.55 * mNoise(p);
        v += 0.30 * mNoise(p * 2.13 + vec2(17.1, 9.4));
        v += 0.15 * mNoise(p * 4.37 - vec2(5.3, 13.7));
        return v;
      }

      struct MorrosRoadEval {
        float roadMask;
        float shoulderMask;
        float tireRut;
        float centerCrown;
        float edgeWear;
      };

      MorrosRoadEval mEvalRoad(vec2 xz) {
        MorrosRoadEval res;
        float cx = clamp(xz.x, 1140.0, 4140.0);
        float rz = mRoadCenterZ(cx);
        float dzdx = (mRoadCenterZ(cx + 1.0) - mRoadCenterZ(cx - 1.0)) * 0.5;
        float mainDist = abs(xz.y - rz) / sqrt(1.0 + dzdx * dzdx);

        // Multi-scale irregular organic dirt-edge distortion
        float warpMacro = sin(xz.x * 0.19 + xz.y * 0.13) * 0.42 + cos(xz.x * 0.47 - xz.y * 0.39) * 0.28;
        float warpFine = (mFbm(xz * 0.42) - 0.5) * 1.45;
        float warpMicro = (mNoise(xz * 1.9) - 0.5) * 0.55;
        float edgeNoise = warpMacro * 0.72 + warpFine + warpMicro;

        float mainHW = 3.65 + edgeNoise * 0.72;
        float mainMask = 1.0 - smoothstep(mainHW - 0.65, mainHW + 0.85, mainDist);
        float mainShoulder = 1.0 - smoothstep(mainHW - 0.3, mainHW + 2.85, mainDist);
        float mainRut = mainMask * exp(-pow((mainDist - 0.96) / 0.34, 2.0));
        float mainCrown = mainMask * exp(-pow(mainDist / 0.72, 2.0));

        float branchMask = 0.0;
        float branchShoulder = 0.0;
        float branchRut = 0.0;
        float branchCrown = 0.0;
        if (xz.y >= uBranchStartZ - 3.5 && xz.y <= uBranchEndZ + 2.0) {
          float cz = clamp(xz.y, uBranchStartZ, uBranchEndZ);
          float rx = mBranchCenterX(cz);
          float dxdz = (mBranchCenterX(cz + 1.0) - mBranchCenterX(cz - 1.0)) * 0.5;
          float bDist = abs(xz.x - rx) / sqrt(1.0 + dxdz * dxdz);
          float bFade = smoothstep(uBranchEndZ, uBranchEndZ - 18.0, xz.y);
          float bHW = 2.75 + edgeNoise * 0.58;
          branchMask = (1.0 - smoothstep(bHW - 0.55, bHW + 0.72, bDist)) * bFade;
          branchShoulder = (1.0 - smoothstep(bHW - 0.2, bHW + 2.2, bDist)) * bFade;
          branchRut = branchMask * exp(-pow((bDist - 0.82) / 0.30, 2.0));
          branchCrown = branchMask * exp(-pow(bDist / 0.56, 2.0));
        }

        float northMask = 0.0;
        float northShoulder = 0.0;
        float northRut = 0.0;
        float northCrown = 0.0;
        if (xz.y <= uNorthBranchStartZ + 3.5 && xz.y >= uNorthBranchEndZ - 2.0) {
          float czN = clamp(xz.y, uNorthBranchEndZ, uNorthBranchStartZ);
          float rxN = mNorthBranchCenterX(czN);
          float dxdzN = (mNorthBranchCenterX(czN + 1.0) - mNorthBranchCenterX(czN - 1.0)) * 0.5;
          float nDist = abs(xz.x - rxN) / sqrt(1.0 + dxdzN * dxdzN);
          float nFade = smoothstep(uNorthBranchEndZ, uNorthBranchEndZ + 18.0, xz.y);
          float nHW = 2.65 + edgeNoise * 0.56;
          northMask = (1.0 - smoothstep(nHW - 0.55, nHW + 0.72, nDist)) * nFade;
          northShoulder = (1.0 - smoothstep(nHW - 0.2, nHW + 2.2, nDist)) * nFade;
          northRut = northMask * exp(-pow((nDist - 0.80) / 0.30, 2.0));
          northCrown = northMask * exp(-pow(nDist / 0.56, 2.0));
        }

        res.roadMask = clamp(max(mainMask, max(branchMask, northMask)), 0.0, 1.0);
        res.shoulderMask = clamp(max(mainShoulder, max(branchShoulder, northShoulder)), 0.0, 1.0);
        res.tireRut = clamp(max(mainRut, max(branchRut, northRut)), 0.0, 1.0);
        res.centerCrown = clamp(max(mainCrown, max(branchCrown, northCrown)), 0.0, 1.0);
        res.edgeWear = clamp(res.shoulderMask - res.roadMask * 0.85, 0.0, 1.0);
        return res;
      }
    `;

    shader.fragmentShader = helpers + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 mXZ = vMorrosWorldPos.xz;
      vec3 mWn = normalize(vMorrosWorldNormal);
      float mSlope = 1.0 - mWn.y;
      MorrosRoadEval mRoad = mEvalRoad(mXZ);

      // Domain-warped triple-scale sampling completely eliminates visible tile repetition across hillsides
      vec2 warpA = vec2(mFbm(mXZ * 0.045), mFbm(mXZ * 0.045 + vec2(17.3, 9.1))) - 0.5;
      vec2 uvG1 = (mXZ + warpA * 3.2) * 0.115;
      vec2 uvG2 = mat2(0.76, -0.65, 0.65, 0.76) * ((mXZ + warpA * 5.4) * 0.036) + vec2(0.31, 0.67);
      vec2 uvG3 = mat2(0.34, 0.94, -0.94, 0.34) * (mXZ * 0.011) + vec2(0.17, 0.43);
      vec3 grassTex = mix(
        mix(texture2D(uGrassMap, uvG1).rgb, texture2D(uGrassMap, uvG2).rgb, 0.46),
        texture2D(uGrassMap, uvG3).rgb,
        0.28
      );

      vec2 uvD1 = (mXZ + warpA * 1.4) * 0.21;
      vec2 uvD2 = mat2(0.82, 0.57, -0.57, 0.82) * (mXZ * 0.068) + vec2(0.49, 0.23);
      vec3 dirtTex = mix(texture2D(uDirtMap, uvD1).rgb, texture2D(uDirtMap, uvD2).rgb, 0.45);
      float dirtLuma = dot(dirtTex, vec3(0.299, 0.587, 0.114));

      // Natural Brazilian countryside palette matching reference Images 2 & 3 (linear RGB):
      // Rich deep olive-moss green -> warm mid pasture green -> sunlit olive-ochre dry grass
      float macroGrass = mFbm(mXZ * 0.012 + warpA * 0.45);
      float medGrass = mFbm(mXZ * 0.038 + vec2(8.3, 3.1) + warpA * 0.85);
      float finePatch = mFbm(mXZ * 0.115 + vec2(21.4, -5.7));
      float microGrain = mNoise(mXZ * 0.48);

      vec3 deepOlive   = vec3(0.038, 0.082, 0.016);  // lush shaded hollows & valley grass
      vec3 midOlive    = vec3(0.072, 0.126, 0.025);  // warm natural rural pasture green
      vec3 warmOlive   = vec3(0.132, 0.156, 0.036);  // sunlit gentle hillside highlights
      vec3 dryStraw    = vec3(0.172, 0.158, 0.064);  // soft golden-olive transition border (degradê)

      // Smooth organic degradê between deep moss green, mid olive, and sunlit warm dry patches
      vec3 grassBase = mix(deepOlive, midOlive, smoothstep(0.18, 0.72, macroGrass));
      float warmPatch = smoothstep(0.44, 0.86, medGrass * 0.75 + finePatch * 0.25);
      grassBase = mix(grassBase, warmOlive, warmPatch * 0.72);
      // Slight elevation warmth on rounded crests & deeper green in low sheltered hollows
      float crestLight = smoothstep(10.0, 42.0, vMorrosWorldPos.y);
      grassBase = mix(grassBase, mix(warmOlive, dryStraw, 0.32), crestLight * smoothstep(0.32, 0.82, macroGrass) * 0.35);
      grassBase = mix(grassBase, deepOlive * 0.86, (1.0 - crestLight) * smoothstep(0.58, 0.90, finePatch) * 0.30);
      // Soft organic grain modulation (low contrast so hills never look speckled/tiled)
      float gMod = clamp(mix(0.86, 1.16, dot(grassTex, vec3(0.299, 0.587, 0.114)) * 1.45), 0.78, 1.24);
      grassBase *= gMod * (0.94 + 0.12 * microGrain);

      // Feathered hillside earth degradê ("manchas de terra" smoothly fading into olive/straw grass like Image 2 & 3!)
      float patchNoise = mFbm(mXZ * 0.026 + vec2(-11.2, 6.4) + warpA * 1.35);
      float patchDetail = mFbm(mXZ * 0.095 + vec2(4.7, -14.8));
      // Combine gentle steeper-slope exposure with organic patchy earth on rolling hillsides
      float slopeSoilRaw = smoothstep(0.085, 0.28, mSlope + (patchNoise - 0.5) * 0.16);
      float hillsideSpot = smoothstep(0.59, 0.83, patchNoise * 0.7 + patchDetail * 0.3) * smoothstep(0.015, 0.11, mSlope);
      float soilFactor = clamp(max(slopeSoilRaw * 0.92, hillsideSpot * 0.72), 0.0, 1.0);
      // Keep valley floor right near spawn lush green & prevent bare soil on flat clearings
      float flatProtect = smoothstep(0.02, 0.09, mSlope);
      soilFactor *= flatProtect;

      // Multi-stage degradê: grass -> dryStraw transition rim -> warm dusty taupe-brown earth -> damp earth core
      vec3 edgeRim = mix(dryStraw, vec3(0.188, 0.152, 0.092), 0.42);
      vec3 taupeEarth = vec3(0.185, 0.140, 0.098);   // natural warm brown-grey hillside dirt (Image 2)
      vec3 dampEarth = vec3(0.122, 0.088, 0.058);    // richer earthy pockets inside bare patches
      vec3 rockDetail = texture2D(uRockMap, (mXZ + warpA * 2.5) * 0.055).rgb;
      float rockLuma = dot(rockDetail, vec3(0.299, 0.587, 0.114));

      float rimBlend = smoothstep(0.06, 0.42, soilFactor);
      float earthBlend = smoothstep(0.30, 0.76, soilFactor);
      float coreBlend = smoothstep(0.68, 0.98, soilFactor);

      vec3 soilCol = mix(taupeEarth, dampEarth, smoothstep(0.34, 0.78, patchDetail) * 0.58 + coreBlend * 0.25);
      soilCol *= clamp(mix(0.76, 1.24, dirtLuma * 0.65 + rockLuma * 0.65), 0.72, 1.26);

      vec3 terrainCol = mix(grassBase, edgeRim * clamp(gMod, 0.85, 1.15), rimBlend * 0.72);
      terrainCol = mix(terrainCol, soilCol, earthBlend * 0.88);

      // Realistic packed Brazilian dirt road ("estrada de terra batida") smoothly feathered into olive grass
      float dirtVar = mFbm(mXZ * 0.14 + warpA * 0.4);
      float microGrit = mNoise(mXZ * 2.4);
      vec3 brownEarth = vec3(0.210, 0.132, 0.072);
      vec3 beigeDust = vec3(0.335, 0.238, 0.145);
      vec3 rutCompacted = vec3(0.128, 0.078, 0.042);

      vec3 roadCol = mix(brownEarth, beigeDust, smoothstep(0.28, 0.76, dirtVar) * 0.62);
      roadCol *= clamp(dirtTex * 1.55, vec3(0.68), vec3(1.32));
      roadCol = mix(roadCol, roadCol * 1.14, smoothstep(0.74, 0.92, microGrit) * 0.24);
      float crownTuft = smoothstep(0.58, 0.85, mFbm(mXZ * 0.52 + vec2(3.7, 9.1))) * mRoad.centerCrown;
      roadCol = mix(roadCol, beigeDust * 0.96, mRoad.centerCrown * 0.22);
      roadCol = mix(roadCol, midOlive * 1.05, crownTuft * 0.46);
      float rutBreak = 0.72 + 0.28 * mNoise(mXZ * 0.62);
      roadCol = mix(roadCol, rutCompacted, mRoad.tireRut * 0.52 * rutBreak);

      // Smooth feathered road shoulder (soil -> dry straw olive -> grass degradê)
      vec3 shoulderCol = mix(edgeRim, taupeEarth * clamp(dirtTex * 1.38, vec3(0.76), vec3(1.22)), 0.56);
      terrainCol = mix(terrainCol, shoulderCol, mRoad.edgeWear * 0.82);
      terrainCol = mix(terrainCol, roadCol, mRoad.roadMask);

      diffuseColor.rgb = terrainCol;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      MorrosRoadEval mRoadR = mEvalRoad(vMorrosWorldPos.xz);
      float baseRough = 0.94 + (mNoise(vMorrosWorldPos.xz * 0.35) - 0.5) * 0.05;
      float rutRough = mix(baseRough, 0.80, mRoadR.tireRut * 0.75);
      roughnessFactor = clamp(mix(baseRough, rutRough, mRoadR.roadMask), 0.76, 0.99);
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
      #include <normal_fragment_maps>
      if (uTriplanarWeight > 0.35) {
        MorrosRoadEval mRoadN = mEvalRoad(vMorrosWorldPos.xz);
        vec2 nUvG = vMorrosWorldPos.xz * 0.18;
        vec2 nUvD = vMorrosWorldPos.xz * 0.26;
        vec3 nGrass = texture2D(uGrassNormal, nUvG).xyz * 2.0 - 1.0;
        vec3 nDirt = texture2D(uDirtNormal, nUvD).xyz * 2.0 - 1.0;
        vec3 nMix = mix(nGrass, nDirt, max(mRoadN.roadMask, mRoadN.edgeWear * 0.55));
        float str = mix(0.22, 0.38, mRoadN.roadMask) * clamp((uTriplanarWeight - 0.25) * 1.4, 0.0, 1.0);
        vec3 wp = vec3(nMix.x, 0.0, nMix.y);
        vec3 vp = normalize((viewMatrix * vec4(wp, 0.0)).xyz + vec3(0.00001));
        normal = normalize(normal + vp * str);
      }
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

export type DirtRoadPaletteVariant = 'bairro_livre' | 'pipao_rabioludo' | 'festival';

export interface DirtRoadPalette {
  /** Base natural brown earth (linear RGB) */
  brownEarth: readonly [number, number, number];
  /** Lighter worn sandy/dusty top coat (linear RGB, kept well below whitish blow-out) */
  beigeDust: readonly [number, number, number];
  /** Darker compacted tire rut color (linear RGB) */
  rutCompacted: readonly [number, number, number];
  /** Sparse grass tufts along the road centerline crown (linear RGB) */
  oliveTuft: readonly [number, number, number];
  /** Soft border transition rim fading into map terrain (linear RGB) */
  edgeRim: readonly [number, number, number];
  /** Overall brightness multiplier for the dirt texture luminance modulation */
  texBoost: number;
  /** Shoulder fade blend factor */
  shoulderBlend: number;
}

/**
 * Per-map linear-RGB dirt road palettes matched to each biome while keeping the exact
 * Morros-style geometry, dual tire ruts, crown tufts, and FBM irregular alpha edges.
 * Morros ('morros_estrada') uses its own approved shader (applyMorrosTerrainRoadShader) untouched.
 */
export const DIRT_ROAD_PALETTES: Record<DirtRoadPaletteVariant, DirtRoadPalette> = {
  // Bairro + Favela: natural warm brown & muted beige earth matching neighborhood yards & worn hillside
  bairro_livre: {
    brownEarth: [0.118, 0.072, 0.036],
    beigeDust: [0.192, 0.130, 0.072],
    rutCompacted: [0.068, 0.041, 0.020],
    oliveTuft: [0.060, 0.104, 0.022],
    edgeRim: [0.108, 0.094, 0.044],
    texBoost: 1.12,
    shoulderBlend: 0.62,
  },
  // Canavial de Canas: rich reddish-brown / terra roxa natural soil matching sugarcane fields
  pipao_rabioludo: {
    brownEarth: [0.128, 0.052, 0.024],
    beigeDust: [0.196, 0.090, 0.042],
    rutCompacted: [0.066, 0.025, 0.011],
    oliveTuft: [0.056, 0.096, 0.020],
    edgeRim: [0.106, 0.068, 0.030],
    texBoost: 1.10,
    shoulderBlend: 0.62,
  },
  // Festival: warm natural beige & brown earth matching festival terrain
  festival: {
    brownEarth: [0.156, 0.098, 0.048],
    beigeDust: [0.228, 0.156, 0.084],
    rutCompacted: [0.092, 0.056, 0.026],
    oliveTuft: [0.072, 0.106, 0.028],
    edgeRim: [0.146, 0.110, 0.056],
    texBoost: 1.14,
    shoulderBlend: 0.60,
  },
};

export function resolveDirtRoadPaletteVariant(mapId?: string): DirtRoadPaletteVariant {
  if (mapId === 'pipao_rabioludo') return 'pipao_rabioludo';
  if (mapId === 'festival') return 'festival';
  return 'bairro_livre';
}

function favelaSmoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure deterministic RGB sampler (sRGB 0..1) for the worn Brazilian favela hillside ground
 * (replacing the old flat dark grey concrete base). Blends worn olive-green grass,
 * dry sun-baked turf, exposed warm brown earth, and small bare packed-soil patches
 * with natural multi-scale irregularity.
 */
export function computeFavelaGroundRgb(
  x: number,
  z: number,
  normalY: number,
  out: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  // Multi-scale deterministic world-space noise (zero allocations, zero tile seams)
  const macro =
    0.5 +
    0.28 * Math.sin(x * 0.052 + z * 0.041 + 0.6) +
    0.22 * Math.cos(x * 0.037 - z * 0.063 - 1.1);
  const mid =
    0.5 +
    0.30 * Math.sin(x * 0.165 - z * 0.132 + macro * 2.1) +
    0.20 * Math.cos(x * 0.128 + z * 0.194 - 0.8);
  const fine =
    0.5 +
    0.32 * Math.sin(x * 0.43 + z * 0.31 + mid * 1.6) +
    0.18 * Math.cos(x * 0.37 - z * 0.51 + 1.4);

  // Subtle slope influence: steeper spots expose more brown earth; flatter spots hold worn grass
  const steepBias = Math.max(0, Math.min(1, (0.94 - normalY) * 2.4));

  // Combine into irregular earth vs grass patches (never uniform green, never dark grey)
  const earthSignal = Math.max(0, Math.min(1, macro * 0.46 + mid * 0.38 + fine * 0.16 + steepBias * 0.28));
  const barePatchMask = favelaSmoothstep(0.62, 0.84, mid * 0.58 + fine * 0.42 + steepBias * 0.18);
  const grassWornMix = favelaSmoothstep(0.28, 0.78, earthSignal);
  const dryGrassMask = favelaSmoothstep(0.45, 0.82, 0.5 + 0.5 * Math.sin(x * 0.088 + z * 0.112 + fine * 1.3));
  const microShade = 0.90 + 0.20 * fine;

  // sRGB palette: worn olive grass, dry sunlit grass, warm brown earth, darker bare earth
  const grR = 0.275, grG = 0.372, grB = 0.155; // #465f27 worn olive grass
  const drR = 0.405, drG = 0.408, drB = 0.196; // #676832 dry grassy tuft
  const eaR = 0.445, eaG = 0.325, eaB = 0.208; // #715335 exposed brown earth
  const baR = 0.345, baG = 0.238, baB = 0.148; // #583d26 bare compacted soil patch

  let r = grR + (drR - grR) * dryGrassMask * 0.58;
  let g = grG + (drG - grG) * dryGrassMask * 0.58;
  let b = grB + (drB - grB) * dryGrassMask * 0.58;

  // Irregular exposed earth zones
  r = r + (eaR - r) * grassWornMix * 0.76;
  g = g + (eaG - g) * grassWornMix * 0.76;
  b = b + (eaB - b) * grassWornMix * 0.76;

  // Small darker bare dirt patches for organic Brazilian favela hillside look
  r = r + (baR - r) * barePatchMask * 0.62;
  g = g + (baG - g) * barePatchMask * 0.62;
  b = b + (baB - b) * barePatchMask * 0.62;

  out[0] = Math.max(0, Math.min(1, r * microShade));
  out[1] = Math.max(0, Math.min(1, g * microShade));
  out[2] = Math.max(0, Math.min(1, b * microShade));
  return out;
}

/**
 * Standardizes dirt road segments on Bairro + Favela, Canavial de Canas, and Festival
 * to match the exact visual language of the Morros dirt road (without touching Morros or asphalt):
 * - Per-map natural earth palette (brown/beige for Bairro+Favela, reddish-brown for Canavial, warm beige/brown for Festival)
 * - Dual darker, smoother compacted tire ruts
 * - Subtle center crown with sparse olive tufts
 * - Multi-scale FBM-warped irregular borders fading smoothly into terrain via alpha degradê
 */
export function applyMorrosStyleDirtRoadShader(
  material: THREE.MeshStandardMaterial,
  mapId?: string,
): THREE.MeshStandardMaterial {
  const variant = resolveDirtRoadPaletteVariant(mapId);
  const pal = DIRT_ROAD_PALETTES[variant];
  const vec3 = (rgb: readonly [number, number, number]) =>
    `vec3(${rgb[0].toFixed(3)}, ${rgb[1].toFixed(3)}, ${rgb[2].toFixed(3)})`;

  material.transparent = true;
  material.depthWrite = false;
  material.customProgramCacheKey = () => `morros-style-dirt-road-v2-${variant}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `varying vec3 vDrWorldPos;\nvarying vec2 vDrUv;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vDrWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vDrUv = uv;
      `,
    );

    const helpers = `
      varying vec3 vDrWorldPos;
      varying vec2 vDrUv;

      vec2 drHash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453123);
      }
      float drNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = dot(drHash2(i) - 0.5, f);
        float b = dot(drHash2(i + vec2(1.0, 0.0)) - 0.5, f - vec2(1.0, 0.0));
        float c = dot(drHash2(i + vec2(0.0, 1.0)) - 0.5, f - vec2(0.0, 1.0));
        float d = dot(drHash2(i + vec2(1.0, 1.0)) - 0.5, f - vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) + 0.5;
      }
      float drFbm(vec2 p) {
        float v = 0.0;
        v += 0.55 * drNoise(p);
        v += 0.30 * drNoise(p * 2.13 + vec2(17.1, 9.4));
        v += 0.15 * drNoise(p * 4.37 - vec2(5.3, 13.7));
        return v;
      }
    `;
    shader.fragmentShader = helpers + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 drXZ = vDrWorldPos.xz;
      vec2 drWarp = vec2(drFbm(drXZ * 0.045), drFbm(drXZ * 0.045 + vec2(17.3, 9.1))) - 0.5;
      float drEdgeNoise =
        sin(drXZ.x * 0.19 + drXZ.y * 0.13) * 0.08 +
        (drFbm(drXZ * 0.42) - 0.5) * 0.22 +
        (drNoise(drXZ * 1.9) - 0.5) * 0.09;

      // Cross-road coordinate: 0 = centerline, 1 = outer edge (works for both followTerrain and flat box segments)
      float drCross = abs(fract(vDrUv.x) - 0.5) * 2.0;
      float drDist = drCross + drEdgeNoise;
      float drCoreMask = 1.0 - smoothstep(0.60, 0.90, drDist);
      float drAlpha = 1.0 - smoothstep(0.66, 0.99, drDist);
      float drTireRut = exp(-pow((drCross - 0.36) / 0.14, 2.0)) * drCoreMask;
      float drCrown = exp(-pow(drCross / 0.22, 2.0)) * drCoreMask;

      vec3 drBrownEarth = ${vec3(pal.brownEarth)};
      vec3 drBeigeDust = ${vec3(pal.beigeDust)};
      vec3 drRutCompacted = ${vec3(pal.rutCompacted)};
      vec3 drMidOlive = ${vec3(pal.oliveTuft)};
      vec3 drEdgeRim = ${vec3(pal.edgeRim)};

      float drVar = drFbm(drXZ * 0.14 + drWarp * 0.4);
      float drGrit = drNoise(drXZ * 2.4);
      float drTexLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      vec3 drCol = mix(drBrownEarth, drBeigeDust, smoothstep(0.28, 0.78, drVar) * 0.56);
      drCol *= clamp(mix(vec3(0.76), vec3(${pal.texBoost.toFixed(2)}), vec3(drTexLuma * 1.25)), vec3(0.68), vec3(1.14));
      drCol = mix(drCol, drCol * 1.08, smoothstep(0.74, 0.92, drGrit) * 0.22);
      float drCrownTuft = smoothstep(0.58, 0.85, drFbm(drXZ * 0.52 + vec2(3.7, 9.1))) * drCrown;
      drCol = mix(drCol, drBeigeDust * 0.94, drCrown * 0.16);
      drCol = mix(drCol, drMidOlive * 1.02, drCrownTuft * 0.44);
      float drRutBreak = 0.72 + 0.28 * drNoise(drXZ * 0.62);
      drCol = mix(drCol, drRutCompacted, drTireRut * 0.56 * drRutBreak);

      float drShoulder = smoothstep(0.58, 0.94, drDist);
      diffuseColor.rgb = mix(drCol, drEdgeRim, drShoulder * ${pal.shoulderBlend.toFixed(2)});
      diffuseColor.a *= drAlpha;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      float drCrossR = abs(fract(vDrUv.x) - 0.5) * 2.0;
      float drRutR = exp(-pow((drCrossR - 0.36) / 0.14, 2.0));
      float drBaseR = 0.94 + (drNoise(vDrWorldPos.xz * 0.35) - 0.5) * 0.05;
      roughnessFactor = clamp(mix(drBaseR, 0.80, drRutR * 0.75), 0.76, 0.99);
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

