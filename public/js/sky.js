import * as THREE from 'three';
import { chunkUniforms } from './mesher.js';

const _skyDay = new THREE.Color(0x78b2ff);
const _skyZenithDay = new THREE.Color(0x1f5fd6);
const _skySunset = new THREE.Color(0xe86438);
const _skyZenithSunset = new THREE.Color(0x3a2468);
const _skyNight = new THREE.Color(0x0b1228);
const _skyZenithNight = new THREE.Color(0x03050d);
const _skyRain = new THREE.Color(0x4c5c70);
const _skyWater = new THREE.Color(0x174285);
const _sunDay = new THREE.Color(0xffffff);
const _sunWarm = new THREE.Color(0xff9e54);
const _sunNight = new THREE.Color(0x5269a6);

const _tmpHoriz = new THREE.Color();
const _tmpZenith = new THREE.Color();
const _tmpTint = new THREE.Color();

const SKY_DOME_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Insane Procedural Atmospheric Sky Dome:
// Rayleigh/Mie Sky Gradient + Glowing Solar Corona + Cirrus Clouds +
// Cosmic Milky Way Band + Shimmering Aurora Borealis at Night!
const SKY_DOME_FRAG = `
  precision highp float;
  uniform vec3 uZenithCol;
  uniform vec3 uHorizCol;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uDayFactor;
  uniform float uSunsetFactor;
  uniform float uRainAmount;
  uniform float uTime;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbmSky(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += noise2(p) * a;
      p = p * 2.08 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float up = clamp(dir.y, 0.0, 1.0);

    // 1. Rich Rayleigh Zenith-to-Horizon atmospheric gradient
    vec3 col = mix(uHorizCol, uZenithCol, pow(up, 0.52));

    // 2. Fiery Sunset / Sunrise Horizon Glow Band
    if (uSunsetFactor > 0.01) {
      float horizBand = exp(-abs(dir.y) * 5.2);
      float sunAzimuth = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
      vec3 glow = mix(vec3(0.95, 0.34, 0.42), vec3(1.15, 0.62, 0.22), pow(sunAzimuth, 1.6));
      col += glow * horizBand * uSunsetFactor * (1.0 - uRainAmount * 0.7) * 0.72;
    }

    // 3. Radiant Mie Solar Corona + Soft Halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float mieGlow = (pow(sunDot, 10.0) * 0.32 + pow(sunDot, 64.0) * 0.75 + pow(sunDot, 360.0) * 2.2) * max(0.08, uDayFactor) * (1.0 - uRainAmount * 0.85);
    col += uSunColor * mieGlow;

    // 4. High-Altitude Wispy Cirrus Clouds (lit gold/crimson at sunset!)
    if (dir.y > 0.03) {
      vec2 cp = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);
      float c1 = fbmSky(cp);
      float c2 = fbmSky(cp * 2.1 - vec2(uTime * 0.008, 0.0));
      float cirrus = smoothstep(0.50, 0.84, c1 * 0.65 + c2 * 0.35) * smoothstep(0.03, 0.22, dir.y);
      vec3 cloudCol = mix(vec3(0.96, 0.98, 1.0), vec3(1.12, 0.64, 0.42), uSunsetFactor * 0.85);
      cloudCol *= mix(0.22, 1.05, uDayFactor);
      col = mix(col, cloudCol, cirrus * mix(0.42, 0.65, uRainAmount));
    }

    // 5. Cosmic Milky Way Nebula + Shimmering Aurora Borealis at Night!
    float nightFactor = clamp((0.36 - uDayFactor) * 3.0, 0.0, 1.0) * (1.0 - uRainAmount * 0.85);
    if (nightFactor > 0.01 && dir.y > 0.02) {
      // Arching Milky Way star-dust band
      float band = exp(-pow((dir.x * 0.65 + dir.z * 0.55 - dir.y * 0.35), 2.0) * 9.0);
      float mwNoise = fbmSky(dir.xz * 4.5 + dir.y * 3.0);
      vec3 milkyWay = mix(vec3(0.18, 0.22, 0.45), vec3(0.45, 0.32, 0.65), mwNoise) * band * mwNoise * 0.85;
      col += milkyWay * nightFactor;

      // Flowing Emerald/Cyan/Violet Aurora Borealis Curtains!
      vec2 ap = dir.xz / (dir.y + 0.35) * 1.8;
      float wave = sin(ap.x * 2.2 + uTime * 0.32 + sin(ap.y * 1.6 - uTime * 0.22));
      float curtain = smoothstep(0.15, 0.92, 0.5 + 0.5 * wave) * fbmSky(ap * 1.5 + vec2(0.0, uTime * 0.08));
      float altMask = smoothstep(0.08, 0.32, dir.y) * smoothstep(0.88, 0.42, dir.y);
      vec3 auroraCol = mix(vec3(0.12, 0.98, 0.68), vec3(0.55, 0.28, 1.05), clamp(dir.y * 1.4, 0.0, 1.0));
      col += auroraCol * curtain * altMask * nightFactor * 0.72;
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class SkyWeatherSystem {
  constructor(scene, hemiLight, sunLight) {
    this.scene = scene;
    this.hemiLight = hemiLight;
    this.sunLight = sunLight;

    this.worldTime = 1600; // Crisp golden morning!
    this.weather = 'clear';
    this.lightningFlash = 0;
    this.fancyClouds = true;
    this.sunWorldPos = new THREE.Vector3();
    this.sunVisibility = 1.0;
    this.sunColor = new THREE.Color(0xffe0a3);

    this.skyRoot = new THREE.Group();
    this.scene.add(this.skyRoot);

    // Full Procedural Atmospheric Sky Dome
    this.skyDomeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithCol:    { value: new THREE.Color(0x1f5fd6) },
        uHorizCol:     { value: new THREE.Color(0x78b2ff) },
        uSunDir:       { value: new THREE.Vector3(0.5, 0.7, -0.2) },
        uSunColor:     { value: new THREE.Color(0xffe4a8) },
        uDayFactor:    { value: 1.0 },
        uSunsetFactor: { value: 0.0 },
        uRainAmount:   { value: 0.0 },
        uTime:         { value: 0.0 }
      }
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(185, 24, 18), this.skyDomeMat);
    this.skyDome.renderOrder = -10;
    this.skyRoot.add(this.skyDome);

    // Radiant Blocky Sun (bright HDR center feeds Bloom!)
    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = 8; sunCanvas.height = 8;
    const sctx = sunCanvas.getContext('2d');
    sctx.fillStyle = '#ffe580'; sctx.fillRect(0, 0, 8, 8);
    sctx.fillStyle = '#ffffff'; sctx.fillRect(1, 1, 6, 6);
    const sunTex = new THREE.CanvasTexture(sunCanvas);
    sunTex.magFilter = THREE.NearestFilter; sunTex.generateMipmaps = false;
    this.sunMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ map: sunTex, fog: false, side: THREE.DoubleSide })
    );
    this.skyRoot.add(this.sunMesh);

    // Luminous Blocky Moon
    const moonCanvas = document.createElement('canvas');
    moonCanvas.width = 8; moonCanvas.height = 8;
    const mctx = moonCanvas.getContext('2d');
    mctx.fillStyle = '#e5e7eb'; mctx.fillRect(0, 0, 8, 8);
    mctx.fillStyle = '#9ca3af'; mctx.fillRect(2, 2, 2, 2); mctx.fillRect(5, 4, 2, 2);
    mctx.fillStyle = '#ffffff'; mctx.fillRect(1, 5, 2, 2);
    const moonTex = new THREE.CanvasTexture(moonCanvas);
    moonTex.magFilter = THREE.NearestFilter; moonTex.generateMipmaps = false;
    this.moonMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 13),
      new THREE.MeshBasicMaterial({ map: moonTex, fog: false, side: THREE.DoubleSide })
    );
    this.skyRoot.add(this.moonMesh);

    // 420 Twinkling Multi-Color Stars Dome
    const starCount = 420;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const palette = [[0.92, 0.96, 1.0], [1.0, 0.94, 0.80], [0.76, 0.88, 1.0], [1.0, 0.82, 0.72]];
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.08 + Math.random() * 0.92);
      const r = 165;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[i % palette.length];
      starCol[i * 3] = c[0]; starCol[i * 3 + 1] = c[1]; starCol[i * 3 + 2] = c[2];
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    this.starMat = new THREE.PointsMaterial({ size: 2.0, vertexColors: true, transparent: true, opacity: 0, fog: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.skyRoot.add(this.stars);

    // Volumetric-Lit Classic 3D Blocky Clouds (floating high above epic mountains at y=144!)
    this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.90 });
    this.clouds = this._buildClouds();
    this.scene.add(this.clouds);

    // Weather Particle System (Rain / Snow)
    this.weatherCount = 340;
    const wPos = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      wPos[i * 3] = (Math.random() - 0.5) * 34;
      wPos[i * 3 + 1] = Math.random() * 22;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    this.weatherMat = new THREE.PointsMaterial({ color: 0xaad2ff, size: 0.24, transparent: true, opacity: 0.72 });
    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.visible = false;
    this.scene.add(this.weatherPoints);
  }

  _buildClouds() {
    const positions = [], normals = [], indices = [];
    let vOff = 0;
    const addBox = (cx, cz, sx, sy, sz) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(cx, 0, cz);
      const pos = g.attributes.position.array;
      const norm = g.attributes.normal.array;
      const idx = g.index.array;
      for (let i = 0; i < pos.length; i++) positions.push(pos[i]);
      for (let i = 0; i < norm.length; i++) normals.push(norm[i]);
      for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vOff);
      vOff += pos.length / 3;
      g.dispose();
    };
    for (let i = 0; i < 28; i++) {
      const cx = (((i * 43) % 200) - 100);
      const cz = (((i * 67) % 200) - 100);
      addBox(cx, cz, 10 + (i % 4) * 5, 2.8 + (i % 2) * 1.4, 7 + ((i + 1) % 3) * 5);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return new THREE.Mesh(geo, this.cloudMat);
  }

  update(dt, px, py, pz, { underwater = false, biome = 'plains', renderDist = 4, dimension = 'overworld', nightVision = false, onThunder = null }) {
    this.skyRoot.position.set(px, py, pz);

    // Authentic Nether & End Dimension Atmospheres!
    if (dimension === 'nether') {
      this.skyDome.visible = false;
      this.sunMesh.visible = false; this.moonMesh.visible = false; this.stars.visible = false;
      this.clouds.visible = false; this.weatherPoints.visible = false;
      const nCol = new THREE.Color(0x3a0c0c);
      this.scene.background.copy(nCol);
      this.scene.fog.color.copy(nCol); this.scene.fog.density = 0.024;
      chunkUniforms.uFogColor.value.copy(nCol); chunkUniforms.uFogDensity.value = 0.024;
      chunkUniforms.uSkyBrightness.value = nightVision ? 0.95 : 0.42;
      chunkUniforms.uSunTint.value.setHex(0xff8c52);
      this.hemiLight.intensity = 0.55; this.sunLight.intensity = 0.25;
      this.sunVisibility = 0;
      return;
    }
    if (dimension === 'end') {
      this.skyDome.visible = false;
      this.sunMesh.visible = false; this.moonMesh.visible = false; this.stars.visible = true;
      this.starMat.opacity = 0.95;
      this.clouds.visible = false; this.weatherPoints.visible = false;
      const eCol = new THREE.Color(0x0b0618);
      this.scene.background.copy(eCol);
      this.scene.fog.color.copy(eCol); this.scene.fog.density = 0.012;
      chunkUniforms.uFogColor.value.copy(eCol); chunkUniforms.uFogDensity.value = 0.012;
      chunkUniforms.uSkyBrightness.value = nightVision ? 1.0 : 0.58;
      chunkUniforms.uSunTint.value.setHex(0xd8b4fe);
      this.hemiLight.intensity = 0.62; this.sunLight.intensity = 0.35;
      this.sunVisibility = 0;
      return;
    }

    this.sunMesh.visible = true; this.moonMesh.visible = true; this.stars.visible = true;
    this.skyDome.visible = !underwater;

    const angle = (this.worldTime / 24000) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    const dist = 155;
    this.sunMesh.position.set(sunX * dist, sunY * dist, -20);
    this.sunMesh.lookAt(px, py, pz);
    this.moonMesh.position.set(-sunX * dist, -sunY * dist, 20);
    this.moonMesh.lookAt(px, py, pz);

    const dayFactor = Math.max(0, Math.min(1, (sunY + 0.16) / 0.42));
    const sunsetFactor = Math.max(0, 1 - Math.abs(sunY) / 0.28);
    const isRain = this.weather === 'rain' || this.weather === 'thunder';

    if (this.weather === 'thunder') {
      if (this.lightningFlash > 0) this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
      else if (Math.random() < dt * 0.08) { this.lightningFlash = 1.0; if (onThunder) onThunder(); }
    } else {
      this.lightningFlash = 0;
    }

    // Horizon & Zenith Sky Colors
    _tmpHoriz.copy(_skyNight).lerp(_skyDay, dayFactor);
    _tmpZenith.copy(_skyZenithNight).lerp(_skyZenithDay, dayFactor);
    if (sunsetFactor > 0.01 && !isRain) {
      _tmpHoriz.lerp(_skySunset, sunsetFactor * 0.65);
      _tmpZenith.lerp(_skyZenithSunset, sunsetFactor * 0.55);
    }
    if (isRain) {
      _tmpHoriz.lerp(_skyRain, 0.58 * Math.max(0.25, dayFactor));
      _tmpZenith.lerp(_skyRain, 0.62 * Math.max(0.25, dayFactor));
    }
    if (this.lightningFlash > 0.1) {
      _tmpHoriz.lerp(_sunDay, this.lightningFlash * 0.65);
      _tmpZenith.lerp(_sunDay, this.lightningFlash * 0.5);
    }

    _tmpTint.copy(_sunNight).lerp(_sunDay, dayFactor);
    if (sunsetFactor > 0.01 && !isRain) _tmpTint.lerp(_sunWarm, sunsetFactor * 0.65);
    const skyBright = (0.22 + dayFactor * 0.80) * (isRain ? 0.78 : 1.0) + this.lightningFlash * 0.45;

    // Update Atmospheric Sky Dome Uniforms
    const u = this.skyDomeMat.uniforms;
    u.uZenithCol.value.copy(_tmpZenith);
    u.uHorizCol.value.copy(_tmpHoriz);
    u.uSunDir.value.set(sunX, sunY, -0.13).normalize();
    u.uSunColor.value.copy(_tmpTint);
    u.uDayFactor.value = dayFactor;
    u.uSunsetFactor.value = sunsetFactor;
    u.uRainAmount.value = isRain ? 1.0 : 0.0;
    u.uTime.value = performance.now() * 0.001;

    if (underwater) {
      this.scene.background.copy(_skyWater);
      chunkUniforms.uFogColor.value.copy(_skyWater);
      chunkUniforms.uFogDensity.value = 0.088;
      this.scene.fog.color.copy(_skyWater);
      this.scene.fog.density = 0.088;
    } else {
      this.scene.background.copy(_tmpHoriz);
      chunkUniforms.uFogColor.value.copy(_tmpHoriz);
      const fogDens = Math.max(0.0055, 0.030 / Math.max(2, renderDist)) * (isRain ? 1.35 : 1.0);
      chunkUniforms.uFogDensity.value = fogDens;
      this.scene.fog.color.copy(_tmpHoriz);
      this.scene.fog.density = fogDens;
    }

    chunkUniforms.uSkyBrightness.value = nightVision ? 1.15 : Math.min(1.18, skyBright);
    chunkUniforms.uSunTint.value.copy(_tmpTint);
    chunkUniforms.uSunDir.value.set(sunX, Math.max(0.12, sunY), -0.15).normalize();
    chunkUniforms.uSkyTopCol.value.copy(_tmpZenith);
    chunkUniforms.uSkyHorizCol.value.copy(_tmpHoriz);
    chunkUniforms.uRainAmount.value = isRain ? 1.0 : 0.0;

    this.sunWorldPos.set(px + sunX * dist, py + sunY * dist, pz - 20);
    this.sunVisibility = underwater ? 0 : Math.max(0, Math.min(1, (sunY + 0.12) * 2.2)) * (isRain ? 0.15 : 1.0);
    this.sunColor.copy(_tmpTint);

    this.hemiLight.intensity = 0.28 + dayFactor * 0.72;
    this.sunLight.intensity = 0.14 + dayFactor * 0.68;
    this.sunLight.position.set(px + sunX * 45, py + Math.max(12, sunY * 55), pz - 18);

    this.starMat.opacity = isRain ? 0 : Math.max(0, (0.38 - dayFactor) * 2.6);
    this.clouds.visible = this.fancyClouds;
    if (this.fancyClouds) {
      const drift = (performance.now() * 0.0014) % 200;
      this.clouds.position.set(Math.floor(px / 40) * 40 + (drift % 40) - 20, 144, Math.floor(pz / 40) * 40);
      this.cloudMat.color.copy(_tmpHoriz).lerp(_sunDay, 0.65);
    }

    const isSnowBiome = biome === 'snow' || biome === 'snow_mountains';
    this.weatherPoints.visible = isRain && !underwater && biome !== 'desert';
    if (this.weatherPoints.visible) {
      this.weatherMat.color.setHex(isSnowBiome ? 0xffffff : 0x93c5fd);
      this.weatherMat.size = isSnowBiome ? 0.36 : 0.22;
      const fallSpeed = isSnowBiome ? 3.2 : 16.5;
      const arr = this.weatherGeo.attributes.position.array;
      for (let i = 0; i < this.weatherCount; i++) {
        let y = arr[i * 3 + 1] - fallSpeed * dt;
        if (y < -4) {
          y = 16 + Math.random() * 6;
          arr[i * 3] = (Math.random() - 0.5) * 32;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 32;
        }
        if (isSnowBiome) arr[i * 3] += Math.sin(performance.now() * 0.002 + i) * dt * 0.6;
        arr[i * 3 + 1] = y;
      }
      this.weatherGeo.attributes.position.needsUpdate = true;
      this.weatherPoints.position.set(px, py, pz);
    }
  }
}
