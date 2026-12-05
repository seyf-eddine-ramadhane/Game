import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GRAPHICS_PRESETS, VISUALS } from './config.js';
import { createImpactPass } from './postfx.js';

export class RenderPipeline {
  constructor(appElement, scene, defaultCamera) {
    this.appElement = appElement;
    this.scene = scene;
    this.defaultCamera = defaultCamera;
    this.quality = 'high';
    this.contextLost = false;
    this.disposed = false;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.appElement.appendChild(this.renderer.domElement);

    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.impactPass = null;
    this.outputPass = null;

    // Rolling FPS / frame-time diagnostics
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this.fps = 60;
    this.avgFrameMs = 16.67;

    this.onContextLost = null;
    this.onContextRestored = null;

    this._handleContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.onContextLost) this.onContextLost();
    };

    this._handleContextRestored = () => {
      this.contextLost = false;
      try {
        this.buildPostProcessing();
        this.resize(window.innerWidth, window.innerHeight);
        if (this.onContextRestored) this.onContextRestored(null);
      } catch (err) {
        if (this.onContextRestored) this.onContextRestored(err);
      }
    };

    this.renderer.domElement.addEventListener('webglcontextlost', this._handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this._handleContextRestored, false);

    this.buildPostProcessing();
    this.applyPreset('high');
    this.resize(window.innerWidth, window.innerHeight);
  }

  get domElement() {
    return this.renderer.domElement;
  }

  disposePostProcessing() {
    if (this.bloomPass) {
      this.bloomPass.dispose?.();
      this.bloomPass = null;
    }
    if (this.impactPass) {
      this.impactPass.dispose?.();
      this.impactPass = null;
    }
    if (this.outputPass) {
      this.outputPass.dispose?.();
      this.outputPass = null;
    }
    if (this.renderPass) {
      this.renderPass.dispose?.();
      this.renderPass = null;
    }
    if (this.composer) {
      this.composer.dispose?.();
      this.composer = null;
    }
  }

  buildPostProcessing() {
    this.disposePostProcessing();
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.defaultCamera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      VISUALS.bloomStrength,
      VISUALS.bloomRadius,
      VISUALS.bloomThreshold
    );
    this.outputPass = new OutputPass();
    this.impactPass = createImpactPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.impactPass);
    this.composer.addPass(this.outputPass);
  }

  applyPreset(qualityName, { sunLight = null, themeManager = null, vfx = null } = {}) {
    const preset = GRAPHICS_PRESETS[qualityName] || GRAPHICS_PRESETS.high;
    this.quality = qualityName in GRAPHICS_PRESETS ? qualityName : 'high';

    const targetDpr = Math.min(window.devicePixelRatio || 1, preset.pixelRatio);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = preset.shadows;

    if (sunLight && sunLight.shadow) {
      if (sunLight.shadow.mapSize.x !== preset.shadowMapSize) {
        sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = preset.bloom;
      this.bloomPass.strength = preset.bloomStrength;
    }

    if (themeManager) {
      themeManager.setFogEnabled(preset.fog);
      themeManager.setParticlesEnabled(preset.particles);
    }
    if (vfx) {
      vfx.setEnabled(preset.particles);
    }

    this.resize(window.innerWidth, window.innerHeight);
    return preset;
  }

  setChromatic(value) {
    if (this.impactPass) {
      this.impactPass.uniforms.uChromatic.value = value;
    }
  }

  resize(width, height) {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  }

  render(activeCamera, dt) {
    if (this.disposed || this.contextLost) return;

    this._fpsFrames += 1;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this.avgFrameMs = Number(((this._fpsAccum / this._fpsFrames) * 1000).toFixed(2));
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    const preset = GRAPHICS_PRESETS[this.quality] || GRAPHICS_PRESETS.high;
    if (!preset.bloom || !this.composer || !this.renderPass) {
      this.renderer.render(this.scene, activeCamera);
    } else {
      this.renderPass.camera = activeCamera;
      this.composer.render();
    }
  }

  getStats() {
    const info = this.renderer.info;
    return {
      fps: this.fps,
      frameMs: this.avgFrameMs,
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      quality: this.quality,
      pixelRatio: this.renderer.getPixelRatio(),
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.domElement.removeEventListener('webglcontextlost', this._handleContextLost, false);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this._handleContextRestored, false);
    this.disposePostProcessing();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
