import * as THREE from 'three';

export const SUN_SKY_CONSTANTS = {
  horizonHex: 0xc9e1f2,
  midHex: 0x4b8ad4,
  zenithHex: 0x174ca4,
  fogDensity: 0.00035,
};

export const NIGHT_SKY_CONSTANTS = {
  horizonHex: 0x0b152a,
  midHex: 0x050b1b,
  zenithHex: 0x02050f,
  fogDensity: 0.00042,
};

/**
 * Procedural sunlit afternoon Brazilian sky dome with Rayleigh horizon scattering,
 * Mie solar aureole, high wispy cirrus + volumetric-lit multi-octave cumulus clouds,
 * and starry night mode via `uNightMix`.
 * When `applyInlineOutput` is false (EffectComposer + OutputPass handles ACESFilmic & sRGB),
 * the sky outputs linear HDR color so tone-mapping and gamma are never applied twice.
 */
export function createSunnyBlueSkyDome(
  sunDirection: THREE.Vector3,
  applyInlineOutput = true,
): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  dispose: () => void;
} {
  const geo = new THREE.SphereGeometry(2800, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uZenithColor: { value: new THREE.Color(SUN_SKY_CONSTANTS.zenithHex) },
      uMidColor: { value: new THREE.Color(SUN_SKY_CONSTANTS.midHex) },
      uHorizonColor: { value: new THREE.Color(SUN_SKY_CONSTANTS.horizonHex) },
      uTime: { value: 0 },
      uNightMix: { value: 0 },
      uCloudDetail: { value: 1.0 },
      uInlineOutput: { value: applyInlineOutput ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uTime;
      uniform float uNightMix;
      uniform float uCloudDetail;
      uniform float uInlineOutput;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm2(vec2 p) {
        float v = 0.5 * noise2D(p);
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        p = rot * p * 2.04 + vec2(13.7, 9.2);
        v += 0.25 * noise2D(p);
        return v * 1.333333;
      }

      float fbm4(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.04 + vec2(13.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunD = normalize(uSunDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float night = clamp(uNightMix, 0.0, 1.0);

        // Rayleigh zenith-to-horizon scattering with clean tropical horizon clarity
        float midMix = smoothstep(0.0, 0.25, h);
        float zenMix = smoothstep(0.16, 0.84, h);
        vec3 skyCol = mix(uHorizonColor, uMidColor, midMix);
        skyCol = mix(skyCol, uZenithColor, zenMix);

        // Warm Mie atmospheric scattering towards sun azimuth near horizon
        float sunCos = max(dot(dir, sunD), 0.0);
        float horizonBand = 1.0 - smoothstep(0.0, 0.42, h);
        vec3 warmHorizonCol = mix(vec3(1.0, 0.91, 0.78), vec3(0.10, 0.16, 0.28), night);
        skyCol = mix(skyCol, warmHorizonCol, pow(sunCos, 3.2) * horizonBand * mix(0.25, 0.06, night));

        // Sun aureole + crisp solar disc (day) or moon disc + halo (night)
        float scatter = pow(sunCos, 4.5) * horizonBand * 0.14;
        float halo = pow(sunCos, 16.0) * 0.15 + pow(sunCos, 140.0) * 0.42;
        float disc = smoothstep(0.99935, 0.99976, sunCos) * 1.28;
        vec3 dayGlow = vec3(1.0, 0.93, 0.82) * (halo + scatter) + vec3(1.0, 0.98, 0.92) * disc;
        vec3 nightGlow = vec3(0.45, 0.62, 0.95) * (pow(sunCos, 24.0) * 0.15)
          + vec3(0.86, 0.92, 1.0) * (smoothstep(0.9992, 0.99965, sunCos) * 0.95);
        skyCol += mix(dayGlow, nightGlow, night);

        // Volumetric-lit dual-layer clouds scaled by uCloudDetail (0 = ultra-fast, 0.5 = mid, 1.0 = full)
        float totalCloud = 0.0;
        if (dir.y > 0.015) {
          float horizonFade = smoothstep(0.015, 0.19, dir.y);
          // Slight perspective dome curvature so clouds recede naturally at the horizon
          float projScale = 1.0 / (dir.y + 0.15);
          vec2 uv = dir.xz * projScale;
          vec2 drift = vec2(uTime * 0.0028, uTime * 0.0014);

          vec3 dayCloudShadow = vec3(0.62, 0.72, 0.85);
          vec3 dayCloudMid = vec3(0.88, 0.92, 0.96);
          vec3 dayCloudBright = vec3(1.03, 1.00, 0.95);
          vec3 nightCloudShadow = vec3(0.04, 0.07, 0.14);
          vec3 nightCloudBright = vec3(0.14, 0.20, 0.32);

          vec3 cloudShadow = mix(dayCloudShadow, nightCloudShadow, night);
          vec3 cloudBright = mix(dayCloudBright, nightCloudBright, night);

          if (uCloudDetail < 0.25) {
            float raw = fbm2(uv * 1.04 + drift);
            float cloudMask = smoothstep(0.56, 0.78, raw) * horizonFade;
            float wispEdge = smoothstep(0.49, 0.64, raw) * 0.22 * horizonFade;
            float cumulusCover = clamp(cloudMask + wispEdge * (1.0 - cloudMask), 0.0, 0.88);
            float forwardScatter = pow(sunCos, 6.0) * (1.0 - cloudMask * 0.55) * 0.28;
            float shade = clamp(0.55 + raw * 0.30 + forwardScatter, 0.0, 1.05);
            vec3 cumulusCol = mix(cloudShadow, cloudBright, clamp(shade, 0.0, 1.0));
            skyCol = mix(skyCol, cumulusCol, cumulusCover * mix(0.94, 0.58, night));
            totalCloud = cumulusCover;
          } else if (uCloudDetail < 0.75) {
            float warp = fbm2(uv * 0.56 + drift * 0.62);
            float raw = fbm4(uv * 1.06 + vec2(warp * 0.52, -warp * 0.40) + drift);
            float cloudMask = smoothstep(0.57, 0.77, raw) * horizonFade;
            float wispEdge = smoothstep(0.50, 0.66, raw) * 0.24 * horizonFade;
            float cumulusCover = clamp(cloudMask + wispEdge * (1.0 - cloudMask), 0.0, 0.90);
            float forwardScatter = pow(sunCos, 6.0) * (1.0 - cloudMask * 0.55) * 0.30;
            float shade = clamp(0.44 + 0.40 * raw + forwardScatter, 0.0, 1.08);
            vec3 cumulusCol = mix(cloudShadow, cloudBright, clamp(shade, 0.0, 1.0));
            skyCol = mix(skyCol, cumulusCol, cumulusCover * mix(0.94, 0.58, night));
            totalCloud = cumulusCover;
          } else {
            // High feathery cirrus streaks
            vec2 uvHigh = dir.xz / (dir.y + 0.24);
            vec2 driftHigh = vec2(uTime * 0.0016, uTime * 0.0009);
            float cirrusWarp = fbm2(uvHigh * 0.75 + driftHigh);
            float cirrusNoise = fbm4(uvHigh * vec2(1.35, 3.1) + vec2(cirrusWarp * 0.35, 0.0) + driftHigh);
            float cirrusMask = smoothstep(0.57, 0.82, cirrusNoise) * 0.24 * horizonFade;

            // Main cumulus layer with anisotropic directional sun-marching derivative
            float warp = fbm4(uv * 0.54 + drift * 0.62);
            vec2 cUv = uv * 1.04 + vec2(warp * 0.54, -warp * 0.42) + drift;
            float raw = fbm4(cUv);
            float detail = fbm4(uv * 2.95 - drift * 1.10);

            vec2 sunStep = normalize(vec2(sunD.x, sunD.z) + vec2(0.0001)) * 0.062;
            float rawSunA = fbm4(cUv + sunStep);
            float rawSunB = fbm4(cUv + sunStep * 2.2);

            float cumulusField = raw * 0.72 + detail * 0.28;
            float cloudMask = smoothstep(0.56, 0.77, cumulusField) * horizonFade;
            float wispEdge = smoothstep(0.49, 0.65, cumulusField) * 0.26 * horizonFade;
            float cumulusCover = clamp(cloudMask + wispEdge * (1.0 - cloudMask), 0.0, 0.92);

            // Beer-Lambert-inspired directional optical depth + silver-lining rim
            float opticalShadow = clamp((rawSunA * 0.65 + rawSunB * 0.35) - raw, -0.35, 0.35);
            float lightSlope = clamp(0.54 - opticalShadow * 3.1, 0.0, 1.0);
            float silverLining = pow(sunCos, 7.0) * (1.0 - cloudMask * 0.62) * 0.36;
            float baseShade = clamp(0.42 * lightSlope + 0.38 * detail + 0.18 + silverLining, 0.0, 1.08);

            vec3 cumulusCol = mix(cloudShadow, mix(dayCloudMid, cloudBright, clamp(baseShade, 0.0, 1.0)), clamp(baseShade, 0.0, 1.0));
            if (night > 0.01) {
              cumulusCol = mix(cumulusCol, mix(nightCloudShadow, nightCloudBright, clamp(baseShade, 0.0, 1.0)), night);
            }
            // Distant clouds blend subtly with aerial horizon haze
            cumulusCol = mix(uHorizonColor, cumulusCol, smoothstep(0.015, 0.22, dir.y));
            vec3 cirrusCol = mix(vec3(0.93, 0.96, 1.0), vec3(0.14, 0.20, 0.34), night);

            skyCol = mix(skyCol, cirrusCol, cirrusMask * mix(0.84, 0.45, night));
            skyCol = mix(skyCol, cumulusCol, cumulusCover * mix(0.95, 0.58, night));
            totalCloud = max(cumulusCover, cirrusMask);
          }
        }

        // Crisp procedural night starfield above horizon (occluded by clouds)
        if (night > 0.01 && dir.y > 0.03) {
          vec2 starUv = dir.xz / (dir.y + 0.38) * 145.0;
          vec2 cell = floor(starUv);
          vec2 local = fract(starUv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.962) {
            vec2 offset = (vec2(hash21(cell + 19.3), hash21(cell + 71.7)) - 0.5) * 0.55;
            float dist = length(local - offset);
            float starCore = smoothstep(0.24, 0.02, dist);
            float twinkle = 0.72 + 0.28 * sin(uTime * 2.2 + rnd * 90.0);
            float starFade = smoothstep(0.03, 0.26, dir.y) * (1.0 - totalCloud * 0.85);
            vec3 starCol = mix(vec3(0.82, 0.90, 1.0), vec3(1.0, 0.95, 0.84), fract(rnd * 37.0));
            skyCol += starCol * (starCore * twinkle * starFade * night * 1.15);
          }
        }

        // Atmospheric horizon mist grounding distant mountains seamlessly into FogExp2
        float lowRim = smoothstep(0.085, -0.02, dir.y);
        skyCol = mix(skyCol, uHorizonColor, lowRim * 0.72);

        gl_FragColor = vec4(skyCol, 1.0);
        if (uInlineOutput > 0.5) {
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    material: mat,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
