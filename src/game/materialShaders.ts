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

  // Pull down excessive saturation (especially neon blues/pinks/oranges/greens)
  const maxSat = 0.44;
  const nextS = Math.min(maxSat, _tmpHsl.s * saturationScale);

  // Keep highlights off clipped pure white & shadows off dead black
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
 * plus realistic vertical ground-splash darkening, top eave AO, and subtle mineral patch variation.
 */
export function applyBoxWorldUvAndWeathering(
  material: THREE.MeshStandardMaterial,
  opts: BoxWorldUvOptions,
): THREE.MeshStandardMaterial {
  const tileInv = 1.0 / Math.max(0.25, opts.metersPerTile);
  const weatherStr = opts.weatheringStrength ?? 0.24;
  const worldVar = opts.worldVariation ?? 0.08;

  material.customProgramCacheKey = () => `${opts.cacheKey}-v2`;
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
      // Multi-scale mineral plaster & sun-bleached wall variation
      float wWaveA = sin(vBoxWeatherWorldPos.x * 0.31 + vBoxWeatherWorldPos.z * 0.27);
      float wWaveB = cos(vBoxWeatherWorldPos.y * 0.65 + vBoxWeatherWorldPos.x * 0.19 - vBoxWeatherWorldPos.z * 0.21);
      float wMicro = sin(vBoxWeatherWorldPos.x * 2.1 + vBoxWeatherWorldPos.z * 1.9) * cos(vBoxWeatherWorldPos.y * 1.7);
      float wPatch = 0.5 + 0.5 * (wWaveA * 0.52 + wWaveB * 0.34 + wMicro * 0.14);
      diffuseColor.rgb *= mix(1.0 - uBoxWorldVar, 1.0 + uBoxWorldVar * 0.45, wPatch);

      // Ground splash / moisture plinth darkening + under-eave AO for crisp grounding
      float splashFade = 1.0 - smoothstep(0.0, 0.92, vBoxLocalY);
      float plinthContact = 1.0 - smoothstep(0.0, 0.22, vBoxLocalY);
      float eaveFade = smoothstep(max(0.3, vBoxTotalH - 0.60), vBoxTotalH, vBoxLocalY);
      float grime = (splashFade * 0.58 + plinthContact * 0.24 + eaveFade * 0.32) * vBoxIsSide * uBoxWeatherStrength;
      vec3 dampEarthTint = vec3(0.86, 0.82, 0.78);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * dampEarthTint, clamp(splashFade * vBoxIsSide * uBoxWeatherStrength * 0.7, 0.0, 0.35));
      diffuseColor.rgb *= (1.0 - clamp(grime * (0.72 + 0.28 * wPatch), 0.0, 0.48));
      `,
    );
  };
  material.needsUpdate = true;
  return material;
}

export const sharedTerrainShaderUniforms = {
  uTriplanarWeight: { value: 1.0 },
};

/**
 * Adds crisp world-space triplanar granite strata on cliffs/slopes AND multi-scale organic
 * soil/grass variation across open ground so terrain never looks flat or tiled.
 */
export function applyTerrainTriplanarRockDetail(
  material: THREE.MeshStandardMaterial,
  rockMap: THREE.Texture,
  rockNormal: THREE.Texture,
  rockRoughness: THREE.Texture,
): THREE.MeshStandardMaterial {
  material.customProgramCacheKey = () => 'terrain-triplanar-rock-v3';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRockMap = { value: rockMap };
    shader.uniforms.uRockNormal = { value: rockNormal };
    shader.uniforms.uRockRoughness = { value: rockRoughness };
    shader.uniforms.uTriplanarWeight = sharedTerrainShaderUniforms.uTriplanarWeight;

    shader.vertexShader =
      `varying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNormal;\n` +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `
      #include <worldpos_vertex>
      vec4 terrainWp = modelMatrix * vec4(transformed, 1.0);
      vTerrainWorldPos = terrainWp.xyz;
      vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      `,
    );

    shader.fragmentShader =
      `uniform sampler2D uRockMap;\nuniform sampler2D uRockNormal;\nuniform sampler2D uRockRoughness;\nuniform float uTriplanarWeight;\nvarying vec3 vTerrainWorldPos;\nvarying vec3 vTerrainWorldNormal;\n` +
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
        vec3 zenith = vec3(0.11, 0.33, 0.70);
        vec3 horizon = vec3(0.68, 0.80, 0.90);
        vec3 earth = vec3(0.26, 0.21, 0.16);
        vec3 greenery = vec3(0.15, 0.24, 0.13);

        vec3 col;
        if (d.y >= 0.0) {
          col = mix(horizon, zenith, smoothstep(0.0, 0.62, d.y));
          // Soft daylight cloud lobes in PMREM reflections
          float cloudLobe = smoothstep(0.25, 0.78, sin(d.x * 5.2 + d.z * 3.8) * cos(d.z * 4.4 - d.y * 2.1));
          col = mix(col, vec3(0.86, 0.90, 0.94), cloudLobe * 0.26 * smoothstep(0.05, 0.35, d.y));
        } else {
          float gMix = smoothstep(0.0, -0.55, d.y);
          col = mix(horizon * 0.70, mix(greenery, earth, gMix), smoothstep(0.0, -0.18, d.y));
        }

        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.92, 0.78) * (pow(sunDot, 20.0) * 0.62 + pow(sunDot, 160.0) * 2.6);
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
