import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { JUICE } from './config.js';

const ImpactShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: JUICE.vignetteStrength },
    uChromatic: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uChromatic;
    varying vec2 vUv;

    void main() {
      vec2 dir = vUv - vec2(0.5);
      float dist = length(dir);
      vec2 offset = dir * uChromatic * dist * 2.0;

      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      float vig = smoothstep(0.35, 0.95, dist);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export function createImpactPass() {
  return new ShaderPass(ImpactShader);
}
