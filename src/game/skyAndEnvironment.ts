import * as THREE from 'three';

export const SUN_SKY_CONSTANTS = {
  horizonHex: 0xc2d8ea,
  midHex: 0x5c96d4,
  zenithHex: 0x225eb3,
  fogDensity: 0.00043,
};

export const NIGHT_SKY_CONSTANTS = {
  horizonHex: 0x0b152a,
  midHex: 0x050b1b,
  zenithHex: 0x02050f,
  fogDensity: 0.00046,
};

/**
 * Procedural sunlit afternoon Brazilian sky dome with Rayleigh horizon scattering and natural cumulus/cirrus clouds,
 * plus optional starry night mode via `uNightMix`.
 * When `applyInlineOutput` is false (when EffectComposer + OutputPass handles ACESFilmic & sRGB),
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
        float h = clamp(dir.y, 0.0, 1.0);
        float night = clamp(uNightMix, 0.0, 1.0);

        // Sky gradient: hazy horizon -> atmospheric blue -> deep cobalt zenith (or dark starry sky)
        float midMix = smoothstep(0.0, 0.30, h);
        float zenMix = smoothstep(0.20, 0.84, h);
        vec3 skyCol = mix(uHorizonColor, uMidColor, midMix);
        skyCol = mix(skyCol, uZenithColor, zenMix);

        // Warm sun scatter/disc in day; cool lunar disc/halo at night
        float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);
        float scatter = pow(sunCos, 5.0) * (1.0 - smoothstep(0.0, 0.48, h)) * 0.16;
        float halo = pow(sunCos, 16.0) * 0.20 + pow(sunCos, 200.0) * 0.55;
        float disc = smoothstep(0.99935, 0.99975, sunCos) * 1.45;
        vec3 dayGlow = vec3(1.0, 0.93, 0.82) * (halo + scatter) + vec3(1.0, 0.98, 0.92) * disc;
        vec3 nightGlow = vec3(0.45, 0.62, 0.95) * (pow(sunCos, 24.0) * 0.16) + vec3(0.86, 0.92, 1.0) * (smoothstep(0.9992, 0.99965, sunCos) * 0.95);
        skyCol += mix(dayGlow, nightGlow, night);

        // Clouds + Stars occlusion mask
        float totalCloud = 0.0;
        if (dir.y > 0.025) {
          vec2 uv = dir.xz / (dir.y + 0.16);
          vec2 drift = vec2(uTime * 0.0032, uTime * 0.0016);

          float warp = fbm4(uv * 0.58 + drift * 0.65);
          float raw = fbm4(uv * 1.08 + vec2(warp * 0.55, -warp * 0.42) + drift);
          float detail = fbm4(uv * 2.95 - drift * 1.15);
          float wispy = raw * 0.74 + detail * 0.26;

          float horizonFade = smoothstep(0.025, 0.18, dir.y);
          float cloudMask = smoothstep(0.60, 0.80, wispy) * horizonFade;
          float wispEdge = smoothstep(0.54, 0.69, wispy) * 0.25 * horizonFade;
          totalCloud = clamp(cloudMask + wispEdge * (1.0 - cloudMask), 0.0, 0.92);

          float shade = clamp(0.68 + 0.30 * detail + sunCos * 0.14, 0.66, 1.04);
          vec3 dayCloudShadow = vec3(0.76, 0.84, 0.94);
          vec3 dayCloudBright = vec3(1.01, 0.99, 0.95);
          vec3 nightCloudShadow = vec3(0.05, 0.08, 0.15);
          vec3 nightCloudBright = vec3(0.14, 0.19, 0.30);
          vec3 cloudShadow = mix(dayCloudShadow, nightCloudShadow, night);
          vec3 cloudBright = mix(dayCloudBright, nightCloudBright, night);
          vec3 cloudCol = mix(cloudShadow, cloudBright, clamp(shade, 0.0, 1.0));
          skyCol = mix(skyCol, cloudCol, totalCloud * mix(1.0, 0.62, night));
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

        gl_FragColor = vec4(skyCol, 1.0);
        ${applyInlineOutput ? '#include <tonemapping_fragment>\n#include <colorspace_fragment>' : ''}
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
