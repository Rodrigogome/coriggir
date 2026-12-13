import * as THREE from 'three';

export const SUN_SKY_CONSTANTS = {
  horizonHex: 0xc7dff0,
  midHex: 0x4f8cd2,
  zenithHex: 0x1b53a8,
  fogDensity: 0.00038,
};

export const NIGHT_SKY_CONSTANTS = {
  horizonHex: 0x0b152a,
  midHex: 0x050b1b,
  zenithHex: 0x02050f,
  fogDensity: 0.00042,
};

/**
 * Procedural sunlit afternoon Brazilian sky dome with Rayleigh horizon scattering,
 * subtle Mie solar aureole, high cirrus + shaded volumetric-style cumulus clouds,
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

        // Sky gradient: crisp Rayleigh zenith -> mid cerulean -> aerial perspective horizon
        float midMix = smoothstep(0.0, 0.28, h);
        float zenMix = smoothstep(0.18, 0.86, h);
        vec3 skyCol = mix(uHorizonColor, uMidColor, midMix);
        skyCol = mix(skyCol, uZenithColor, zenMix);

        // Warm directional atmospheric scattering towards sun azimuth near horizon
        float sunCos = max(dot(dir, sunD), 0.0);
        float horizonBand = 1.0 - smoothstep(0.0, 0.44, h);
        vec3 warmHorizonCol = mix(vec3(1.0, 0.90, 0.76), vec3(0.10, 0.16, 0.28), night);
        skyCol = mix(skyCol, warmHorizonCol, pow(sunCos, 3.0) * horizonBand * mix(0.24, 0.06, night));

        // Sun aureole + disc (day) or crisp moon disc + halo (night)
        float scatter = pow(sunCos, 5.0) * horizonBand * 0.14;
        float halo = pow(sunCos, 18.0) * 0.16 + pow(sunCos, 160.0) * 0.44;
        float disc = smoothstep(0.99935, 0.99975, sunCos) * 1.25;
        vec3 dayGlow = vec3(1.0, 0.93, 0.82) * (halo + scatter) + vec3(1.0, 0.98, 0.92) * disc;
        vec3 nightGlow = vec3(0.45, 0.62, 0.95) * (pow(sunCos, 24.0) * 0.15)
          + vec3(0.86, 0.92, 1.0) * (smoothstep(0.9992, 0.99965, sunCos) * 0.95);
        skyCol += mix(dayGlow, nightGlow, night);

        // Dual-layer clouds scaled by uCloudDetail (0 = ultra-fast, 0.5 = mid, 1.0 = full)
        float totalCloud = 0.0;
        if (dir.y > 0.02) {
          float horizonFade = smoothstep(0.02, 0.20, dir.y);
          vec2 uv = dir.xz / (dir.y + 0.16);
          vec2 drift = vec2(uTime * 0.0030, uTime * 0.0015);

          vec3 dayCloudShadow = vec3(0.66, 0.76, 0.88);
          vec3 dayCloudBright = vec3(1.02, 0.99, 0.95);
          vec3 nightCloudShadow = vec3(0.05, 0.08, 0.15);
          vec3 nightCloudBright = vec3(0.14, 0.20, 0.32);
          vec3 cloudShadow = mix(dayCloudShadow, nightCloudShadow, night);
          vec3 cloudBright = mix(dayCloudBright, nightCloudBright, night);

          if (uCloudDetail < 0.25) {
            float raw = fbm2(uv * 1.06 + drift);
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
            float cloudMask = smoothstep(0.58, 0.78, raw) * horizonFade;
            float wispEdge = smoothstep(0.51, 0.66, raw) * 0.24 * horizonFade;
            float cumulusCover = clamp(cloudMask + wispEdge * (1.0 - cloudMask), 0.0, 0.90);
            float forwardScatter = pow(sunCos, 6.0) * (1.0 - cloudMask * 0.55) * 0.30;
            float shade = clamp(0.46 + 0.38 * raw + forwardScatter, 0.0, 1.08);
            vec3 cumulusCol = mix(cloudShadow, cloudBright, clamp(shade, 0.0, 1.0));
            skyCol = mix(skyCol, cumulusCol, cumulusCover * mix(0.94, 0.58, night));
            totalCloud = cumulusCover;
          } else {
            vec2 uvHigh = dir.xz / (dir.y + 0.24);
            vec2 driftHigh = vec2(uTime * 0.0018, uTime * 0.0010);
            float cirrusNoise = fbm4(uvHigh * vec2(1.4, 3.2) + driftHigh);
            float cirrusMask = smoothstep(0.58, 0.82, cirrusNoise) * 0.24 * horizonFade;

            float warp = fbm4(uv * 0.56 + drift * 0.62);
            float raw = fbm4(uv * 1.06 + vec2(warp * 0.52, -warp * 0.40) + drift);
            float detail = fbm4(uv * 2.85 - drift * 1.10);
            // Directional derivative sample toward the sun for realistic lit upper faces vs cooler cloud bases
            vec2 sunStep = normalize(vec2(sunD.x, sunD.z) + vec2(0.0001)) * 0.055;
            float rawSun = fbm4((uv + sunStep) * 1.06 + vec2(warp * 0.52, -warp * 0.40) + drift);

            float cumulusField = raw * 0.72 + detail * 0.28;
            float cloudMask = smoothstep(0.58, 0.78, cumulusField) * horizonFade;
            float wispEdge = smoothstep(0.51, 0.66, cumulusField) * 0.24 * horizonFade;
            float cumulusCover = clamp(cloudMask + wispEdge * (1.0 - cloudMask), 0.0, 0.90);

            float lightSlope = clamp((raw - rawSun) * 3.4 + 0.52, 0.0, 1.0);
            float forwardScatter = pow(sunCos, 6.0) * (1.0 - cloudMask * 0.55) * 0.30;
            float shade = clamp(0.45 * lightSlope + 0.35 * detail + 0.22 + forwardScatter, 0.0, 1.08);

            vec3 cumulusCol = mix(cloudShadow, cloudBright, clamp(shade, 0.0, 1.0));
            vec3 cirrusCol = mix(vec3(0.92, 0.96, 1.0), vec3(0.14, 0.20, 0.34), night);

            skyCol = mix(skyCol, cirrusCol, cirrusMask * mix(0.85, 0.45, night));
            skyCol = mix(skyCol, cumulusCol, cumulusCover * mix(0.94, 0.58, night));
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

        // Subtle atmospheric horizon band grounding far terrain into the sky
        float lowRim = smoothstep(0.08, -0.02, dir.y);
        skyCol = mix(skyCol, uHorizonColor, lowRim * 0.65);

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
