import * as THREE from 'three';
import { chunkUniforms } from './mesher.js';

const _skyDay = new THREE.Color(0x78a7ff);
const _skySunset = new THREE.Color(0xd96b38);
const _skyNight = new THREE.Color(0x090d1e);
const _skyRain = new THREE.Color(0x526174);
const _skyWater = new THREE.Color(0x1b468c);
const _sunDay = new THREE.Color(0xffffff);
const _sunWarm = new THREE.Color(0xffb57a);
const _sunNight = new THREE.Color(0x5269a6);
const _tmpSky = new THREE.Color();
const _tmpTint = new THREE.Color();

export class SkyWeatherSystem {
  constructor(scene, hemiLight, sunLight) {
    this.scene = scene;
    this.hemiLight = hemiLight;
    this.sunLight = sunLight;

    this.worldTime = 1800; // 0=dawn, 6000=noon, 12000=sunset, 18000=midnight
    this.weather = 'clear';
    this.lightningFlash = 0;
    this.fancyClouds = true;
    this.sunWorldPos = new THREE.Vector3();
    this.sunVisibility = 1.0;
    this.sunColor = new THREE.Color(0xffe0a3);

    this.skyRoot = new THREE.Group();
    this.scene.add(this.skyRoot);

    // Blocky Sun
    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = 8; sunCanvas.height = 8;
    const sctx = sunCanvas.getContext('2d');
    sctx.fillStyle = '#fff4a3'; sctx.fillRect(0, 0, 8, 8);
    sctx.fillStyle = '#ffffff'; sctx.fillRect(1, 1, 6, 6);
    const sunTex = new THREE.CanvasTexture(sunCanvas);
    sunTex.magFilter = THREE.NearestFilter; sunTex.generateMipmaps = false;

    this.sunMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({ map: sunTex, fog: false, side: THREE.DoubleSide })
    );
    this.skyRoot.add(this.sunMesh);

    // Blocky Moon
    const moonCanvas = document.createElement('canvas');
    moonCanvas.width = 8; moonCanvas.height = 8;
    const mctx = moonCanvas.getContext('2d');
    mctx.fillStyle = '#d1d5db'; mctx.fillRect(0, 0, 8, 8);
    mctx.fillStyle = '#9ca3af'; mctx.fillRect(2, 2, 2, 2); mctx.fillRect(5, 4, 2, 2);
    mctx.fillStyle = '#f3f4f6'; mctx.fillRect(1, 5, 2, 2);
    const moonTex = new THREE.CanvasTexture(moonCanvas);
    moonTex.magFilter = THREE.NearestFilter; moonTex.generateMipmaps = false;

    this.moonMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 11),
      new THREE.MeshBasicMaterial({ map: moonTex, fog: false, side: THREE.DoubleSide })
    );
    this.skyRoot.add(this.moonMesh);

    // Twinkling Starfield Dome
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.15 + Math.random() * 0.85);
      const r = 95;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xe6f0ff, size: 1.5, transparent: true, opacity: 0, fog: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.skyRoot.add(this.stars);

    // Classic Blocky MCPE Clouds (1 draw call, follows player seamlessly)
    this.cloudMat = new THREE.MeshBasicMaterial({ color: 0xf8fbff, transparent: true, opacity: 0.86 });
    this.clouds = this._buildClouds();
    this.scene.add(this.clouds);

    // Weather Particle System (Rain / Snow, pre-allocated zero-GC buffer!)
    this.weatherCount = 320;
    const wPos = new Float32Array(this.weatherCount * 3);
    for (let i = 0; i < this.weatherCount; i++) {
      wPos[i * 3] = (Math.random() - 0.5) * 32;
      wPos[i * 3 + 1] = Math.random() * 20;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    this.weatherMat = new THREE.PointsMaterial({ color: 0xaad2ff, size: 0.24, transparent: true, opacity: 0.72 });
    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.visible = false;
    this.scene.add(this.weatherPoints);
  }

  _buildClouds() {
    const positions = [], indices = [];
    let vOff = 0;
    const addBox = (cx, cz, sx, sz) => {
      const g = new THREE.BoxGeometry(sx, 2.2, sz);
      g.translate(cx, 0, cz);
      const pos = g.attributes.position.array;
      const idx = g.index.array;
      for (let i = 0; i < pos.length; i++) positions.push(pos[i]);
      for (let i = 0; i < idx.length; i++) indices.push(idx[i] + vOff);
      vOff += pos.length / 3;
      g.dispose();
    };
    for (let i = 0; i < 22; i++) {
      const cx = (((i * 37) % 160) - 80);
      const cz = (((i * 59) % 160) - 80);
      addBox(cx, cz, 8 + (i % 4) * 4, 6 + ((i + 1) % 3) * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    return new THREE.Mesh(geo, this.cloudMat);
  }

  update(dt, px, py, pz, { underwater = false, biome = 'plains', renderDist = 4, onThunder = null }) {
    // Keep sky dome centered on player in infinite world
    this.skyRoot.position.set(px, py, pz);

    // Sun & Moon orbit (0 = sunrise east, 6000 = noon overhead, 12000 = sunset west, 18000 = midnight)
    const angle = (this.worldTime / 24000) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = Math.cos(angle);
    const dist = 88;
    this.sunMesh.position.set(sunX * dist, sunY * dist, -12);
    this.sunMesh.lookAt(px, py, pz);
    this.moonMesh.position.set(-sunX * dist, -sunY * dist, 12);
    this.moonMesh.lookAt(px, py, pz);

    // Compute smooth Minecraft daylight factor (0.19 at midnight -> 1.0 at midday)
    const dayFactor = Math.max(0, Math.min(1, (sunY + 0.16) / 0.42));
    const sunsetFactor = Math.max(0, 1 - Math.abs(sunY) / 0.24);
    const isRain = this.weather === 'rain' || this.weather === 'thunder';

    // Thunder lightning flash
    if (this.weather === 'thunder') {
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
      } else if (Math.random() < dt * 0.08) {
        this.lightningFlash = 1.0;
        if (onThunder) onThunder();
      }
    } else {
      this.lightningFlash = 0;
    }

    // Sky color interpolation
    _tmpSky.copy(_skyNight).lerp(_skyDay, dayFactor);
    if (sunsetFactor > 0.01 && !isRain) {
      _tmpSky.lerp(_skySunset, sunsetFactor * 0.48);
    }
    if (isRain) {
      _tmpSky.lerp(_skyRain, 0.55 * Math.max(0.25, dayFactor));
    }
    if (this.lightningFlash > 0.1) {
      _tmpSky.lerp(_sunDay, this.lightningFlash * 0.65);
    }

    // Sunlight tint & sky brightness
    _tmpTint.copy(_sunNight).lerp(_sunDay, dayFactor);
    if (sunsetFactor > 0.01 && !isRain) _tmpTint.lerp(_sunWarm, sunsetFactor * 0.5);

    const skyBright = (0.20 + dayFactor * 0.80) * (isRain ? 0.78 : 1.0) + this.lightningFlash * 0.45;

    // Apply to Three.js scene & chunk shader uniforms
    if (underwater) {
      this.scene.background.copy(_skyWater);
      chunkUniforms.uFogColor.value.copy(_skyWater);
      chunkUniforms.uFogDensity.value = 0.095;
      this.scene.fog.color.copy(_skyWater);
      this.scene.fog.density = 0.095;
    } else {
      this.scene.background.copy(_tmpSky);
      chunkUniforms.uFogColor.value.copy(_tmpSky);
      const fogDens = Math.max(0.007, 0.036 / Math.max(2, renderDist)) * (isRain ? 1.35 : 1.0);
      chunkUniforms.uFogDensity.value = fogDens;
      this.scene.fog.color.copy(_tmpSky);
      this.scene.fog.density = fogDens;
    }

    chunkUniforms.uSkyBrightness.value = Math.min(1.15, skyBright);
    chunkUniforms.uSunTint.value.copy(_tmpTint);
    chunkUniforms.uSunDir.value.set(sunX, Math.max(0.12, sunY), -0.18).normalize();
    chunkUniforms.uSkyTopCol.value.copy(_tmpSky).multiplyScalar(0.76);
    chunkUniforms.uSkyHorizCol.value.copy(_tmpSky).lerp(_sunDay, 0.25);
    chunkUniforms.uRainAmount.value = isRain ? 1.0 : 0.0;

    this.sunWorldPos.set(px + sunX * dist, py + sunY * dist, pz - 12);
    this.sunVisibility = underwater ? 0 : Math.max(0, Math.min(1, sunY * 2.2)) * (isRain ? 0.15 : 1.0);
    this.sunColor.copy(_tmpTint);

    // Update dynamic entity lights (mobs & players!)
    this.hemiLight.intensity = 0.25 + dayFactor * 0.68;
    this.sunLight.intensity = 0.12 + dayFactor * 0.65;
    this.sunLight.position.set(px + sunX * 40, py + Math.max(12, sunY * 50), pz - 16);

    // Stars & Clouds
    this.starMat.opacity = isRain ? 0 : Math.max(0, (0.35 - dayFactor) * 2.6);
    this.clouds.visible = this.fancyClouds;
    if (this.fancyClouds) {
      const drift = (performance.now() * 0.0012) % 160;
      this.clouds.position.set(Math.floor(px / 32) * 32 + (drift % 32) - 16, 108, Math.floor(pz / 32) * 32);
      this.cloudMat.color.copy(_tmpSky).lerp(_sunDay, 0.65);
    }

    // Weather particles (Rain vs Snowfall in cold biomes!)
    const isSnowBiome = biome === 'snow' || biome === 'snow_mountains';
    this.weatherPoints.visible = isRain && !underwater && biome !== 'desert';
    if (this.weatherPoints.visible) {
      this.weatherMat.color.setHex(isSnowBiome ? 0xffffff : 0x93c5fd);
      this.weatherMat.size = isSnowBiome ? 0.34 : 0.20;
      const fallSpeed = isSnowBiome ? 3.2 : 16.5;
      const arr = this.weatherGeo.attributes.position.array;
      for (let i = 0; i < this.weatherCount; i++) {
        let y = arr[i * 3 + 1] - fallSpeed * dt;
        if (y < -4) {
          y = 14 + Math.random() * 6;
          arr[i * 3] = (Math.random() - 0.5) * 30;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 30;
        }
        if (isSnowBiome) arr[i * 3] += Math.sin(performance.now() * 0.002 + i) * dt * 0.6;
        arr[i * 3 + 1] = y;
      }
      this.weatherGeo.attributes.position.needsUpdate = true;
      this.weatherPoints.position.set(px, py, pz);
    }
  }
}
