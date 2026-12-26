import * as THREE from 'three';

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Pass 1: Extract HDR / bright emissive pixels for Bloom
const BRIGHT_FRAG = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  varying vec2 vUv;

  void main() {
    vec3 col = texture2D(tDiffuse, vUv).rgb;
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float soft = clamp((lum - uThreshold) / 0.45, 0.0, 1.0);
    gl_FragColor = vec4(col * soft * soft, 1.0);
  }
`;

// Pass 2 & 3: Fast Separable Gaussian Blur (Horizontal / Vertical)
const BLUR_FRAG = `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uDir;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
    sum += texture2D(tDiffuse, vUv + uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv - uDir * 1.384615).rgb * 0.316216;
    sum += texture2D(tDiffuse, vUv + uDir * 3.230769).rgb * 0.070270;
    sum += texture2D(tDiffuse, vUv - uDir * 3.230769).rgb * 0.070270;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

// Pass 4: Final Composite (HDR Bloom + Volumetric Sun Shafts + Motion Blur + ACES Filmic)
const COMPOSITE_FRAG = `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uBloomStrength;
  uniform float uVolumetricStrength;
  uniform vec2 uSunScreen;
  uniform float uSunVis;
  uniform vec3 uSunColor;
  uniform vec2 uMotionVel;
  uniform float uMotionBlurOn;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    // 1. Directional Motion Blur from camera angular velocity
    vec3 sceneCol;
    if (uMotionBlurOn > 0.5 && length(uMotionVel) > 0.0004) {
      vec2 vel = clamp(uMotionVel, vec2(-0.024), vec2(0.024));
      sceneCol  = texture2D(tScene, vUv).rgb * 0.34;
      sceneCol += texture2D(tScene, clamp(vUv + vel * 0.35, 0.001, 0.999)).rgb * 0.22;
      sceneCol += texture2D(tScene, clamp(vUv - vel * 0.35, 0.001, 0.999)).rgb * 0.22;
      sceneCol += texture2D(tScene, clamp(vUv + vel * 0.75, 0.001, 0.999)).rgb * 0.11;
      sceneCol += texture2D(tScene, clamp(vUv - vel * 0.75, 0.001, 0.999)).rgb * 0.11;
    } else {
      sceneCol = texture2D(tScene, vUv).rgb;
    }

    // 2. HDR Emissive Bloom
    vec3 bloomCol = texture2D(tBloom, vUv).rgb * uBloomStrength;
    vec3 col = sceneCol + bloomCol;

    // 3. Screen-Space Volumetric Sun Shafts (God Rays)
    if (uVolumetricStrength > 0.01 && uSunVis > 0.02) {
      vec2 delta = (vUv - uSunScreen) * 0.11;
      vec2 sampleUv = vUv;
      float illum = 1.0;
      vec3 rays = vec3(0.0);
      for (int i = 0; i < 6; i++) {
        sampleUv -= delta;
        vec3 s = texture2D(tBloom, clamp(sampleUv, 0.002, 0.998)).rgb;
        rays += s * illum;
        illum *= 0.80;
      }
      float sunDist = length(vUv - uSunScreen);
      float radial = exp(-sunDist * 2.2);
      col += (rays * 0.14 + uSunColor * radial * 0.16) * uVolumetricStrength * uSunVis;
    }

    // 4. ACES Filmic Tone Mapping + subtle vibrant lift
    col = acesFilm(col * 1.08);
    // Gentle atmospheric vignette
    float vig = 1.0 - dot((vUv - 0.5) * 1.15, (vUv - 0.5) * 1.15) * 0.22;
    col *= clamp(vig, 0.82, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class PostFXPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    this.bloomStrength = 0.58;
    this.volumetricStrength = 0.75;
    this.motionBlurOn = true;

    const isWebGL2 = renderer.capabilities.isWebGL2;
    const texType = isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rtOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: texType, depthBuffer: true };
    const blurOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: texType, depthBuffer: false };

    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, rtOpts);
    this.bloomRT1 = new THREE.WebGLRenderTarget(1, 1, blurOpts);
    this.bloomRT2 = new THREE.WebGLRenderTarget(1, 1, blurOpts);

    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadScene = new THREE.Scene();

    this.brightMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_FRAG,
      uniforms: { tDiffuse: { value: null }, uThreshold: { value: 0.88 } },
      depthTest: false, depthWrite: false
    });

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) } },
      depthTest: false, depthWrite: false
    });

    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: 0.58 },
        uVolumetricStrength: { value: 0.75 },
        uSunScreen: { value: new THREE.Vector2(0.5, 0.7) },
        uSunVis: { value: 0.0 },
        uSunColor: { value: new THREE.Color(0xffe0a3) },
        uMotionVel: { value: new THREE.Vector2(0, 0) },
        uMotionBlurOn: { value: 1.0 }
      },
      depthTest: false, depthWrite: false
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.brightMat);
    this.quadScene.add(this.quadMesh);

    this._sunProj = new THREE.Vector3();
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(w, h) {
    const dpr = this.renderer.getPixelRatio();
    const rw = Math.max(2, Math.floor(w * dpr));
    const rh = Math.max(2, Math.floor(h * dpr));
    this.sceneRT.setSize(rw, rh);
    const bw = Math.max(2, Math.floor(rw * 0.5));
    const bh = Math.max(2, Math.floor(rh * 0.5));
    this.bloomRT1.setSize(bw, bh);
    this.bloomRT2.setSize(bw, bh);
  }

  render(scene, camera, { sunWorldPos, sunVisibility = 0, sunColor, motionVelX = 0, motionVelY = 0 }) {
    if (!this.enabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    // 1. Render main 3D scene to HDR RenderTarget
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(scene, camera);

    // 2. Half-res Bright Extract
    this.quadMesh.material = this.brightMat;
    this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
    this.renderer.setRenderTarget(this.bloomRT1);
    this.renderer.render(this.quadScene, this.quadCam);

    // 3. Horizontal & Vertical Gaussian Blur
    const invW = 1.4 / Math.max(1, this.bloomRT1.width);
    const invH = 1.4 / Math.max(1, this.bloomRT1.height);
    this.quadMesh.material = this.blurMat;

    this.blurMat.uniforms.tDiffuse.value = this.bloomRT1.texture;
    this.blurMat.uniforms.uDir.value.set(invW, 0);
    this.renderer.setRenderTarget(this.bloomRT2);
    this.renderer.render(this.quadScene, this.quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.bloomRT2.texture;
    this.blurMat.uniforms.uDir.value.set(0, invH);
    this.renderer.setRenderTarget(this.bloomRT1);
    this.renderer.render(this.quadScene, this.quadCam);

    // Project Sun position into screen-space UV for Volumetric God Rays
    let vis = 0;
    if (sunWorldPos && sunVisibility > 0.02) {
      this._sunProj.copy(sunWorldPos).project(camera);
      if (this._sunProj.z < 1.0) {
        const sx = this._sunProj.x * 0.5 + 0.5;
        const sy = this._sunProj.y * 0.5 + 0.5;
        this.compMat.uniforms.uSunScreen.value.set(sx, sy);
        const edgeFade = Math.max(0, 1 - Math.hypot(sx - 0.5, sy - 0.5) * 0.85);
        vis = sunVisibility * edgeFade;
      }
    }

    // 4. Final Composite to Screen
    this.quadMesh.material = this.compMat;
    this.compMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compMat.uniforms.tBloom.value = this.bloomRT1.texture;
    this.compMat.uniforms.uBloomStrength.value = this.bloomStrength;
    this.compMat.uniforms.uVolumetricStrength.value = this.volumetricStrength;
    this.compMat.uniforms.uSunVis.value = vis;
    if (sunColor) this.compMat.uniforms.uSunColor.value.copy(sunColor);
    this.compMat.uniforms.uMotionVel.value.set(motionVelX, motionVelY);
    this.compMat.uniforms.uMotionBlurOn.value = this.motionBlurOn ? 1.0 : 0.0;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}

// ---------------------------------------------------------------------------
// Single-Draw-Call GPU Particle System (Sunlit Dust Motes, Fireflies, Spores)
// 100% animated in the vertex shader — zero per-frame CPU allocations!
// ---------------------------------------------------------------------------
export class GPUAmbientParticles {
  constructor(scene, count = 220) {
    const seeds = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i * 3]     = (Math.random() - 0.5) * 34;
      seeds[i * 3 + 1] = (Math.random() - 0.5) * 14;
      seeds[i * 3 + 2] = (Math.random() - 0.5) * 34;
      phases[i] = Math.random() * 6.2831;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color(0xfff1c2) },
        uOpacity: { value: 0.55 },
        uSize: { value: 18.0 }
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        uniform vec3 uCenter;
        uniform float uSize;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          p.x = mod(p.x + uTime * 0.35 + sin(aPhase + uTime * 0.4) * 1.4 + 17.0, 34.0) - 17.0;
          p.y = mod(p.y + sin(uTime * 0.55 + aPhase) * 1.6 + 7.0, 14.0) - 7.0;
          p.z = mod(p.z + cos(aPhase + uTime * 0.3) * 1.4 + 17.0, 34.0) - 17.0;

          vec4 mv = modelViewMatrix * vec4(uCenter + p, 1.0);
          float dist = length(mv.xyz);
          vAlpha = smoothstep(22.0, 4.0, dist) * (0.45 + 0.55 * sin(uTime * 2.2 + aPhase * 3.0));
          gl_PointSize = clamp(uSize / max(1.0, dist), 1.5, 6.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 1.8);
          gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
        }
      `
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(timeSec, px, py, pz, { isNight = false, underwater = false, enabled = true }) {
    this.points.visible = enabled;
    if (!enabled) return;
    this.mat.uniforms.uTime.value = timeSec;
    this.mat.uniforms.uCenter.value.set(px, py + 1.5, pz);
    if (underwater) {
      this.mat.uniforms.uColor.value.setHex(0x88d8ff);
      this.mat.uniforms.uOpacity.value = 0.72;
    } else if (isNight) {
      // Glowing warm fireflies at night!
      this.mat.uniforms.uColor.value.setHex(0xd8ff66);
      this.mat.uniforms.uOpacity.value = 0.85;
    } else {
      // Golden sunlit dust motes during day
      this.mat.uniforms.uColor.value.setHex(0xfff0c4);
      this.mat.uniforms.uOpacity.value = 0.45;
    }
  }
}
