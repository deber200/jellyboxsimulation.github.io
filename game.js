/* ============================================================================
 * JELLY BOX ULTRA: OVERDRIVE
 * Standalone Separated JS Engine (Three.js r128 + Web Audio + GLSL Shaders)
 * ============================================================================ */

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. CONFIG: FLAVORS, STAGES, GLOBAL STATE
  // --------------------------------------------------------------------------
  const FLAVORS = {
    strawberry: { name: 'Strawberry', color: 0xff2957, core: 0xff7b9c, spec: 0xffd1dc, caustic: [1.0, 0.2, 0.38] },
    lime:       { name: 'Lime',       color: 0x39e639, core: 0xa6ff4d, spec: 0xe6ffd1, caustic: [0.3, 0.95, 0.25] },
    blueraz:    { name: 'Blue Raz',   color: 0x00b4ff, core: 0x7ae6ff, spec: 0xd6f7ff, caustic: [0.05, 0.72, 1.0] },
    mango:      { name: 'Mango',      color: 0xff8c00, core: 0xffd04d, spec: 0xfff0c2, caustic: [1.0, 0.58, 0.08] },
    grape:      { name: 'Grape',      color: 0x9b30ff, core: 0xd580ff, spec: 0xf2d9ff, caustic: [0.68, 0.22, 1.0] },
    rainbow:    { name: 'Holographic',color: 0xff55cc, core: 0x66ffff, spec: 0xffffff, caustic: [0.9, 0.45, 1.0], animated: 'rainbow' },
    neon:       { name: 'Radioactive',color: 0xccff00, core: 0x00ffaa, spec: 0xffffff, caustic: [0.75, 1.0, 0.1], animated: 'neon' },
    matcha:     { name: 'Matcha',     color: 0x6abf69, core: 0xb7e4b6, spec: 0xf0fff0, caustic: [0.45, 0.82, 0.45] },
    galaxy:     { name: 'Galaxy',     color: 0x5b21b6, core: 0x38bdf8, spec: 0xf0abfc, caustic: [0.45, 0.25, 1.0], animated: 'galaxy' },
    magma:      { name: 'Lava Magma', color: 0xff3b00, core: 0xffcc00, spec: 0xffe6b3, caustic: [1.0, 0.32, 0.05], animated: 'magma' }
  };

  const STAGES = {
    cyber:  { bg: 0x060918, fog: 0x080d22, floor: [0.05, 0.07, 0.14], grid: [0.15, 0.75, 1.0], key: 0xffffff, fill: 0x38bdf8, rim: 0xf43f5e },
    studio: { bg: 0xdbe5f0, fog: 0xdbe5f0, floor: [0.85, 0.89, 0.94], grid: [0.55, 0.65, 0.78], key: 0xffffff, fill: 0xfff4e6, rim: 0x7dd3fc },
    sunset: { bg: 0x1e0b24, fog: 0x2a102d, floor: [0.14, 0.07, 0.14], grid: [1.0, 0.52, 0.24], key: 0xffe0b2, fill: 0xff7043, rim: 0xf472b6 },
    void:   { bg: 0x020206, fog: 0x020206, floor: [0.02, 0.02, 0.04], grid: [0.68, 0.25, 1.0], key: 0xe2e8f0, fill: 0xa855f7, rim: 0x22d3ee }
  };

  const STATE = {
    mode: 'sandbox', // sandbox | arcade | freeman
    tool: 'grab',
    flavor: 'strawberry',
    mold: 'cube',
    inclusion: 'bubbles',
    thermal: 'normal',
    stage: 'cyber',
    stiffness: 0.34,
    bounce: 0.82,
    gravity: -22,
    zeroG: false,
    slowMo: false,
    photoCam: false,
    muted: false,
    pressActive: false,
    pressHeight: 11.0,
    obliteratedTotal: 0,
    // Arcade
    wave: 1,
    score: 0,
    highScore: parseInt(localStorage.getItem('jbu_highscore') || '0', 10),
    combo: 0,
    comboTimer: 0,
    overdrive: 0,
    hitStop: 0,
    shake: 0,
    clockTime: 0
  };

  const ARENA_RADIUS = 13.5;

  // --------------------------------------------------------------------------
  // 2. PROCEDURAL WEB AUDIO SYNTHESIZER
  // --------------------------------------------------------------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.beamOsc = null;
      this.beamGain = null;
      this.windGain = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }

    tone(freq1, freq2, dur, type = 'sine', vol = 0.14) {
      if (STATE.muted) return;
      this.init();
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq1, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    noise(dur = 0.25, vol = 0.16, filterFreq = 900) {
      if (STATE.muted) return;
      this.init();
      if (!this.ctx) return;
      const sr = this.ctx.sampleRate;
      const len = Math.floor(sr * dur);
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      src.connect(flt);
      flt.connect(g);
      g.connect(this.ctx.destination);
      src.start();
    }

    squish(intensity = 0.6) {
      const f = 140 + Math.min(1, intensity) * 260;
      this.tone(f, f * 0.48, 0.16, 'triangle', 0.07 + intensity * 0.07);
    }

    obliterate() {
      this.tone(620, 45, 0.48, 'sawtooth', 0.2);
      this.tone(180, 32, 0.55, 'sine', 0.24);
      this.noise(0.42, 0.24, 1400);
    }

    zap() {
      this.tone(1600, 180, 0.13, 'sawtooth', 0.12);
      this.noise(0.1, 0.12, 2600);
    }

    bassDrop() {
      this.tone(150, 28, 0.75, 'sine', 0.34);
      this.tone(90, 24, 0.65, 'triangle', 0.2);
    }

    punch(heavy = false) {
      this.tone(heavy ? 210 : 320, 52, heavy ? 0.22 : 0.12, 'triangle', heavy ? 0.24 : 0.16);
      this.noise(heavy ? 0.16 : 0.08, heavy ? 0.2 : 0.12, 700);
    }

    cryo() {
      this.tone(1800, 2600, 0.16, 'sine', 0.08);
    }

    blink() {
      this.tone(950, 2200, 0.11, 'sine', 0.14);
      this.tone(320, 90, 0.14, 'triangle', 0.12);
    }

    setBeamActive(on) {
      if (STATE.muted) on = false;
      if (on) {
        this.init();
        if (!this.ctx || this.beamOsc) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 115;
        g.gain.value = 0.09;
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start();
        this.beamOsc = osc;
        this.beamGain = g;
      } else if (this.beamOsc) {
        try {
          this.beamOsc.stop();
          this.beamOsc.disconnect();
          this.beamGain.disconnect();
        } catch (e) {}
        this.beamOsc = null;
        this.beamGain = null;
      }
    }
  }

  const audio = new SoundEngine();

  // --------------------------------------------------------------------------
  // 3. THREE.JS SCENE, CAMERA, RENDERER, STUDIO ENVIRONMENT
  // --------------------------------------------------------------------------
  const canvas = document.getElementById('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STAGES.cyber.bg);
  scene.fog = new THREE.FogExp2(STAGES.cyber.fog, 0.017);

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 180);

  // Studio PMREM reflection map (softboxes for glossy gelatin highlights)
  function buildStudioEnvMap() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1224);
    const panelGeo = new THREE.PlaneGeometry(14, 7);
    const panels = [
      { pos: [0, 12, 0], rot: [Math.PI / 2, 0, 0], color: 0xffffff },
      { pos: [14, 7, 6], rot: [0, -Math.PI / 2, 0], color: 0xbae6fd },
      { pos: [-14, 6, -6], rot: [0, Math.PI / 2, 0], color: 0xfbcfe8 },
      { pos: [0, 6, -15], rot: [0, 0, 0], color: 0xfef3c7 }
    ];
    for (const p of panels) {
      const m = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide }));
      m.position.set(p.pos[0], p.pos[1], p.pos[2]);
      m.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      envScene.add(m);
    }
    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  }
  const studioEnvMap = buildStudioEnvMap();
  scene.environment = studioEnvMap;

  // Lights
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
  keyLight.position.set(10, 18, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 50;
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 16;
  keyLight.shadow.camera.bottom = -16;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
  fillLight.position.set(-12, 8, -8);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xf43f5e, 0.55);
  rimLight.position.set(0, 9, -15);
  scene.add(rimLight);

  // Orbit Camera Controller (Zero external OrbitControls dependency!)
  const camOrbit = {
    yaw: 0.42,
    pitch: 0.38,
    distance: 13.5,
    target: new THREE.Vector3(0, 1.7, 0),
    dragging: false,
    lastX: 0,
    lastY: 0
  };

  function updateOrbitCamera() {
    if (STATE.mode === 'freeman' && !STATE.photoCam) return;
    camOrbit.pitch = Math.max(0.08, Math.min(1.42, camOrbit.pitch));
    camOrbit.distance = Math.max(4.5, Math.min(28, camOrbit.distance));
    const sx = Math.sin(camOrbit.yaw) * Math.cos(camOrbit.pitch);
    const sy = Math.sin(camOrbit.pitch);
    const sz = Math.cos(camOrbit.yaw) * Math.cos(camOrbit.pitch);
    camera.position.set(
      camOrbit.target.x + sx * camOrbit.distance,
      camOrbit.target.y + sy * camOrbit.distance,
      camOrbit.target.z + sz * camOrbit.distance
    );
    if (STATE.shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * STATE.shake;
      camera.position.y += (Math.random() - 0.5) * STATE.shake;
      camera.position.z += (Math.random() - 0.5) * STATE.shake;
    }
    camera.lookAt(camOrbit.target);
  }

  // --------------------------------------------------------------------------
  // 4. REAL-TIME GLSL CAUSTIC FLOOR SHADER + 3D FUTURISTIC ARENA
  // --------------------------------------------------------------------------
  const MAX_CAUSTICS = 8;
  const causticPositions = [];
  const causticColors = [];
  for (let i = 0; i < MAX_CAUSTICS; i++) {
    causticPositions.push(new THREE.Vector3(999, 999, 999));
    causticColors.push(new THREE.Vector3(1, 0.2, 0.4));
  }

  const causticUniforms = {
    uTime: { value: 0 },
    uFloorColor: { value: new THREE.Vector3(...STAGES.cyber.floor) },
    uGridColor: { value: new THREE.Vector3(...STAGES.cyber.grid) },
    uJellyPos: { value: causticPositions },
    uJellyCol: { value: causticColors },
    uShockOrigin: { value: new THREE.Vector3(0, 0, 0) },
    uShockRadius: { value: -10.0 },
    uShockStrength: { value: 0.0 },
    uScorchPos: { value: new THREE.Vector3(999, 0, 999) },
    uScorchHeat: { value: 0.0 },
    uHolePos: { value: new THREE.Vector3(999, 0, 999) },
    uHolePower: { value: 0.0 }
  };

  const floorMat = new THREE.ShaderMaterial({
    uniforms: causticUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uFloorColor;
      uniform vec3 uGridColor;
      uniform vec3 uJellyPos[8];
      uniform vec3 uJellyCol[8];
      uniform vec3 uShockOrigin;
      uniform float uShockRadius;
      uniform float uShockStrength;
      uniform vec3 uScorchPos;
      uniform float uScorchHeat;
      uniform vec3 uHolePos;
      uniform float uHolePower;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float waveCaustic(vec2 uv, float t) {
        float w1 = sin(uv.x * 5.2 + t * 2.1) * cos(uv.y * 4.8 - t * 1.7);
        float w2 = sin((uv.x + uv.y) * 4.0 - t * 2.5);
        return pow(clamp(0.5 + 0.5 * (w1 * 0.65 + w2 * 0.35), 0.0, 1.0), 3.0);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float distFromCenter = length(p);

        // Base studio/cyber floor with subtle radial falloff
        vec3 col = uFloorColor * (1.15 - smoothstep(4.0, 26.0, distFromCenter) * 0.55);

        // Clean sci-fi grid lines
        vec2 g = abs(fract(p * 0.5 - 0.5) - 0.5);
        float line = 1.0 - smoothstep(0.0, 0.028, min(g.x, g.y));
        col += uGridColor * line * 0.16 * (1.0 - smoothstep(10.0, 24.0, distFromCenter));

        // Arena containment ring
        float ring = exp(-pow(abs(distFromCenter - 13.4) * 3.5, 2.0));
        col += uGridColor * ring * (0.75 + 0.25 * sin(uTime * 3.0));

        // Refracted jelly caustics + soft contact shadows
        for (int i = 0; i < 8; i++) {
          vec3 jp = uJellyPos[i];
          if (jp.y < 100.0) {
            float d = length(p - jp.xz);
            float hFactor = clamp(1.0 - jp.y * 0.09, 0.15, 1.0);
            float shadow = exp(-d * d * 0.32) * 0.48 * hFactor;
            col *= (1.0 - shadow);

            float cRing = exp(-pow(d - 0.85, 2.0) * 0.65) + exp(-d * d * 0.45) * 0.55;
            float shimmer = 0.55 + 0.9 * waveCaustic(p - jp.xz, uTime);
            col += uJellyCol[i] * cRing * shimmer * 0.52 * hFactor;
          }
        }

        // Shockwave ring
        if (uShockStrength > 0.01) {
          float sd = length(p - uShockOrigin.xz);
          float sw = exp(-pow(abs(sd - uShockRadius) * 2.2, 2.0)) * uShockStrength;
          col += vec3(0.45, 0.85, 1.0) * sw * 1.4;
        }

        // Star Beam molten scorch trail
        if (uScorchHeat > 0.01) {
          float bd = length(p - uScorchPos.xz);
          float sc = exp(-bd * bd * 0.55) * uScorchHeat;
          col += mix(vec3(1.0, 0.35, 0.1), vec3(1.0, 0.92, 0.55), sc) * sc * 1.4;
        }

        // Black hole gravity glow
        if (uHolePower > 0.01) {
          float hd = length(p - uHolePos.xz);
          float hRing = exp(-pow(abs(hd - 2.2) * 1.8, 2.0)) * uHolePower;
          col += vec3(0.75, 0.25, 1.0) * hRing * 1.3;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(36, 72), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Invisible shadow catcher plane slightly above floor for real Three.js shadows
  const shadowPlane = new THREE.Mesh(
    new THREE.CircleGeometry(36, 48),
    new THREE.ShadowMaterial({ opacity: 0.32 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.005;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);

  // Futuristic 3D Arena Pylons & Sky Halo Ring
  const pylonMeshes = [];
  const pylonGeo = new THREE.CylinderGeometry(0.28, 0.45, 6.5, 8);
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.22 });
  const pylonRingGeo = new THREE.TorusGeometry(0.55, 0.06, 10, 24);
  const pylonRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const g = new THREE.Group();
    g.position.set(Math.cos(ang) * (ARENA_RADIUS + 0.5), 0, Math.sin(ang) * (ARENA_RADIUS + 0.5));
    const col = new THREE.Mesh(pylonGeo, pylonMat);
    col.position.y = 3.25;
    col.castShadow = true;
    g.add(col);
    const ring = new THREE.Mesh(pylonRingGeo, pylonRingMat);
    ring.position.y = 5.4;
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    g.userData.ring = ring;
    scene.add(g);
    pylonMeshes.push(g);
  }

  // Elevated Holographic Sky Halo Ring
  const skyHalo = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.4, 0.08, 12, 72),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
  );
  skyHalo.rotation.x = Math.PI / 2;
  skyHalo.position.y = 6.2;
  scene.add(skyHalo);

  // Tactical 3D Floor Targeting Reticle
  const floorReticleMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const floorReticle = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.85, 32), floorReticleMat);
  floorReticle.rotation.x = -Math.PI / 2;
  floorReticle.position.y = 0.04;
  floorReticle.visible = false;
  scene.add(floorReticle);

  // Expanding Supernova Dome
  const supernovaMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0, wireframe: true });
  const supernovaDome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), supernovaMat);
  supernovaDome.visible = false;
  scene.add(supernovaDome);
  let supernovaTimer = 0;

  // Ambient Light Motes
  const moteCount = 90;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const r = 4 + Math.random() * 14;
    const a = Math.random() * Math.PI * 2;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 0.8 + Math.random() * 10;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.14, transparent: true, opacity: 0.55 })
  );
  scene.add(motes);

  // --------------------------------------------------------------------------
  // 5. INSTANCED PARTICLE & JELLY CHUNK DEBRIS ENGINE
  // --------------------------------------------------------------------------
  const MAX_PARTICLES = 500;
  const particles = [];
  const pGeo = new THREE.IcosahedronGeometry(0.16, 1);
  const pMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88
  });
  const particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
  particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(particleMesh);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Vector3(),
      rvel: new THREE.Vector3(),
      scale: 1,
      life: 0,
      maxLife: 1,
      gravity: -20,
      bounce: 0.55,
      color: new THREE.Color(0xffffff)
    });
    dummy.scale.set(0, 0, 0);
    dummy.updateMatrix();
    particleMesh.setMatrixAt(i, dummy.matrix);
    particleMesh.setColorAt(i, tmpColor);
  }

  let particleCursor = 0;
  function spawnParticle(pos, vel, colorHex, scale = 1, maxLife = 1.6, gravity = -20, bounce = 0.58) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    p.rvel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    p.scale = scale;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.bounce = bounce;
    p.color.setHex(colorHex);
    particleMesh.setColorAt(particleCursor === 0 ? MAX_PARTICLES - 1 : particleCursor - 1, p.color);
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
  }

  function emitParticles(pos, count, colorHex, speed = 8, scale = 1, life = 1.4, gravity = -20) {
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.15, Math.random() - 0.5).normalize();
      dir.multiplyScalar(speed * (0.4 + Math.random() * 0.9));
      spawnParticle(pos, dir, colorHex, scale * (0.55 + Math.random() * 0.9), life * (0.7 + Math.random() * 0.6), gravity);
    }
  }

  function updateParticles(dt) {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        particleMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.12) {
        p.pos.y = 0.12;
        p.vel.y = Math.abs(p.vel.y) * p.bounce;
        p.vel.x *= 0.84;
        p.vel.z *= 0.84;
      }
      p.rot.addScaledVector(p.rvel, dt);
      const fade = Math.min(1, p.life / (p.maxLife * 0.35));
      dummy.position.copy(p.pos);
      dummy.rotation.set(p.rot.x, p.rot.y, p.rot.z);
      dummy.scale.setScalar(p.scale * fade);
      dummy.updateMatrix();
      particleMesh.setMatrixAt(i, dummy.matrix);
    }
    particleMesh.instanceMatrix.needsUpdate = true;
  }

  // --------------------------------------------------------------------------
  // 6. CLASSIC PHOTOREALISTIC SOFT-BODY JELLY ENGINE (4x4x4 LATTICE + SHAPE MATCHING)
  // --------------------------------------------------------------------------
  const jellies = [];

  function evaluateMoldPoint(mold, u, v, w, size) {
    // u, v, w in [-1, 1]
    const half = size * 0.5;
    if (mold === 'pudding') {
      const taper = 1.0 - (v + 1) * 0.17;
      const ang = Math.atan2(w, u);
      const r = Math.sqrt(u * u + w * w);
      const flute = 1.0 + 0.06 * Math.cos(ang * 10.0) * Math.min(1, r);
      const cap = Math.min(1.0, Math.sqrt(u * u + w * w));
      const x = u * taper * flute * half * (0.94 + 0.06 * cap);
      const z = w * taper * flute * half * (0.94 + 0.06 * cap);
      const y = v * half * 0.88;
      return new THREE.Vector3(x, y, z);
    }
    if (mold === 'tower') {
      return new THREE.Vector3(u * half * 0.72, v * half * 1.55, w * half * 0.72);
    }
    if (mold === 'star') {
      const ang = Math.atan2(w, u);
      const starScale = 0.78 + 0.32 * Math.cos(ang * 5.0);
      return new THREE.Vector3(u * starScale * half * 1.05, v * half * 0.82, w * starScale * half * 1.05);
    }
    // Classic rounded beveled cube
    const len = Math.sqrt(u * u + v * v + w * w);
    const bevel = len > 0.001 ? Math.min(1.0, 1.24 / Math.pow(Math.pow(Math.abs(u), 5) + Math.pow(Math.abs(v), 5) + Math.pow(Math.abs(w), 5) + 0.0001, 0.2)) : 1.0;
    const smooth = 0.72 + 0.28 * Math.min(1.0, bevel);
    return new THREE.Vector3(u * half * smooth, v * half * smooth, w * half * smooth);
  }

  class JellyEntity {
    constructor(opts = {}) {
      this.size = opts.size || 2.3;
      this.flavorKey = opts.flavor || STATE.flavor;
      this.mold = opts.mold || STATE.mold;
      this.inclusion = opts.inclusion || STATE.inclusion;
      this.isBoss = !!opts.isBoss;
      this.maxHp = this.isBoss ? 520 : 100;
      this.hp = this.maxHp;
      this.heat = 0;
      this.frozen = 0;
      this.dead = false;
      this.carried = false;

      const startPos = opts.position ? opts.position.clone() : new THREE.Vector3(0, 3.2, 0);

      // 4x4x4 = 64 soft-body nodes
      this.nodes = [];
      this.restOffsets = [];
      for (let ix = 0; ix < 4; ix++) {
        for (let iy = 0; iy < 4; iy++) {
          for (let iz = 0; iz < 4; iz++) {
            const u = (ix / 3) * 2 - 1;
            const v = (iy / 3) * 2 - 1;
            const w = (iz / 3) * 2 - 1;
            const off = evaluateMoldPoint(this.mold, u, v, w, this.size);
            this.restOffsets.push(off.clone());
            this.nodes.push({
              pos: startPos.clone().add(off),
              vel: new THREE.Vector3(),
              u, v, w
            });
          }
        }
      }

      // Structural + Shear springs
      this.springs = [];
      const idx = (x, y, z) => x * 16 + y * 4 + z;
      for (let x = 0; x < 4; x++) {
        for (let y = 0; y < 4; y++) {
          for (let z = 0; z < 4; z++) {
            const a = idx(x, y, z);
            const dirs = [
              [1, 0, 0], [0, 1, 0], [0, 0, 1],
              [1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]
            ];
            for (const [dx, dy, dz] of dirs) {
              const nx = x + dx, ny = y + dy, nz = z + dz;
              if (nx >= 0 && nx < 4 && ny >= 0 && ny < 4 && nz >= 0 && nz < 4) {
                const b = idx(nx, ny, nz);
                const restLen = this.restOffsets[a].distanceTo(this.restOffsets[b]);
                this.springs.push([a, b, restLen]);
              }
            }
          }
        }
      }

      // Build Outer Translucent Mold Mesh (12x12x12 box mapped into the 4x4x4 lattice via trilinear interpolation)
      const segs = 10;
      this.geo = new THREE.BoxGeometry(2, 2, 2, segs, segs, segs);
      const posAttr = this.geo.attributes.position;
      this.vertParams = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        // Normalize [-1, 1] -> [0, 3] lattice coords
        this.vertParams[i * 3] = (posAttr.getX(i) * 0.5 + 0.5) * 3;
        this.vertParams[i * 3 + 1] = (posAttr.getY(i) * 0.5 + 0.5) * 3;
        this.vertParams[i * 3 + 2] = (posAttr.getZ(i) * 0.5 + 0.5) * 3;
      }

      const fl = FLAVORS[this.flavorKey] || FLAVORS.strawberry;
      this.outerMat = new THREE.MeshPhysicalMaterial({
        color: fl.color,
        emissive: fl.core,
        emissiveIntensity: 0.14,
        roughness: 0.08,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transmission: 0.62,
        ior: 1.38,
        transparent: true,
        opacity: 0.86,
        envMap: studioEnvMap,
        envMapIntensity: 1.4
      });

      this.mesh = new THREE.Mesh(this.geo, this.outerMat);
      this.mesh.castShadow = true;
      this.mesh.receiveShadow = true;
      scene.add(this.mesh);

      // Inner Subsurface Glow Core
      this.coreGeo = new THREE.SphereGeometry(this.size * 0.34, 16, 16);
      this.coreMat = new THREE.MeshBasicMaterial({
        color: fl.core,
        transparent: true,
        opacity: 0.32,
        depthWrite: false
      });
      this.coreMesh = new THREE.Mesh(this.coreGeo, this.coreMat);
      scene.add(this.coreMesh);

      // Caramel Crown for Pudding Mold
      this.caramelMesh = null;
      if (this.mold === 'pudding') {
        const cGeo = new THREE.CylinderGeometry(this.size * 0.34, this.size * 0.42, this.size * 0.16, 20);
        const cMat = new THREE.MeshPhysicalMaterial({
          color: 0x5c1f06,
          roughness: 0.08,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.92
        });
        this.caramelMesh = new THREE.Mesh(cGeo, cMat);
        scene.add(this.caramelMesh);
      }

      // Boss Golden Crown Halo
      this.bossCrown = null;
      if (this.isBoss) {
        const crownGroup = new THREE.Group();
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(this.size * 0.44, 0.12, 12, 32),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.7, metalness: 0.9, roughness: 0.15 })
        );
        ring.rotation.x = Math.PI / 2;
        crownGroup.add(ring);
        for (let k = 0; k < 6; k++) {
          const spike = new THREE.Mesh(
            new THREE.ConeGeometry(0.18, 0.58, 5),
            new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.5, metalness: 0.85, roughness: 0.2 })
          );
          const a = (k / 6) * Math.PI * 2;
          spike.position.set(Math.cos(a) * this.size * 0.44, 0.28, Math.sin(a) * this.size * 0.44);
          crownGroup.add(spike);
        }
        scene.add(crownGroup);
        this.bossCrown = crownGroup;
      }

      // Suspended Deforming 3D Inclusions
      this.inclusions = [];
      this.buildInclusions();

      this.center = startPos.clone();
      this.velocity = new THREE.Vector3();
      this.deformMesh();
    }

    buildInclusions() {
      if (this.incMesh) {
        scene.remove(this.incMesh);
        this.incMesh.geometry.dispose();
        this.incMesh.material.dispose();
      }
      this.inclusions = [];
      const count = this.inclusion === 'glitter' ? 38 : 22;
      let geo, mat;
      if (this.inclusion === 'boba') {
        geo = new THREE.SphereGeometry(0.15, 10, 10);
        mat = new THREE.MeshStandardMaterial({ color: 0x1a0b05, roughness: 0.15, metalness: 0.1 });
      } else if (this.inclusion === 'gold') {
        geo = new THREE.OctahedronGeometry(0.11, 0);
        mat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.95, roughness: 0.12 });
      } else if (this.inclusion === 'glitter') {
        geo = new THREE.TetrahedronGeometry(0.08, 0);
        mat = new THREE.MeshBasicMaterial({ color: 0xf0abfc });
      } else if (this.inclusion === 'fruit') {
        geo = new THREE.DodecahedronGeometry(0.15, 0);
        mat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.35 });
      } else {
        geo = new THREE.SphereGeometry(0.09, 8, 8);
        mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.55 });
      }
      this.incMesh = new THREE.InstancedMesh(geo, mat, count);
      for (let i = 0; i < count; i++) {
        this.inclusions.push({
          gx: 0.45 + Math.random() * 2.1,
          gy: 0.45 + Math.random() * 2.1,
          gz: 0.45 + Math.random() * 2.1,
          scale: 0.55 + Math.random() * 0.95,
          rot: Math.random() * 6.28
        });
      }
      scene.add(this.incMesh);
    }

    sampleLattice(gx, gy, gz, out) {
      const x0 = Math.min(2, Math.max(0, Math.floor(gx)));
      const y0 = Math.min(2, Math.max(0, Math.floor(gy)));
      const z0 = Math.min(2, Math.max(0, Math.floor(gz)));
      const fx = gx - x0;
      const fy = gy - y0;
      const fz = gz - z0;
      const n = this.nodes;
      const idx = (x, y, z) => x * 16 + y * 4 + z;

      const c000 = n[idx(x0, y0, z0)].pos;
      const c100 = n[idx(x0 + 1, y0, z0)].pos;
      const c010 = n[idx(x0, y0 + 1, z0)].pos;
      const c110 = n[idx(x0 + 1, y0 + 1, z0)].pos;
      const c001 = n[idx(x0, y0, z0 + 1)].pos;
      const c101 = n[idx(x0 + 1, y0, z0 + 1)].pos;
      const c011 = n[idx(x0, y0 + 1, z0 + 1)].pos;
      const c111 = n[idx(x0 + 1, y0 + 1, z0 + 1)].pos;

      const w000 = (1 - fx) * (1 - fy) * (1 - fz);
      const w100 = fx * (1 - fy) * (1 - fz);
      const w010 = (1 - fx) * fy * (1 - fz);
      const w110 = fx * fy * (1 - fz);
      const w001 = (1 - fx) * (1 - fy) * fz;
      const w101 = fx * (1 - fy) * fz;
      const w011 = (1 - fx) * fy * fz;
      const w111 = fx * fy * fz;

      out.set(
        c000.x * w000 + c100.x * w100 + c010.x * w010 + c110.x * w110 + c001.x * w001 + c101.x * w101 + c011.x * w011 + c111.x * w111,
        c000.y * w000 + c100.y * w100 + c010.y * w010 + c110.y * w110 + c001.y * w001 + c101.y * w101 + c011.y * w011 + c111.y * w111,
        c000.z * w000 + c100.z * w100 + c010.z * w010 + c110.z * w110 + c001.z * w001 + c101.z * w101 + c011.z * w011 + c111.z * w111
      );
      return out;
    }

    applyImpulse(vec, radius = 999, origin = null) {
      for (const node of this.nodes) {
        if (!origin) {
          node.vel.add(vec);
        } else {
          const d = node.pos.distanceTo(origin);
          if (d < radius) {
            const w = 1 - d / radius;
            node.vel.addScaledVector(vec, w);
          }
        }
      }
    }

    applyDamage(amount, hitPoint = null, labelColor = '#fbbf24') {
      if (this.dead) return;
      this.hp -= amount;
      if (hitPoint && amount >= 6) {
        showFloatingPopup(hitPoint, Math.round(amount), labelColor);
      }
      if (STATE.mode === 'arcade') {
        STATE.overdrive = Math.min(100, STATE.overdrive + amount * 0.22);
      }
      if (this.hp <= 0) {
        obliterateJelly(this);
      }
    }

    stepPhysics(dt) {
      const thermal = this.frozen > 0 ? 'cryo' : STATE.thermal;
      let grav = STATE.zeroG ? 0 : STATE.gravity;
      let stiff = STATE.stiffness;
      let damp = 0.992 - (1 - STATE.bounce) * 0.032;

      if (thermal === 'cryo') { stiff = 0.78; damp = 0.94; }
      else if (thermal === 'melt') { stiff = 0.07; damp = 0.96; }
      else if (thermal === 'flubber') { stiff = 0.44; damp = 0.998; }

      if (this.frozen > 0) this.frozen = Math.max(0, this.frozen - dt * 0.35);

      // Center of mass & velocity
      this.center.set(0, 0, 0);
      this.velocity.set(0, 0, 0);
      for (let i = 0; i < 64; i++) {
        const n = this.nodes[i];
        this.center.add(n.pos);
        this.velocity.add(n.vel);
      }
      this.center.multiplyScalar(1 / 64);
      this.velocity.multiplyScalar(1 / 64);

      // Integrate gravity + heat vibration
      const heatJitter = this.heat > 0.05 ? this.heat * 8.5 : 0;
      for (let i = 0; i < 64; i++) {
        const n = this.nodes[i];
        if (!this.carried) n.vel.y += grav * dt;
        if (heatJitter > 0) {
          n.vel.x += (Math.random() - 0.5) * heatJitter * dt * 60;
          n.vel.y += (Math.random() - 0.5) * heatJitter * dt * 60;
          n.vel.z += (Math.random() - 0.5) * heatJitter * dt * 60;
        }
        n.vel.multiplyScalar(Math.pow(damp, dt * 60));
        n.pos.addScaledVector(n.vel, dt);
      }

      // Spring constraints
      const springK = stiff * 42 * dt;
      const diff = new THREE.Vector3();
      for (let s = 0; s < this.springs.length; s++) {
        const [ia, ib, rest] = this.springs[s];
        const na = this.nodes[ia];
        const nb = this.nodes[ib];
        diff.subVectors(nb.pos, na.pos);
        const len = diff.length();
        if (len > 0.0001) {
          const corr = ((len - rest) / len) * Math.min(0.45, springK);
          diff.multiplyScalar(corr);
          na.pos.add(diff);
          nb.pos.sub(diff);
          na.vel.addScaledVector(diff, 14);
          nb.vel.addScaledVector(diff, -14);
        }
      }

      // Rotational Shape Matching (3x3 covariance + polar decomposition approximation)
      let a00 = 0, a01 = 0, a02 = 0;
      let a10 = 0, a11 = 0, a12 = 0;
      let a20 = 0, a21 = 0, a22 = 0;
      for (let i = 0; i < 64; i++) {
        const px = this.nodes[i].pos.x - this.center.x;
        const py = this.nodes[i].pos.y - this.center.y;
        const pz = this.nodes[i].pos.z - this.center.z;
        const q = this.restOffsets[i];
        a00 += px * q.x; a01 += px * q.y; a02 += px * q.z;
        a10 += py * q.x; a11 += py * q.y; a12 += py * q.z;
        a20 += pz * q.x; a21 += pz * q.y; a22 += pz * q.z;
      }

      // Orthonormalize columns via Gram-Schmidt (fast explosion-proof rotation extraction)
      const c0 = new THREE.Vector3(a00, a10, a20);
      const c1 = new THREE.Vector3(a01, a11, a21);
      const c2 = new THREE.Vector3(a02, a12, a22);
      if (c0.lengthSq() < 1e-6) c0.set(1, 0, 0); else c0.normalize();
      c1.addScaledVector(c0, -c1.dot(c0));
      if (c1.lengthSq() < 1e-6) c1.set(0, 1, 0); else c1.normalize();
      c2.crossVectors(c0, c1).normalize();

      const matchAlpha = Math.min(0.55, stiff * 0.95);
      for (let i = 0; i < 64; i++) {
        const q = this.restOffsets[i];
        const gx = this.center.x + c0.x * q.x + c1.x * q.y + c2.x * q.z;
        const gy = this.center.y + c0.y * q.x + c1.y * q.y + c2.y * q.z;
        const gz = this.center.z + c0.z * q.x + c1.z * q.y + c2.z * q.z;
        const n = this.nodes[i];
        const dx = (gx - n.pos.x) * matchAlpha;
        const dy = (gy - n.pos.y) * matchAlpha;
        const dz = (gz - n.pos.z) * matchAlpha;
        n.pos.x += dx; n.pos.y += dy; n.pos.z += dz;
        n.vel.x += dx / Math.max(0.008, dt) * 0.22;
        n.vel.y += dy / Math.max(0.008, dt) * 0.22;
        n.vel.z += dz / Math.max(0.008, dt) * 0.22;
      }

      // Floor, Arena Wall & Hydraulic Press collisions
      let floorImpact = 0;
      const pressBottom = STATE.pressHeight - 0.55;
      for (let i = 0; i < 64; i++) {
        const n = this.nodes[i];
        // Floor
        if (n.pos.y < 0.05) {
          if (n.vel.y < -2.2) floorImpact = Math.max(floorImpact, -n.vel.y);
          n.pos.y = 0.05;
          n.vel.y = Math.abs(n.vel.y) * (thermal === 'flubber' ? 0.96 : 0.48 * STATE.bounce);
          n.vel.x *= 0.88;
          n.vel.z *= 0.88;
        }
        // Ceiling
        if (n.pos.y > 16.5) {
          n.pos.y = 16.5;
          n.vel.y = -Math.abs(n.vel.y) * 0.5;
        }
        // Circular arena wall
        const r = Math.hypot(n.pos.x, n.pos.z);
        if (r > ARENA_RADIUS - 0.3) {
          const s = (ARENA_RADIUS - 0.3) / r;
          n.pos.x *= s;
          n.pos.z *= s;
          n.vel.x *= -0.65;
          n.vel.z *= -0.65;
        }
        // Hydraulic press platen
        if (STATE.pressHeight < 10.5 && Math.hypot(n.pos.x, n.pos.z) < 3.6 && n.pos.y > pressBottom) {
          n.pos.y = pressBottom;
          if (n.vel.y > 0) n.vel.y = -0.5;
          // Volume-preserving squish outward
          const rad = Math.hypot(n.pos.x - this.center.x, n.pos.z - this.center.z) + 0.05;
          n.vel.x += ((n.pos.x - this.center.x) / rad) * 3.5 * dt;
          n.vel.z += ((n.pos.z - this.center.z) / rad) * 3.5 * dt;
        }
      }

      if (floorImpact > 4.5 && Math.random() < 0.35) {
        audio.squish(Math.min(1, floorImpact / 16));
      }

      // Cool down heat slowly
      this.heat = Math.max(0, this.heat - dt * 0.55);
      this.updateVisuals();
      this.deformMesh();
    }

    updateVisuals() {
      const fl = FLAVORS[this.flavorKey] || FLAVORS.strawberry;
      const t = STATE.clockTime;
      if (this.frozen > 0.05 || STATE.thermal === 'cryo') {
        this.outerMat.color.setHex(0x7dd3fc);
        this.outerMat.emissive.setHex(0x38bdf8);
        this.outerMat.emissiveIntensity = 0.35;
        this.outerMat.roughness = 0.22;
      } else if (fl.animated === 'rainbow') {
        this.outerMat.color.setHSL((t * 0.25) % 1, 0.95, 0.55);
        this.outerMat.emissive.setHSL((t * 0.25 + 0.3) % 1, 1.0, 0.5);
        this.outerMat.emissiveIntensity = 0.22;
      } else if (fl.animated === 'neon') {
        this.outerMat.color.setHex(0xccff00);
        this.outerMat.emissive.setHex(0x00ffaa);
        this.outerMat.emissiveIntensity = 0.38 + 0.15 * Math.sin(t * 7);
      } else if (fl.animated === 'galaxy') {
        this.outerMat.color.setHSL(0.72 + 0.08 * Math.sin(t * 1.4), 0.85, 0.42);
        this.outerMat.emissive.setHex(0x38bdf8);
        this.outerMat.emissiveIntensity = 0.32;
      } else if (fl.animated === 'magma') {
        this.outerMat.color.setHex(0xff3300);
        this.outerMat.emissive.setHex(0xffaa00);
        this.outerMat.emissiveIntensity = 0.45 + 0.2 * Math.sin(t * 9);
      } else {
        this.outerMat.color.setHex(fl.color);
        this.outerMat.emissive.setHex(fl.core);
        this.outerMat.emissiveIntensity = 0.14;
        this.outerMat.roughness = 0.08;
      }

      // Incandescent Star Beam Superheat Overload
      if (this.heat > 0.05) {
        this.outerMat.emissive.lerp(new THREE.Color(0xfffbeb), Math.min(1, this.heat));
        this.outerMat.emissiveIntensity = 0.25 + this.heat * 2.4;
      }
    }

    deformMesh() {
      const posAttr = this.geo.attributes.position;
      const vp = this.vertParams;
      const tmp = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i++) {
        this.sampleLattice(vp[i * 3], vp[i * 3 + 1], vp[i * 3 + 2], tmp);
        posAttr.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      posAttr.needsUpdate = true;
      this.geo.computeVertexNormals();
      this.geo.computeBoundingSphere();

      this.coreMesh.position.copy(this.center);

      if (this.caramelMesh) {
        this.sampleLattice(1.5, 2.95, 1.5, tmp);
        this.caramelMesh.position.copy(tmp);
      }

      if (this.bossCrown) {
        this.sampleLattice(1.5, 3.0, 1.5, tmp);
        this.bossCrown.position.set(tmp.x, tmp.y + 0.45, tmp.z);
        this.bossCrown.rotation.y += 0.03;
      }

      // Deform inclusions inside lattice
      for (let i = 0; i < this.inclusions.length; i++) {
        const inc = this.inclusions[i];
        this.sampleLattice(inc.gx, inc.gy, inc.gz, tmp);
        dummy.position.copy(tmp);
        dummy.rotation.set(inc.rot + STATE.clockTime * 0.4, inc.rot, 0);
        dummy.scale.setScalar(inc.scale);
        dummy.updateMatrix();
        this.incMesh.setMatrixAt(i, dummy.matrix);
      }
      this.incMesh.instanceMatrix.needsUpdate = true;
    }

    dispose() {
      scene.remove(this.mesh);
      scene.remove(this.coreMesh);
      scene.remove(this.incMesh);
      this.geo.dispose();
      this.outerMat.dispose();
      this.coreGeo.dispose();
      this.coreMat.dispose();
      this.incMesh.geometry.dispose();
      this.incMesh.material.dispose();
      if (this.caramelMesh) {
        scene.remove(this.caramelMesh);
        this.caramelMesh.geometry.dispose();
        this.caramelMesh.material.dispose();
      }
      if (this.bossCrown) scene.remove(this.bossCrown);
    }
  }

  function spawnJelly(opts = {}) {
    const cap = STATE.mode === 'freeman' ? 12 : 6;
    if (jellies.length >= cap) return null;
    const j = new JellyEntity(opts);
    jellies.push(j);
    updateHUDCounts();
    return j;
  }

  function obliterateJelly(jelly) {
    if (jelly.dead) return;
    jelly.dead = true;
    const pos = jelly.center.clone();
    const fl = FLAVORS[jelly.flavorKey] || FLAVORS.strawberry;

    // 110 translucent bouncing jelly chunks + 50 golden plasma sparks
    emitParticles(pos, 95, fl.color, 13, 1.15, 2.3, -22);
    emitParticles(pos, 45, 0xfef08a, 18, 0.7, 1.1, -6);

    causticUniforms.uShockOrigin.value.copy(pos);
    causticUniforms.uShockRadius.value = 0.2;
    causticUniforms.uShockStrength.value = 1.4;

    STATE.shake = Math.min(0.85, STATE.shake + (jelly.isBoss ? 0.75 : 0.38));
    STATE.hitStop = jelly.isBoss ? 0.12 : 0.04;
    triggerFlash(jelly.isBoss ? 0.85 : 0.45);
    audio.obliterate();

    STATE.obliteratedTotal++;
    showObliterateToast(jelly.isBoss ? '👑 KING JELLY OBLITERATED! ★' : '★ JELLY OBLITERATED! ★');

    if (STATE.mode === 'arcade') {
      const pts = jelly.isBoss ? 2500 : 350;
      addArcadeScore(pts, pos);
    }

    jelly.dispose();
    const idx = jellies.indexOf(jelly);
    if (idx !== -1) jellies.splice(idx, 1);
    updateHUDCounts();
  }

  // --------------------------------------------------------------------------
  // 7. LAB TOYS & COSMIC WEAPONS
  // --------------------------------------------------------------------------
  // 7A. Industrial Hydraulic Press
  const pressGroup = new THREE.Group();
  const pressTexCanvas = document.createElement('canvas');
  pressTexCanvas.width = 256;
  pressTexCanvas.height = 64;
  const pctx = pressTexCanvas.getContext('2d');
  pctx.fillStyle = '#fbbf24';
  pctx.fillRect(0, 0, 256, 64);
  pctx.fillStyle = '#111827';
  for (let x = -64; x < 320; x += 32) {
    pctx.beginPath();
    pctx.moveTo(x, 0); pctx.lineTo(x + 16, 0); pctx.lineTo(x - 16, 64); pctx.lineTo(x - 32, 64);
    pctx.fill();
  }
  const hazardTex = new THREE.CanvasTexture(pressTexCanvas);
  hazardTex.wrapS = THREE.RepeatWrapping;
  hazardTex.repeat.set(4, 1);

  const platen = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.4, 1.1, 32),
    [
      new THREE.MeshStandardMaterial({ map: hazardTex, metalness: 0.4, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.2 })
    ]
  );
  pressGroup.add(platen);
  const piston = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 14, 24),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.95, roughness: 0.12 })
  );
  piston.position.y = 7.5;
  pressGroup.add(piston);
  pressGroup.position.y = STATE.pressHeight;
  scene.add(pressGroup);

  // 7B. Ultra Star Beam ∞ (Multi-Layered Cosmic Beam + Orbital Sigil + Rings)
  const starBeam = {
    active: false,
    origin: new THREE.Vector3(),
    target: new THREE.Vector3(),
    group: new THREE.Group(),
    rings: [],
    light: new THREE.PointLight(0xfef08a, 0, 18)
  };
  const beamCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98 })
  );
  beamCore.rotation.x = Math.PI / 2;
  beamCore.position.z = 0.5;
  const beamPlasma = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 1, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  beamPlasma.rotation.x = Math.PI / 2;
  beamPlasma.position.z = 0.5;
  const beamAura = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, 1, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  beamAura.rotation.x = Math.PI / 2;
  beamAura.position.z = 0.5;
  starBeam.group.add(beamCore, beamPlasma, beamAura);

  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.05, 8, 24),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfbbf24 : 0x38bdf8, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
    );
    starBeam.rings.push(r);
    starBeam.group.add(r);
  }
  starBeam.group.visible = false;
  scene.add(starBeam.group);
  scene.add(starBeam.light);

  const beamFlare = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.85, 1),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  beamFlare.visible = false;
  scene.add(beamFlare);

  // 7C. Lightning Bolt Mesh
  const boltMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, linewidth: 2 });
  const boltGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 12, 0)]);
  const boltLine = new THREE.Line(boltGeo, boltMat);
  boltLine.visible = false;
  scene.add(boltLine);
  let boltFlashTimer = 0;

  // 7D. Tornado Funnel
  const tornadoGroup = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const tRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55 + i * 0.28, 0.07, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42 - i * 0.025, blending: THREE.AdditiveBlending })
    );
    tRing.rotation.x = Math.PI / 2;
    tRing.position.y = 0.35 + i * 0.72;
    tornadoGroup.add(tRing);
  }
  tornadoGroup.visible = false;
  scene.add(tornadoGroup);

  // 7E. Black Hole Singularity
  const blackHoleGroup = new THREE.Group();
  const bhCore = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const bhDisk = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 2.35, 42),
    new THREE.MeshBasicMaterial({ color: 0xc084fc, side: THREE.DoubleSide, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
  );
  bhDisk.rotation.x = Math.PI / 2.3;
  blackHoleGroup.add(bhCore, bhDisk);
  blackHoleGroup.visible = false;
  scene.add(blackHoleGroup);

  // 7F. Meteors, Chrome Balls, Spirit Plasma Orbs
  const meteors = [];
  const chromeBalls = [];
  const plasmaOrbs = [];

  function spawnMeteor(target) {
    const start = target.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 16, (Math.random() - 0.5) * 6));
    const mesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.68, 1),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, emissive: 0xff5500, emissiveIntensity: 1.6, roughness: 0.45 })
    );
    mesh.position.copy(start);
    scene.add(mesh);
    const vel = target.clone().sub(start).normalize().multiplyScalar(28);
    meteors.push({ mesh, vel });
  }

  function shootChromeBall(origin, dir) {
    if (chromeBalls.length >= 16) {
      const old = chromeBalls.shift();
      scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 1.0, roughness: 0.05, envMap: studioEnvMap })
    );
    mesh.castShadow = true;
    mesh.position.copy(origin);
    scene.add(mesh);
    chromeBalls.push({ mesh, vel: dir.clone().multiplyScalar(24), radius: 0.55 });
    audio.tone(240, 120, 0.09, 'sine', 0.14);
  }

  function spawnPlasmaOrb(origin, dir, power = 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.42 * power, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending })
    );
    mesh.position.copy(origin);
    scene.add(mesh);
    plasmaOrbs.push({ mesh, vel: dir.clone().multiplyScalar(17), life: 3.5, power });
    audio.tone(520, 920, 0.14, 'sine', 0.14);
  }

  // Tractor Beam Grab Line
  const grabLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: 0x38bdf8 })
  );
  grabLine.visible = false;
  scene.add(grabLine);

  // --------------------------------------------------------------------------
  // 8. FREE MAN MODE: FIT ATHLETIC STICK HERO (0.56x COMPACT SCALE)
  // --------------------------------------------------------------------------
  class FreeManCharacter {
    constructor() {
      this.root = new THREE.Group();
      this.scale = 0.56;
      this.root.scale.setScalar(this.scale);

      this.pos = new THREE.Vector3(0, 0, 5.2);
      this.vel = new THREE.Vector3();
      this.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.28;
      this.onGround = true;
      this.jumpsLeft = 2;
      this.flying = false;
      this.auraActive = false;
      this.beamActive = false;
      this.carriedJelly = null;

      this.attackType = null;
      this.attackTimer = 0;
      this.comboStep = 0;
      this.slamming = false;
      this.cycloneTimer = 0;
      this.dashTimer = 0;
      this.runPhase = 0;
      this.spaceTapTimes = [];

      // Sculpted Fit Body Materials
      this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.35, roughness: 0.32 });
      this.muscleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.42, roughness: 0.28 });
      this.accentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      this.headbandMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.45, roughness: 0.3 });

      this.buildSculptedHero();
      this.root.visible = false;
      scene.add(this.root);

      // Free Man Hero Hyper Beam
      this.heroBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.32, 1, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      this.heroBeam.rotation.x = Math.PI / 2;
      this.heroBeam.visible = false;
      scene.add(this.heroBeam);

      // Melee Slash Arc
      this.slashArc = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.55, 24, 1, 0, Math.PI * 1.15),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })
      );
      this.slashArc.rotation.x = Math.PI / 2;
      scene.add(this.slashArc);
    }

    buildSculptedHero() {
      const mBody = this.bodyMat;
      const mMusc = this.muscleMat;
      const mAcc = this.accentMat;

      this.pelvis = new THREE.Group();
      this.pelvis.position.y = 1.48;
      this.root.add(this.pelvis);

      // Waist / Tapered Core
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.36, 12), mBody);
      waist.position.y = 0.14;
      this.pelvis.add(waist);

      // Torso (V-Taper Athletic Upper Body)
      this.torso = new THREE.Group();
      this.torso.position.y = 0.28;
      this.pelvis.add(this.torso);

      const upperTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.72, 14), mMusc);
      upperTorso.position.y = 0.38;
      upperTorso.scale.set(1.12, 1.0, 0.72);
      upperTorso.castShadow = true;
      this.torso.add(upperTorso);

      // Sculpted Pectorals (Left & Right)
      const pecGeo = new THREE.SphereGeometry(0.21, 12, 10);
      for (const side of [-1, 1]) {
        const pec = new THREE.Mesh(pecGeo, mMusc);
        pec.position.set(side * 0.18, 0.54, 0.17);
        pec.scale.set(1.1, 0.75, 0.65);
        this.torso.add(pec);
      }

      // Glowing Chest Core Emblem
      this.chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), mAcc);
      this.chestCore.position.set(0, 0.54, 0.26);
      this.torso.add(this.chestCore);

      // Visible 6-Pack Abs
      const abGeo = new THREE.BoxGeometry(0.11, 0.08, 0.07);
      for (let row = 0; row < 3; row++) {
        for (const side of [-1, 1]) {
          const ab = new THREE.Mesh(abGeo, mMusc);
          ab.position.set(side * 0.075, 0.34 - row * 0.11, 0.19);
          this.torso.add(ab);
        }
      }

      // Traps & Neck
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.22, 10), mBody);
      neck.position.y = 0.8;
      this.torso.add(neck);

      // Head + Anime Glowing Eyes + Martial Headband + Flowing Tails
      this.head = new THREE.Group();
      this.head.position.y = 1.08;
      this.torso.add(this.head);

      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 16), mBody);
      skull.castShadow = true;
      this.head.add(skull);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.045, 8, 24), this.headbandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.08;
      this.head.add(band);

      // Sharp Anime Glowing Eyes
      const eyeGeo = new THREE.BoxGeometry(0.085, 0.032, 0.04);
      this.leftEye = new THREE.Mesh(eyeGeo, mAcc);
      this.leftEye.position.set(-0.09, 0.01, 0.245);
      this.leftEye.rotation.z = -0.14;
      this.rightEye = new THREE.Mesh(eyeGeo, mAcc);
      this.rightEye.position.set(0.09, 0.01, 0.245);
      this.rightEye.rotation.z = 0.14;
      this.head.add(this.leftEye, this.rightEye);

      // Flowing Headband Tails & Energy Scarf
      this.tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.62), this.headbandMat);
      this.tail1.position.set(-0.07, 0.07, -0.45);
      this.tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.5), this.headbandMat);
      this.tail2.position.set(0.07, 0.04, -0.4);
      this.head.add(this.tail1, this.tail2);

      this.scarf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.85), mAcc);
      this.scarf.position.set(0, 0.72, -0.52);
      this.torso.add(this.scarf);

      // Arms (Deltoids + Biceps + Tactical Wrist Bracers)
      const makeArm = (side) => {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.5, 0.66, 0);
        const delt = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), mMusc);
        shoulder.add(delt);
        const bicep = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.48, 10), mMusc);
        bicep.position.y = -0.26;
        shoulder.add(bicep);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.45, 10), mBody);
        forearm.position.y = -0.68;
        shoulder.add(forearm);
        const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.092, 0.16, 10), mAcc);
        bracer.position.y = -0.78;
        shoulder.add(bracer);
        const fist = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), mBody);
        fist.position.y = -0.94;
        shoulder.add(fist);
        this.torso.add(shoulder);
        return shoulder;
      };
      this.leftArm = makeArm(-1);
      this.rightArm = makeArm(1);

      // Legs (Quads + Calves + Cyber-Boots + Foot Thrusters)
      const makeLeg = (side) => {
        const hip = new THREE.Group();
        hip.position.set(side * 0.19, -0.05, 0);
        const quad = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.105, 0.66, 10), mMusc);
        quad.position.y = -0.34;
        hip.add(quad);
        const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.08, 0.64, 10), mBody);
        calf.position.y = -0.96;
        hip.add(calf);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.34), mMusc);
        boot.position.set(0, -1.32, 0.06);
        hip.add(boot);
        const thruster = new THREE.Mesh(
          new THREE.ConeGeometry(0.11, 0.42, 8),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
        );
        thruster.position.set(0, -1.58, 0);
        thruster.rotation.x = Math.PI;
        thruster.visible = false;
        hip.add(thruster);
        hip.userData.thruster = thruster;
        this.pelvis.add(hip);
        return hip;
      };
      this.leftLeg = makeLeg(-1);
      this.rightLeg = makeLeg(1);

      // Flight Ring & Super Aura Shell
      this.flightRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.05, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
      );
      this.flightRing.rotation.x = Math.PI / 2;
      this.flightRing.position.y = 0.25;
      this.flightRing.visible = false;
      this.root.add(this.flightRing);

      this.auraShell = new THREE.Mesh(
        new THREE.SphereGeometry(1.35, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.2, wireframe: true, blending: THREE.AdditiveBlending })
      );
      this.auraShell.position.y = 1.65;
      this.auraShell.visible = false;
      this.root.add(this.auraShell);
    }

    getPowerMult() {
      return this.auraActive ? 1.75 : 1.0;
    }

    doPunch() {
      this.comboStep = (this.comboStep + 1) % 3;
      this.attackType = 'punch';
      this.attackTimer = 0.26;
      const heavy = this.comboStep === 2;
      audio.punch(heavy);
      this.hitNearbyJellies(3.1, (heavy ? 24 : 15) * this.getPowerMult(), heavy ? 13 : 5.5, heavy ? 26 : 14);
      if (this.carriedJelly) this.throwCarried(24 * this.getPowerMult());
    }

    doKick() {
      this.attackType = 'kick';
      this.attackTimer = 0.36;
      audio.punch(true);
      this.hitNearbyJellies(3.6, 32 * this.getPowerMult(), 11, 34);
      if (this.carriedJelly) this.throwCarried(34 * this.getPowerMult());
    }

    hitNearbyJellies(range, power, lift, dmg) {
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      let hitAny = false;
      for (const j of [...jellies]) {
        if (j === this.carriedJelly) continue;
        const d = j.center.distanceTo(this.pos);
        if (d < range + j.size * 0.55) {
          const push = j.center.clone().sub(this.pos).normalize().addScaledVector(fwd, 0.8).normalize();
          push.multiplyScalar(power);
          push.y = Math.max(lift, push.y + lift);
          j.applyImpulse(push);
          j.applyDamage(dmg * this.getPowerMult(), j.center, '#fbbf24');
          emitParticles(j.center, 18, 0xfef08a, 10, 0.65, 0.7, -14);
          STATE.shake = Math.min(0.6, STATE.shake + 0.18);
          STATE.hitStop = 0.03;
          hitAny = true;
        }
      }
      if (hitAny) {
        this.slashArc.position.set(this.pos.x, this.pos.y + 1.0, this.pos.z);
        this.slashArc.rotation.z = this.yaw;
        this.slashArc.material.opacity = 0.9;
      }
    }

    togglePickup() {
      if (this.carriedJelly) {
        // Place or Auto-Snap Stack onto another jelly!
        const j = this.carriedJelly;
        this.carriedJelly = null;
        j.carried = false;
        let stackTarget = null;
        let bestDist = 4.5;
        for (const other of jellies) {
          if (other === j) continue;
          const d = Math.hypot(other.center.x - this.pos.x, other.center.z - this.pos.z);
          if (d < bestDist) {
            bestDist = d;
            stackTarget = other;
          }
        }
        const targetPos = stackTarget
          ? new THREE.Vector3(stackTarget.center.x, stackTarget.center.y + stackTarget.size * 0.95, stackTarget.center.z)
          : this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 2.1, 1.3, Math.cos(this.yaw) * 2.1));
        const shift = targetPos.sub(j.center);
        for (const n of j.nodes) {
          n.pos.add(shift);
          n.vel.set(0, -1, 0);
        }
        audio.squish(0.5);
        updateFreeManBadges();
        return;
      }

      let nearest = null;
      let best = 3.8;
      for (const j of jellies) {
        const d = j.center.distanceTo(this.pos);
        if (d < best) {
          best = d;
          nearest = j;
        }
      }
      if (nearest) {
        this.carriedJelly = nearest;
        nearest.carried = true;
        audio.squish(0.75);
        updateFreeManBadges();
      }
    }

    throwCarried(speed) {
      const j = this.carriedJelly;
      if (!j) return;
      this.carriedJelly = null;
      j.carried = false;
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0.35, Math.cos(this.yaw)).normalize();
      j.applyImpulse(fwd.multiplyScalar(speed));
      updateFreeManBadges();
    }

    toggleFlight() {
      this.flying = !this.flying;
      if (this.flying) {
        this.vel.y = Math.max(this.vel.y, 6);
        audio.tone(240, 680, 0.22, 'sine', 0.14);
      }
      updateFreeManBadges();
    }

    toggleAura() {
      this.auraActive = !this.auraActive;
      this.auraShell.visible = this.auraActive;
      this.accentMat.color.setHex(this.auraActive ? 0xfbbf24 : 0x38bdf8);
      if (this.auraActive) {
        audio.bassDrop();
        emitParticles(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 36, 0xfbbf24, 12, 0.7, 0.9, -4);
        STATE.shake = 0.35;
      }
      updateFreeManBadges();
    }

    doDash() {
      this.dashTimer = 0.22;
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.vel.x = fwd.x * 28 * this.getPowerMult();
      this.vel.z = fwd.z * 28 * this.getPowerMult();
      audio.blink();
      emitParticles(this.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 18, 0x38bdf8, 8, 0.6, 0.6, 0);
      this.hitNearbyJellies(3.0, 22 * this.getPowerMult(), 8, 18);
    }

    doSlam() {
      this.flying = false;
      this.slamming = true;
      this.vel.y = -28;
      if (this.pos.y < 1.2) this.pos.y = 3.2;
      audio.tone(420, 80, 0.25, 'sawtooth', 0.15);
      updateFreeManBadges();
    }

    doOrb() {
      const fwd = new THREE.Vector3(Math.sin(this.yaw), this.flying ? -0.2 : 0.08, Math.cos(this.yaw)).normalize();
      spawnPlasmaOrb(this.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).addScaledVector(fwd, 0.9), fwd, this.getPowerMult());
    }

    doCyclone() {
      this.cycloneTimer = 0.65;
      this.vel.y = 14;
      this.onGround = false;
      audio.tone(220, 920, 0.35, 'triangle', 0.18);
      this.hitNearbyJellies(5.2, 20 * this.getPowerMult(), 22, 32);
      emitParticles(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 35, 0x7dd3fc, 13, 0.65, 0.9, 2);
    }

    doBlinkStrike() {
      let nearest = null;
      let best = 999;
      for (const j of jellies) {
        if (j === this.carriedJelly) continue;
        const d = j.center.distanceTo(this.pos);
        if (d < best) { best = d; nearest = j; }
      }
      if (!nearest) return;
      emitParticles(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 16, 0x38bdf8, 7, 0.55, 0.5, 0);
      const dir = nearest.center.clone().sub(this.pos);
      dir.y = 0;
      if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
      dir.normalize();
      this.pos.copy(nearest.center).addScaledVector(dir, -(nearest.size * 0.75 + 0.9));
      this.pos.y = Math.max(0, nearest.center.y - 0.8);
      this.yaw = Math.atan2(dir.x, dir.z);
      audio.blink();
      this.doKick();
    }

    stackTower() {
      const base = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 4.2, 1.3, Math.cos(this.yaw) * 4.2));
      const flavorKeys = Object.keys(FLAVORS);
      for (let i = 0; i < 4; i++) {
        spawnJelly({
          position: new THREE.Vector3(base.x, 1.3 + i * 2.15, base.z),
          size: 2.05,
          flavor: flavorKeys[(STATE.obliteratedTotal + i) % flavorKeys.length]
        });
      }
      audio.squish(0.9);
    }

    update(dt) {
      if (STATE.mode !== 'freeman') {
        this.root.visible = false;
        this.heroBeam.visible = false;
        return;
      }
      this.root.visible = true;

      // Movement Input
      const move = new THREE.Vector3();
      const camFwd = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
      const camRight = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      if (keys['KeyW'] || keys['ArrowUp']) move.add(camFwd);
      if (keys['KeyS'] || keys['ArrowDown']) move.sub(camFwd);
      if (keys['KeyD'] || keys['ArrowRight']) move.add(camRight);
      if (keys['KeyA'] || keys['ArrowLeft']) move.sub(camRight);

      const speed = (this.flying ? 14 : 9.5) * this.getPowerMult();
      if (this.dashTimer > 0) {
        this.dashTimer -= dt;
      } else if (move.lengthSq() > 0.01) {
        move.normalize();
        this.vel.x = THREE.MathUtils.lerp(this.vel.x, move.x * speed, dt * 11);
        this.vel.z = THREE.MathUtils.lerp(this.vel.z, move.z * speed, dt * 11);
        const targetYaw = Math.atan2(move.x, move.z);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 14);
      } else {
        this.vel.x *= Math.pow(0.82, dt * 60);
        this.vel.z *= Math.pow(0.82, dt * 60);
      }

      // Vertical Physics (Flight vs Gravity)
      if (this.flying) {
        let vy = 0;
        if (keys['Space']) vy += 9.5;
        if (keys['KeyC'] || keys['ControlLeft']) vy -= 9.5;
        this.vel.y = THREE.MathUtils.lerp(this.vel.y, vy, dt * 9);
      } else {
        this.vel.y += (STATE.zeroG ? -3 : -28) * dt;
      }

      this.pos.addScaledVector(this.vel, dt);

      // Floor landing & Slam Shockwave
      if (this.pos.y <= 0) {
        this.pos.y = 0;
        if (this.slamming) {
          this.slamming = false;
          audio.bassDrop();
          STATE.shake = 0.65;
          causticUniforms.uShockOrigin.value.copy(this.pos);
          causticUniforms.uShockRadius.value = 0.2;
          causticUniforms.uShockStrength.value = 1.6;
          emitParticles(this.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 48, 0xfbbf24, 15, 0.85, 1.1, -18);
          for (const j of [...jellies]) {
            const d = j.center.distanceTo(this.pos);
            if (d < 8.5) {
              const push = j.center.clone().sub(this.pos).normalize().multiplyScalar(26 * this.getPowerMult());
              push.y = 20 * this.getPowerMult();
              j.applyImpulse(push);
              j.applyDamage(38 * this.getPowerMult(), j.center, '#fbbf24');
            }
          }
        }
        this.vel.y = 0;
        this.onGround = true;
        this.jumpsLeft = 2;
      } else {
        this.onGround = false;
      }

      // Arena bounds & Ceiling
      const r = Math.hypot(this.pos.x, this.pos.z);
      if (r > ARENA_RADIUS - 0.6) {
        const s = (ARENA_RADIUS - 0.6) / r;
        this.pos.x *= s;
        this.pos.z *= s;
      }
      this.pos.y = Math.min(13.5, this.pos.y);

      // Trampoline bounce on top of jellies
      if (!this.flying && this.vel.y < -1) {
        for (const j of jellies) {
          if (j === this.carriedJelly) continue;
          const horiz = Math.hypot(this.pos.x - j.center.x, this.pos.z - j.center.z);
          if (horiz < j.size * 0.55 && Math.abs(this.pos.y - (j.center.y + j.size * 0.45)) < 0.85) {
            this.vel.y = 14.5;
            this.jumpsLeft = 1;
            j.applyImpulse(new THREE.Vector3(0, -10, 0));
            audio.squish(0.8);
          }
        }
      }

      // Carry jelly overhead
      if (this.carriedJelly) {
        if (this.carriedJelly.dead) {
          this.carriedJelly = null;
          updateFreeManBadges();
        } else {
          const holdPos = new THREE.Vector3(this.pos.x, this.pos.y + 1.85 + this.carriedJelly.size * 0.45, this.pos.z);
          const diff = holdPos.sub(this.carriedJelly.center);
          for (const n of this.carriedJelly.nodes) {
            n.pos.addScaledVector(diff, 0.35);
            n.vel.multiplyScalar(0.65);
          }
        }
      }

      // Hero Hyper Beam (Q)
      if (this.beamActive) {
        const origin = this.pos.clone().add(new THREE.Vector3(0, 1.05, 0));
        let target = origin.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 16, this.flying ? -4 : 0.2, Math.cos(this.yaw) * 16));
        let hitJelly = null;
        let best = 18;
        const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        for (const j of jellies) {
          if (j === this.carriedJelly) continue;
          const toJ = j.center.clone().sub(origin);
          const d = toJ.length();
          if (d < best && toJ.clone().normalize().dot(fwd) > 0.35) {
            best = d;
            hitJelly = j;
            target.copy(j.center);
          }
        }
        const dist = origin.distanceTo(target);
        this.heroBeam.visible = true;
        this.heroBeam.position.copy(origin).lerp(target, 0.5);
        this.heroBeam.lookAt(target);
        this.heroBeam.rotateX(Math.PI / 2);
        this.heroBeam.scale.set(this.auraActive ? 1.5 : 1.0, dist, this.auraActive ? 1.5 : 1.0);
        audio.setBeamActive(true);
        STATE.shake = Math.max(STATE.shake, 0.14);

        if (hitJelly) {
          hitJelly.heat = Math.min(1.5, hitJelly.heat + dt * 2.8 * this.getPowerMult());
          hitJelly.applyImpulse(target.clone().sub(origin).normalize().multiplyScalar(18 * dt));
          hitJelly.applyDamage(65 * dt * this.getPowerMult(), hitJelly.center, '#38bdf8');
          if (hitJelly.heat >= 1.15) obliterateJelly(hitJelly);
          if (Math.random() < 0.4) emitParticles(target, 3, 0x7dd3fc, 9, 0.5, 0.4, -8);
        }
      } else {
        this.heroBeam.visible = false;
        if (STATE.mode === 'freeman') audio.setBeamActive(false);
      }

      // Animate Articulated Fit Hero Pose
      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      this.runPhase += dt * (4 + horizSpeed * 1.35);

      this.root.position.copy(this.pos);
      this.root.rotation.y = this.yaw;

      if (this.cycloneTimer > 0) {
        this.cycloneTimer -= dt;
        this.root.rotation.y += (0.65 - this.cycloneTimer) * 28;
      }

      const windBoost = Math.min(1.6, horizSpeed * 0.14 + (this.flying ? 0.85 : 0));
      this.tail1.rotation.x = 0.25 + Math.sin(STATE.clockTime * 14) * 0.16 * (1 + windBoost);
      this.tail2.rotation.x = 0.35 + Math.cos(STATE.clockTime * 13) * 0.16 * (1 + windBoost);
      this.scarf.rotation.x = 0.3 + Math.sin(STATE.clockTime * 10) * 0.18 * (1 + windBoost);

      this.flightRing.visible = this.flying;
      this.flightRing.rotation.z += dt * 4;
      this.leftLeg.userData.thruster.visible = this.flying;
      this.rightLeg.userData.thruster.visible = this.flying;

      if (this.auraActive) {
        this.auraShell.rotation.y += dt * 3.5;
        this.auraShell.scale.setScalar(1.0 + 0.08 * Math.sin(STATE.clockTime * 18));
        if (Math.random() < 0.3) {
          emitParticles(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, Math.random() * 1.4, (Math.random() - 0.5) * 0.9)), 1, 0xfbbf24, 3.5, 0.35, 0.45, 4);
        }
      }

      // Limb animations
      if (this.beamActive) {
        this.leftArm.rotation.set(-1.55, 0.18, 0);
        this.rightArm.rotation.set(-1.55, -0.18, 0);
        this.torso.rotation.x = 0.12;
      } else if (this.carriedJelly) {
        this.leftArm.rotation.set(-2.85, 0, -0.2);
        this.rightArm.rotation.set(-2.85, 0, 0.2);
      } else if (this.attackTimer > 0) {
        this.attackTimer -= dt;
        const p = Math.sin((this.attackTimer / 0.32) * Math.PI);
        if (this.attackType === 'punch') {
          if (this.comboStep === 0) this.rightArm.rotation.set(-1.7 * p, 0, 0);
          else if (this.comboStep === 1) this.leftArm.rotation.set(-1.7 * p, 0, 0);
          else { this.rightArm.rotation.set(-2.5 * p, 0, 0); this.torso.rotation.x = -0.25 * p; }
        } else {
          this.rightLeg.rotation.set(-1.65 * p, 0, -0.45 * p);
          this.root.rotation.y += (1 - p) * Math.PI * 2;
        }
      } else if (this.flying) {
        this.torso.rotation.x = 0.38;
        this.leftArm.rotation.set(-0.35, 0, -0.35);
        this.rightArm.rotation.set(-0.35, 0, 0.35);
        this.leftLeg.rotation.set(0.28, 0, 0);
        this.rightLeg.rotation.set(0.42, 0, 0);
      } else if (horizSpeed > 0.6) {
        const s = Math.sin(this.runPhase);
        this.torso.rotation.x = 0.18;
        this.leftArm.rotation.set(s * 0.85, 0, 0);
        this.rightArm.rotation.set(-s * 0.85, 0, 0);
        this.leftLeg.rotation.set(-s * 0.95, 0, 0);
        this.rightLeg.rotation.set(s * 0.95, 0, 0);
      } else {
        const breathe = Math.sin(STATE.clockTime * 3.2) * 0.04;
        this.torso.rotation.x = 0;
        this.leftArm.rotation.set(breathe, 0, -0.14);
        this.rightArm.rotation.set(-breathe, 0, 0.14);
        this.leftLeg.rotation.set(0, 0, 0);
        this.rightLeg.rotation.set(0, 0, 0);
      }

      if (this.slashArc.material.opacity > 0) {
        this.slashArc.material.opacity = Math.max(0, this.slashArc.material.opacity - dt * 4.5);
      }

      // Smooth 3rd-Person Follow Camera (unless Freeze-Frame Photo Cam is active)
      if (!STATE.photoCam) {
        const dist = 7.4;
        const desired = new THREE.Vector3(
          this.pos.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist,
          this.pos.y + 1.8 + Math.sin(this.camPitch) * dist,
          this.pos.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist
        );
        camera.position.lerp(desired, Math.min(1, dt * 10));
        if (STATE.shake > 0.001) {
          camera.position.x += (Math.random() - 0.5) * STATE.shake;
          camera.position.y += (Math.random() - 0.5) * STATE.shake;
        }
        camera.lookAt(this.pos.x, this.pos.y + 1.25, this.pos.z);
      }
    }
  }

  const freeMan = new FreeManCharacter();

  // --------------------------------------------------------------------------
  // 9. ARCADE MODE, STYLE RANK & VISUAL FEEDBACK
  // --------------------------------------------------------------------------
  const STYLE_TIERS = [
    { min: 0,  grade: 'D',   word: 'DOPE' },
    { min: 4,  grade: 'C',   word: 'CRAZY' },
    { min: 9,  grade: 'B',   word: 'BLAST!' },
    { min: 16, grade: 'A',   word: 'ATOMIC!' },
    { min: 25, grade: 'S',   word: 'SUPER!!' },
    { min: 38, grade: 'SS',  word: 'SAVAGE!!' },
    { min: 52, grade: 'SSS', word: 'STELLAR!!' }
  ];

  function addArcadeScore(points, worldPos) {
    STATE.combo++;
    STATE.comboTimer = 4.2;
    const mult = 1 + Math.floor(STATE.combo / 5) * 0.25;
    const gained = Math.round(points * mult);
    STATE.score += gained;
    if (STATE.score > STATE.highScore) {
      STATE.highScore = STATE.score;
      localStorage.setItem('jbu_highscore', String(STATE.highScore));
    }
    if (worldPos) showFloatingPopup(worldPos, '+' + gained, '#7dd3fc');
    updateArcadeHUD();
  }

  function updateArcadeHUD() {
    document.getElementById('waveText').textContent = String(STATE.wave);
    document.getElementById('scoreText').textContent = STATE.score.toLocaleString();
    document.getElementById('highScoreText').textContent = STATE.highScore.toLocaleString();
    const pct = Math.round(STATE.overdrive);
    document.getElementById('overdrivePctText').textContent = pct + '%';
    document.getElementById('overdriveBarFill').style.width = pct + '%';

    let tier = STYLE_TIERS[0];
    for (const t of STYLE_TIERS) if (STATE.combo >= t.min) tier = t;
    document.getElementById('styleGrade').textContent = tier.grade;
    document.getElementById('styleWord').textContent = tier.word;
    document.getElementById('comboText').textContent = STATE.combo + ' HITS';
  }

  function startArcadeWave(waveNum) {
    STATE.wave = waveNum;
    const isBossWave = waveNum % 3 === 0;
    showWaveBanner(isBossWave ? `👑 BOSS WAVE ${waveNum}` : `WAVE ${waveNum}`, isBossWave ? 'MEGA KING JELLY APPROACHING' : 'OBLITERATE ALL JELLIES');
    const flavorKeys = Object.keys(FLAVORS);

    if (isBossWave) {
      audio.bassDrop();
      spawnJelly({ position: new THREE.Vector3(0, 5.5, 0), size: 3.9, flavor: 'magma', isBoss: true });
      spawnJelly({ position: new THREE.Vector3(-4.5, 4, -2), size: 2.0, flavor: 'neon' });
      spawnJelly({ position: new THREE.Vector3(4.5, 4, -2), size: 2.0, flavor: 'galaxy' });
    } else {
      const count = Math.min(5, 1 + waveNum);
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        spawnJelly({
          position: new THREE.Vector3(Math.cos(ang) * 4.2, 3.2 + i * 0.7, Math.sin(ang) * 4.2),
          size: 2.2,
          flavor: flavorKeys[(waveNum + i) % flavorKeys.length]
        });
      }
    }
    updateArcadeHUD();
  }

  function triggerSupernova() {
    supernovaTimer = 1.1;
    supernovaDome.visible = true;
    supernovaDome.scale.setScalar(0.5);
    STATE.overdrive = 0;
    STATE.shake = 0.9;
    STATE.hitStop = 0.08;
    triggerFlash(0.95);
    audio.obliterate();
    audio.bassDrop();
    causticUniforms.uShockOrigin.value.set(0, 0, 0);
    causticUniforms.uShockRadius.value = 0.2;
    causticUniforms.uShockStrength.value = 2.0;

    for (const j of [...jellies]) {
      const out = j.center.clone().normalize().multiplyScalar(28);
      out.y = 18;
      j.applyImpulse(out);
      j.applyDamage(140, j.center, '#f43f5e');
    }
    updateArcadeHUD();
  }

  function triggerBassDrop() {
    audio.bassDrop();
    STATE.shake = 0.55;
    causticUniforms.uShockOrigin.value.set(0, 0, 0);
    causticUniforms.uShockRadius.value = 0.2;
    causticUniforms.uShockStrength.value = 1.6;
    for (const j of jellies) {
      j.applyImpulse(new THREE.Vector3((Math.random() - 0.5) * 14, 19, (Math.random() - 0.5) * 14));
    }
  }

  let toastTimer = null;
  function showObliterateToast(text) {
    const el = document.getElementById('obliterateToast');
    document.getElementById('obliterateToastText').textContent = text;
    document.getElementById('obliterateCountText').textContent = '×' + STATE.obliteratedTotal;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 1700);
  }

  let bannerTimer = null;
  function showWaveBanner(title, sub) {
    const el = document.getElementById('waveBanner');
    document.getElementById('waveBannerTitle').textContent = title;
    document.getElementById('waveBannerSub').textContent = sub;
    el.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.add('hidden'), 2200);
  }

  function triggerFlash(alpha = 0.5) {
    const fl = document.getElementById('flashOverlay');
    fl.style.opacity = String(alpha);
    setTimeout(() => { fl.style.opacity = '0'; }, 90);
  }

  function showFloatingPopup(worldPos, text, color = '#fbbf24') {
    const v = worldPos.clone().project(camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'dmg-popup';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.color = color;
    el.textContent = String(text);
    document.getElementById('floatingPopups').appendChild(el);
    setTimeout(() => el.remove(), 860);
  }

  function updateHUDCounts() {
    document.getElementById('jellyCountText').textContent = String(jellies.length);
    document.getElementById('respawnCta').classList.toggle('hidden', jellies.length > 0 || STATE.mode === 'arcade');
    const boss = jellies.find(j => j.isBoss);
    const bossHud = document.getElementById('bossHud');
    if (boss) {
      bossHud.classList.remove('hidden');
      const pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
      document.getElementById('bossHpText').textContent = pct + '%';
      document.getElementById('bossBarFill').style.width = pct + '%';
    } else {
      bossHud.classList.add('hidden');
    }
  }

  function updateFreeManBadges() {
    const fb = document.getElementById('fmFlightBadge');
    fb.textContent = freeMan.flying ? '🪽 FLYING' : 'GROUND';
    fb.classList.toggle('on', freeMan.flying);
    document.getElementById('fmFlightBtn').classList.toggle('active', freeMan.flying);

    const ab = document.getElementById('fmAuraBadge');
    ab.textContent = freeMan.auraActive ? '🔥 OVERDRIVE' : 'AURA OFF';
    ab.classList.toggle('on', freeMan.auraActive);
    document.getElementById('fmAuraBtn').classList.toggle('active', freeMan.auraActive);

    const cb = document.getElementById('fmCarryBadge');
    cb.textContent = freeMan.carriedJelly ? '🤲 CARRYING JELLY' : 'HANDS FREE';
    cb.classList.toggle('on', !!freeMan.carriedJelly);
  }

  // --------------------------------------------------------------------------
  // 10. POINTER & KEYBOARD INPUT (SANDBOX / ARCADE + FREE MAN)
  // --------------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerNDC = new THREE.Vector2();
  const worldCursor = new THREE.Vector3(0, 0, 0);
  let pointerDown = false;
  let grabbedJelly = null;
  let grabPlane = new THREE.Plane();
  let meteorCooldown = 0;
  let rightDownTime = 0;
  let rightMoved = false;
  const keys = {};

  function updateRayTarget(clientX, clientY) {
    pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;

    const ch = document.getElementById('crosshair');
    ch.style.left = clientX + 'px';
    ch.style.top = clientY + 'px';

    raycaster.setFromCamera(pointerNDC, camera);
    const meshes = jellies.map(j => j.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      worldCursor.copy(hits[0].point);
      return jellies.find(j => j.mesh === hits[0].object) || null;
    }
    raycaster.ray.intersectPlane(floorPlane, worldCursor);
    return null;
  }

  function applyActiveTool(dt) {
    if (!pointerDown || STATE.mode === 'freeman') {
      starBeam.active = false;
      starBeam.group.visible = false;
      beamFlare.visible = false;
      starBeam.light.intensity = 0;
      tornadoGroup.visible = false;
      blackHoleGroup.visible = false;
      causticUniforms.uHolePower.value = 0;
      if (STATE.mode !== 'freeman') audio.setBeamActive(false);
      return;
    }

    const hitJelly = updateRayTarget(lastMouse.x, lastMouse.y);

    if (STATE.tool === 'grab' && grabbedJelly) {
      const target = new THREE.Vector3();
      raycaster.ray.intersectPlane(grabPlane, target);
      target.y = Math.max(1.1, Math.min(13, target.y));
      const force = target.clone().sub(grabbedJelly.center).multiplyScalar(18 * dt);
      grabbedJelly.applyImpulse(force);
      grabLine.visible = true;
      grabLine.geometry.setFromPoints([grabbedJelly.center, target]);
      return;
    }
    grabLine.visible = false;

    // ★ Infinite Mouse-Following Star Beam ∞
    if (STATE.tool === 'starbeam') {
      starBeam.active = true;
      const origin = camera.position.clone()
        .add(new THREE.Vector3(0, -0.55, 0))
        .add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(2.4));
      const target = worldCursor.clone();
      const dist = origin.distanceTo(target);

      starBeam.group.visible = true;
      starBeam.group.position.copy(origin);
      starBeam.group.lookAt(target);
      starBeam.group.scale.set(1, 1, dist);

      for (let i = 0; i < starBeam.rings.length; i++) {
        const f = ((STATE.clockTime * 3.5 + i / starBeam.rings.length) % 1);
        starBeam.rings[i].position.z = f;
        starBeam.rings[i].rotation.z = STATE.clockTime * 8 * (i % 2 === 0 ? 1 : -1);
      }

      beamFlare.visible = true;
      beamFlare.position.copy(target);
      beamFlare.rotation.x += dt * 10;
      beamFlare.rotation.y += dt * 12;
      beamFlare.scale.setScalar(0.85 + Math.sin(STATE.clockTime * 35) * 0.25);

      starBeam.light.position.copy(target).add(new THREE.Vector3(0, 1.2, 0));
      starBeam.light.intensity = 4.5;

      causticUniforms.uScorchPos.value.copy(target);
      causticUniforms.uScorchHeat.value = 1.0;

      audio.setBeamActive(true);
      STATE.shake = Math.max(STATE.shake, 0.16);
      if (Math.random() < 0.6) emitParticles(target, 3, 0xfef08a, 11, 0.55, 0.5, -10);

      for (const j of [...jellies]) {
        const d = j.center.distanceTo(target);
        if (d < j.size * 0.9 + 1.35 || j === hitJelly) {
          j.heat = Math.min(1.5, j.heat + dt * 3.1);
          j.applyImpulse(target.clone().sub(origin).normalize().multiplyScalar(14 * dt));
          j.applyDamage(85 * dt, j.center, '#fbbf24');
          if (j.heat >= 1.05 && !j.isBoss) obliterateJelly(j);
        }
      }
      return;
    }

    // ⚡ Lightning Strike
    if (STATE.tool === 'lightning') {
      boltFlashTimer -= dt;
      if (boltFlashTimer <= 0) {
        boltFlashTimer = 0.085;
        const pts = [];
        const top = worldCursor.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 14, (Math.random() - 0.5) * 2));
        for (let i = 0; i <= 10; i++) {
          const p = top.clone().lerp(worldCursor, i / 10);
          if (i > 0 && i < 10) {
            p.x += (Math.random() - 0.5) * 1.1;
            p.z += (Math.random() - 0.5) * 1.1;
          }
          pts.push(p);
        }
        boltGeo.setFromPoints(pts);
        boltLine.visible = true;
        audio.zap();
        STATE.shake = Math.max(STATE.shake, 0.18);
        emitParticles(worldCursor, 10, 0x7dd3fc, 12, 0.45, 0.45, -8);

        for (const j of [...jellies]) {
          if (j.center.distanceTo(worldCursor) < 4.5) {
            j.applyImpulse(new THREE.Vector3((Math.random() - 0.5) * 16, 8, (Math.random() - 0.5) * 16));
            j.applyDamage(24, j.center, '#7dd3fc');
          }
        }
      }
      return;
    }

    // 🌪️ Tornado Vortex
    if (STATE.tool === 'tornado') {
      tornadoGroup.visible = true;
      tornadoGroup.position.set(worldCursor.x, 0, worldCursor.z);
      tornadoGroup.rotation.y += dt * 11;
      for (const j of jellies) {
        const toCenter = new THREE.Vector3(worldCursor.x - j.center.x, 0, worldCursor.z - j.center.z);
        const dist = toCenter.length();
        if (dist < 10) {
          toCenter.normalize();
          const tangent = new THREE.Vector3(-toCenter.z, 0, toCenter.x);
          j.applyImpulse(toCenter.multiplyScalar(28 * dt).addScaledVector(tangent, 36 * dt).add(new THREE.Vector3(0, 26 * dt, 0)));
        }
      }
      if (Math.random() < 0.35) emitParticles(new THREE.Vector3(worldCursor.x, 1.5, worldCursor.z), 2, 0xbae6fd, 7, 0.4, 0.6, 5);
      return;
    }

    // ☄️ Meteor Shower
    if (STATE.tool === 'meteor') {
      meteorCooldown -= dt;
      if (meteorCooldown <= 0) {
        meteorCooldown = 0.22;
        spawnMeteor(worldCursor);
      }
      return;
    }

    // ❄️ Cryo Freeze Ray
    if (STATE.tool === 'cryo') {
      if (Math.random() < 0.55) emitParticles(worldCursor, 4, 0x7dd3fc, 6, 0.55, 0.7, -3);
      if (Math.random() < 0.15) audio.cryo();
      for (const j of jellies) {
        if (j.center.distanceTo(worldCursor) < 3.8) {
          j.frozen = Math.min(3.5, j.frozen + dt * 2.5);
          for (const n of j.nodes) n.vel.multiplyScalar(0.85);
        }
      }
      return;
    }

    // 🕳️ Black Hole Singularity
    if (STATE.tool === 'blackhole') {
      const bhPos = new THREE.Vector3(worldCursor.x, 2.4, worldCursor.z);
      blackHoleGroup.visible = true;
      blackHoleGroup.position.copy(bhPos);
      bhDisk.rotation.z += dt * 6;
      causticUniforms.uHolePos.value.copy(bhPos);
      causticUniforms.uHolePower.value = 1.0;
      for (const j of jellies) {
        const pull = bhPos.clone().sub(j.center);
        const d = Math.max(1.2, pull.length());
        j.applyImpulse(pull.normalize().multiplyScalar((95 / d) * dt));
      }
    }
  }

  const lastMouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  canvas.addEventListener('contextmenu', e => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    audio.init();
    lastMouse.x = e.clientX;
    lastMouse.y = e.clientY;

    if (e.button === 2) {
      camOrbit.dragging = true;
      camOrbit.lastX = e.clientX;
      camOrbit.lastY = e.clientY;
      rightDownTime = performance.now();
      rightMoved = false;
      return;
    }

    if (STATE.mode === 'freeman') {
      freeMan.doPunch();
      return;
    }

    pointerDown = true;
    const hitJelly = updateRayTarget(e.clientX, e.clientY);

    if (STATE.tool === 'grab') {
      if (hitJelly) {
        grabbedJelly = hitJelly;
        const camDir = camera.getWorldDirection(new THREE.Vector3());
        grabPlane.setFromNormalAndCoplanarPoint(camDir.negate(), worldCursor);
        audio.squish(0.45);
      } else {
        // Dragging empty space orbits camera smoothly
        camOrbit.dragging = true;
        camOrbit.lastX = e.clientX;
        camOrbit.lastY = e.clientY;
      }
    } else if (STATE.tool === 'poke' && hitJelly) {
      const dir = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(22);
      hitJelly.applyImpulse(dir, 2.4, worldCursor);
      audio.squish(0.95);
      emitParticles(worldCursor, 12, FLAVORS[hitJelly.flavorKey].color, 7, 0.5, 0.8, -16);
    } else if (STATE.tool === 'blaster') {
      const dir = worldCursor.clone().sub(camera.position).normalize();
      shootChromeBall(camera.position.clone().addScaledVector(dir, 1.8), dir);
    } else if (STATE.tool === 'pulse') {
      audio.bassDrop();
      STATE.shake = 0.42;
      causticUniforms.uShockOrigin.value.copy(worldCursor);
      causticUniforms.uShockRadius.value = 0.2;
      causticUniforms.uShockStrength.value = 1.5;
      emitParticles(worldCursor, 32, 0x38bdf8, 16, 0.65, 0.75, -8);
      for (const j of [...jellies]) {
        const d = j.center.distanceTo(worldCursor);
        if (d < 8.5) {
          const push = j.center.clone().sub(worldCursor).normalize().multiplyScalar(28);
          push.y += 14;
          j.applyImpulse(push);
          j.applyDamage(28, j.center, '#38bdf8');
        }
      }
    }
  });

  window.addEventListener('pointermove', (e) => {
    lastMouse.x = e.clientX;
    lastMouse.y = e.clientY;
    updateRayTarget(e.clientX, e.clientY);

    if (camOrbit.dragging) {
      const dx = e.clientX - camOrbit.lastX;
      const dy = e.clientY - camOrbit.lastY;
      if (Math.hypot(dx, dy) > 4) rightMoved = true;
      camOrbit.lastX = e.clientX;
      camOrbit.lastY = e.clientY;
      if (STATE.mode === 'freeman' && !STATE.photoCam) {
        freeMan.camYaw -= dx * 0.0065;
        freeMan.camPitch = Math.max(0.06, Math.min(1.15, freeMan.camPitch + dy * 0.005));
      } else {
        camOrbit.yaw -= dx * 0.0065;
        camOrbit.pitch += dy * 0.005;
      }
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button === 2 && STATE.mode === 'freeman' && !rightMoved && performance.now() - rightDownTime < 260) {
      freeMan.doKick();
    }
    pointerDown = false;
    camOrbit.dragging = false;
    grabbedJelly = null;
    grabLine.visible = false;
    boltLine.visible = false;
  });

  canvas.addEventListener('wheel', (e) => {
    camOrbit.distance += e.deltaY * 0.01;
  }, { passive: true });

  // Keyboard Controls
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    if (e.code === 'KeyG') { toggleZeroG(); return; }
    if (e.code === 'KeyO') { togglePhotoCam(); return; }

    if (STATE.mode === 'freeman') {
      if (e.code === 'Space') {
        e.preventDefault();
        const now = performance.now();
        freeMan.spaceTapTimes.push(now);
        if (freeMan.spaceTapTimes.length > 3) freeMan.spaceTapTimes.shift();
        if (freeMan.spaceTapTimes.length === 3 && now - freeMan.spaceTapTimes[0] < 650) {
          freeMan.toggleFlight();
          freeMan.spaceTapTimes = [];
          return;
        }
        if (!freeMan.flying && freeMan.jumpsLeft > 0) {
          freeMan.vel.y = 12.8;
          freeMan.jumpsLeft--;
          audio.tone(240, 440, 0.1, 'sine', 0.1);
        }
      }
      if (e.code === 'KeyJ') freeMan.doPunch();
      if (e.code === 'KeyK') freeMan.doKick();
      if (e.code === 'KeyE') freeMan.togglePickup();
      if (e.code === 'KeyF') freeMan.toggleFlight();
      if (e.code === 'KeyQ') freeMan.beamActive = true;
      if (e.code === 'KeyZ' || e.code === 'ShiftLeft') freeMan.doDash();
      if (e.code === 'KeyX') freeMan.doSlam();
      if (e.code === 'KeyV') freeMan.toggleAura();
      if (e.code === 'KeyU') freeMan.doOrb();
      if (e.code === 'KeyH') freeMan.doCyclone();
      if (e.code === 'KeyB') freeMan.doBlinkStrike();
      if (e.code === 'KeyR') spawnJelly({ position: freeMan.pos.clone().add(new THREE.Vector3(Math.sin(freeMan.yaw) * 3.5, 3.2, Math.cos(freeMan.yaw) * 3.5)) });
      if (e.code === 'KeyT') freeMan.stackTower();
      if (e.code === 'KeyY') spawnJelly({ position: new THREE.Vector3(0, 5.5, 0), size: 3.9, flavor: 'magma', isBoss: true });
      return;
    }

    // Sandbox / Arcade Hotkeys
    if (e.code === 'KeyB') setTool('starbeam');
    if (e.code === 'KeyL') setTool('lightning');
    if (e.code === 'KeyT') setTool('tornado');
    if (e.code === 'KeyM') setTool('meteor');
    if (e.code === 'KeyC') setTool('cryo');
    if (e.code === 'KeyN') setTool('pulse');
    if (e.code === 'KeyQ') triggerSupernova();
    if (e.code === 'Space') {
      e.preventDefault();
      setTool('starbeam');
      pointerDown = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyQ' && STATE.mode === 'freeman') freeMan.beamActive = false;
    if (e.code === 'Space' && STATE.mode !== 'freeman') pointerDown = false;
  });

  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    pointerDown = false;
    freeMan.beamActive = false;
  });

  // --------------------------------------------------------------------------
  // 11. UI WIRING & STUDIO CONTROLS
  // --------------------------------------------------------------------------
  function setTool(toolName) {
    STATE.tool = toolName;
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === toolName));
    const chColors = {
      grab: '#38bdf8', poke: '#a855f7', starbeam: '#fbbf24', lightning: '#7dd3fc',
      tornado: '#bae6fd', meteor: '#fb923c', cryo: '#67e8f9', pulse: '#38bdf8',
      blackhole: '#c084fc', blaster: '#f8fafc'
    };
    const col = chColors[toolName] || '#38bdf8';
    document.getElementById('crosshair').style.setProperty('--ch-color', col);
    floorReticleMat.color.set(col);
  }

  function setMode(modeName) {
    STATE.mode = modeName;
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === modeName));
    document.getElementById('arcadeHud').classList.toggle('hidden', modeName !== 'arcade');
    document.getElementById('weaponDock').classList.toggle('hidden', modeName === 'freeman');
    document.getElementById('freemanHud').classList.toggle('hidden', modeName !== 'freeman');

    if (modeName === 'arcade') {
      clearAllJellies();
      STATE.score = 0;
      STATE.combo = 0;
      STATE.overdrive = 0;
      startArcadeWave(1);
    } else if (modeName === 'freeman') {
      freeMan.pos.set(0, 0, 5.5);
      freeMan.vel.set(0, 0, 0);
      if (jellies.length === 0) spawnJelly({ position: new THREE.Vector3(0, 3.0, 0) });
      updateFreeManBadges();
    } else {
      if (jellies.length === 0) spawnJelly({ position: new THREE.Vector3(0, 3.2, 0) });
    }
    updateHUDCounts();
  }

  function clearAllJellies() {
    while (jellies.length) jellies.pop().dispose();
    updateHUDCounts();
  }

  function applyStage(stageKey) {
    STATE.stage = stageKey;
    const st = STAGES[stageKey] || STAGES.cyber;
    scene.background.setHex(st.bg);
    scene.fog.color.setHex(st.fog);
    causticUniforms.uFloorColor.value.set(...st.floor);
    causticUniforms.uGridColor.value.set(...st.grid);
    keyLight.color.setHex(st.key);
    fillLight.color.setHex(st.fill);
    rimLight.color.setHex(st.rim);
  }

  function toggleZeroG() {
    STATE.zeroG = !STATE.zeroG;
    document.getElementById('zeroGBtn').classList.toggle('active', STATE.zeroG);
  }

  function togglePhotoCam() {
    STATE.photoCam = !STATE.photoCam;
    document.getElementById('photoCamBtn').classList.toggle('active', STATE.photoCam);
  }

  // Build Flavor Chips
  const flavorGrid = document.getElementById('flavorGrid');
  Object.entries(FLAVORS).forEach(([key, fl]) => {
    const btn = document.createElement('button');
    btn.className = 'chip' + (key === STATE.flavor ? ' active' : '');
    btn.dataset.flavor = key;
    const hex = '#' + fl.color.toString(16).padStart(6, '0');
    btn.innerHTML = `<span class="swatch" style="background:${hex}"></span>${fl.name}`;
    btn.addEventListener('click', () => {
      STATE.flavor = key;
      flavorGrid.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c.dataset.flavor === key));
      jellies.forEach(j => { if (!j.isBoss) j.flavorKey = key; });
    });
    flavorGrid.appendChild(btn);
  });

  // Mold, Inclusion, Thermal, Stage Chips
  document.getElementById('moldGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    STATE.mold = btn.dataset.mold;
    document.querySelectorAll('#moldGrid .chip').forEach(c => c.classList.toggle('active', c === btn));
    clearAllJellies();
    spawnJelly({ position: new THREE.Vector3(0, 3.4, 0) });
  });

  document.getElementById('inclusionGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    STATE.inclusion = btn.dataset.inc;
    document.querySelectorAll('#inclusionGrid .chip').forEach(c => c.classList.toggle('active', c === btn));
    jellies.forEach(j => { j.inclusion = STATE.inclusion; j.buildInclusions(); });
  });

  document.getElementById('thermalGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    STATE.thermal = btn.dataset.thermal;
    document.querySelectorAll('#thermalGrid .chip').forEach(c => c.classList.toggle('active', c === btn));
  });

  document.getElementById('stageGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    applyStage(btn.dataset.stage);
    document.querySelectorAll('#stageGrid .chip').forEach(c => c.classList.toggle('active', c === btn));
  });

  document.getElementById('stiffnessSlider').addEventListener('input', e => { STATE.stiffness = parseFloat(e.target.value); });
  document.getElementById('bounceSlider').addEventListener('input', e => { STATE.bounce = parseFloat(e.target.value); });
  document.getElementById('gravitySlider').addEventListener('input', e => { STATE.gravity = parseFloat(e.target.value); });

  // Mode, Tool & Action Buttons
  document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.querySelectorAll('.tool-btn').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));

  document.getElementById('pressBtn').addEventListener('click', () => {
    STATE.pressActive = !STATE.pressActive;
    document.getElementById('pressBtn').classList.toggle('active', STATE.pressActive);
    document.getElementById('pressGauge').classList.toggle('hidden', !STATE.pressActive);
  });
  document.getElementById('bassDropBtn').addEventListener('click', triggerBassDrop);
  document.getElementById('supernovaBtn').addEventListener('click', triggerSupernova);
  document.getElementById('spawnJellyBtn').addEventListener('click', () => {
    spawnJelly({ position: new THREE.Vector3((Math.random() - 0.5) * 5, 4.5, (Math.random() - 0.5) * 5) });
  });
  document.getElementById('resetBtn').addEventListener('click', () => {
    clearAllJellies();
    spawnJelly({ position: new THREE.Vector3(0, 3.4, 0) });
  });
  document.getElementById('respawnCta').addEventListener('click', () => {
    spawnJelly({ position: new THREE.Vector3(0, 3.6, 0) });
  });

  document.getElementById('photoCamBtn').addEventListener('click', togglePhotoCam);
  document.getElementById('slowMoBtn').addEventListener('click', () => {
    STATE.slowMo = !STATE.slowMo;
    document.getElementById('slowMoBtn').classList.toggle('active', STATE.slowMo);
  });
  document.getElementById('zeroGBtn').addEventListener('click', toggleZeroG);
  document.getElementById('muteBtn').addEventListener('click', () => {
    STATE.muted = !STATE.muted;
    document.getElementById('muteBtn').textContent = STATE.muted ? '🔇' : '🔊';
    if (STATE.muted) audio.setBeamActive(false);
  });
  document.getElementById('studioToggleBtn').addEventListener('click', () => {
    document.getElementById('studioDrawer').classList.toggle('closed');
  });
  document.getElementById('closeStudioBtn').addEventListener('click', () => {
    document.getElementById('studioDrawer').classList.add('closed');
  });

  // Free Man Dock Buttons
  document.getElementById('fmPunchBtn').addEventListener('click', () => freeMan.doPunch());
  document.getElementById('fmKickBtn').addEventListener('click', () => freeMan.doKick());
  document.getElementById('fmPickupBtn').addEventListener('click', () => freeMan.togglePickup());
  document.getElementById('fmFlightBtn').addEventListener('click', () => freeMan.toggleFlight());
  const fmBeamBtn = document.getElementById('fmBeamBtn');
  fmBeamBtn.addEventListener('pointerdown', () => { freeMan.beamActive = true; });
  window.addEventListener('pointerup', () => { freeMan.beamActive = false; });
  document.getElementById('fmDashBtn').addEventListener('click', () => freeMan.doDash());
  document.getElementById('fmSlamBtn').addEventListener('click', () => freeMan.doSlam());
  document.getElementById('fmAuraBtn').addEventListener('click', () => freeMan.toggleAura());
  document.getElementById('fmOrbBtn').addEventListener('click', () => freeMan.doOrb());
  document.getElementById('fmCycloneBtn').addEventListener('click', () => freeMan.doCyclone());
  document.getElementById('fmBlinkBtn').addEventListener('click', () => freeMan.doBlinkStrike());
  document.getElementById('fmSpawnBtn').addEventListener('click', () => {
    spawnJelly({ position: freeMan.pos.clone().add(new THREE.Vector3(Math.sin(freeMan.yaw) * 3.5, 3.2, Math.cos(freeMan.yaw) * 3.5)) });
  });
  document.getElementById('fmTowerBtn').addEventListener('click', () => freeMan.stackTower());
  document.getElementById('fmBossBtn').addEventListener('click', () => {
    spawnJelly({ position: new THREE.Vector3(0, 5.5, 0), size: 3.9, flavor: 'magma', isBoss: true });
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --------------------------------------------------------------------------
  // 12. MAIN ANIMATION LOOP
  // --------------------------------------------------------------------------
  let lastTime = performance.now();

  function animate(now) {
    requestAnimationFrame(animate);
    let rawDt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;

    if (STATE.hitStop > 0) {
      STATE.hitStop -= rawDt;
      updateOrbitCamera();
      renderer.render(scene, camera);
      return;
    }

    const dt = STATE.photoCam ? 0 : rawDt * (STATE.slowMo ? 0.22 : 1.0);
    STATE.clockTime += dt;
    causticUniforms.uTime.value = STATE.clockTime;
    STATE.shake = Math.max(0, STATE.shake - rawDt * 2.2);

    if (dt > 0) {
      // Hydraulic Press Motion & Live Tonnage / PSI Gauge
      if (STATE.pressActive) {
        STATE.pressHeight = Math.max(0.82, STATE.pressHeight - dt * 2.8);
      } else if (STATE.pressHeight < 11.0) {
        STATE.pressHeight = Math.min(11.0, STATE.pressHeight + dt * 5.5);
      }
      pressGroup.position.y = STATE.pressHeight;
      if (STATE.pressActive) {
        const compression = Math.max(0, 1 - (STATE.pressHeight - 0.82) / 3.2);
        const tons = (compression * 142.5).toFixed(1);
        const psi = Math.round(compression * 24500);
        document.getElementById('pressTonnage').textContent = tons;
        document.getElementById('pressPsi').textContent = psi.toLocaleString();
        document.getElementById('pressBarFill').style.width = Math.round(compression * 100) + '%';
      }

      // Active Weapons / Tools
      applyActiveTool(dt);

      // Step All Soft-Body Jellies
      for (const j of [...jellies]) {
        j.stepPhysics(dt);
      }

      // Jelly-to-Jelly Soft Repulsion
      for (let i = 0; i < jellies.length; i++) {
        for (let k = i + 1; k < jellies.length; k++) {
          const a = jellies[i], b = jellies[k];
          const delta = b.center.clone().sub(a.center);
          const minDist = (a.size + b.size) * 0.44;
          const dist = delta.length();
          if (dist > 0.001 && dist < minDist) {
            const push = delta.normalize().multiplyScalar((minDist - dist) * 18 * dt);
            a.applyImpulse(push.clone().negate());
            b.applyImpulse(push);
          }
        }
      }

      // Update Meteors
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.mesh.position.addScaledVector(m.vel, dt);
        m.mesh.rotation.x += dt * 5;
        m.mesh.rotation.y += dt * 4;
        if (Math.random() < 0.6) emitParticles(m.mesh.position, 1, 0xff7b00, 3, 0.5, 0.4, 2);
        if (m.mesh.position.y <= 0.6) {
          const p = m.mesh.position.clone();
          audio.obliterate();
          STATE.shake = Math.min(0.75, STATE.shake + 0.32);
          emitParticles(p, 42, 0xff5500, 14, 0.85, 1.0, -18);
          causticUniforms.uShockOrigin.value.copy(p);
          causticUniforms.uShockRadius.value = 0.2;
          causticUniforms.uShockStrength.value = 1.4;
          for (const j of [...jellies]) {
            if (j.center.distanceTo(p) < 5.5) {
              j.applyImpulse(j.center.clone().sub(p).normalize().multiplyScalar(22).add(new THREE.Vector3(0, 12, 0)));
              j.applyDamage(55, j.center, '#fb923c');
            }
          }
          scene.remove(m.mesh);
          meteors.splice(i, 1);
        }
      }

      // Update Chrome Balls
      for (const b of chromeBalls) {
        b.vel.y += (STATE.zeroG ? 0 : STATE.gravity) * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        if (b.mesh.position.y < b.radius) {
          b.mesh.position.y = b.radius;
          b.vel.y = Math.abs(b.vel.y) * 0.72;
          b.vel.x *= 0.94;
          b.vel.z *= 0.94;
        }
        const r = Math.hypot(b.mesh.position.x, b.mesh.position.z);
        if (r > ARENA_RADIUS - b.radius) {
          const s = (ARENA_RADIUS - b.radius) / r;
          b.mesh.position.x *= s;
          b.mesh.position.z *= s;
          b.vel.x *= -0.75;
          b.vel.z *= -0.75;
        }
        for (const j of jellies) {
          const d = j.center.distanceTo(b.mesh.position);
          if (d < j.size * 0.55 + b.radius) {
            const push = j.center.clone().sub(b.mesh.position).normalize();
            j.applyImpulse(push.clone().multiplyScalar(b.vel.length() * 0.45));
            b.vel.addScaledVector(push, -8);
            audio.squish(0.6);
          }
        }
      }

      // Update Spirit Plasma Orbs
      for (let i = plasmaOrbs.length - 1; i >= 0; i--) {
        const o = plasmaOrbs[i];
        o.life -= dt;
        // Soft homing toward nearest jelly
        let target = null, best = 14;
        for (const j of jellies) {
          const d = j.center.distanceTo(o.mesh.position);
          if (d < best) { best = d; target = j; }
        }
        if (target) {
          const desired = target.center.clone().sub(o.mesh.position).normalize().multiplyScalar(19);
          o.vel.lerp(desired, dt * 4.5);
        }
        o.mesh.position.addScaledVector(o.vel, dt);
        let exploded = o.life <= 0 || o.mesh.position.y < 0.25;
        if (target && best < target.size * 0.6 + 0.5) exploded = true;
        if (exploded) {
          const p = o.mesh.position.clone();
          emitParticles(p, 34, 0x38bdf8, 13, 0.7, 0.9, -12);
          audio.obliterate();
          for (const j of [...jellies]) {
            if (j.center.distanceTo(p) < 5.0) {
              j.applyImpulse(j.center.clone().sub(p).normalize().multiplyScalar(22 * o.power).add(new THREE.Vector3(0, 12, 0)));
              j.applyDamage(55 * o.power, j.center, '#38bdf8');
            }
          }
          scene.remove(o.mesh);
          plasmaOrbs.splice(i, 1);
        }
      }

      // Update Free Man Character
      freeMan.update(dt);

      // Update Particles & Arena FX
      updateParticles(dt);

      for (const p of pylonMeshes) {
        p.userData.ring.position.y = 5.2 + Math.sin(STATE.clockTime * 2.6) * 0.25;
      }
      skyHalo.rotation.z += dt * 0.15;
      motes.rotation.y += dt * 0.04;

      if (causticUniforms.uShockStrength.value > 0.01) {
        causticUniforms.uShockRadius.value += dt * 18;
        causticUniforms.uShockStrength.value = Math.max(0, causticUniforms.uShockStrength.value - dt * 1.4);
      }
      if (causticUniforms.uScorchHeat.value > 0.01) {
        causticUniforms.uScorchHeat.value = Math.max(0, causticUniforms.uScorchHeat.value - dt * 1.2);
      }
      if (supernovaTimer > 0) {
        supernovaTimer -= dt;
        supernovaDome.scale.addScalar(dt * 24);
        supernovaMat.opacity = Math.max(0, supernovaTimer * 0.75);
        if (supernovaTimer <= 0) supernovaDome.visible = false;
      }

      // Update Floor Caustic Uniforms
      for (let i = 0; i < MAX_CAUSTICS; i++) {
        if (i < jellies.length) {
          const j = jellies[i];
          causticPositions[i].copy(j.center);
          const fl = FLAVORS[j.flavorKey] || FLAVORS.strawberry;
          causticColors[i].set(...fl.caustic);
        } else {
          causticPositions[i].set(999, 999, 999);
        }
      }

      // Tactical Floor Reticle
      floorReticle.visible = STATE.mode !== 'freeman';
      floorReticle.position.set(worldCursor.x, 0.04, worldCursor.z);
      floorReticle.rotation.z += dt * 2.5;

      // Arcade Wave Progression & Combo Decay
      if (STATE.mode === 'arcade') {
        if (STATE.comboTimer > 0) {
          STATE.comboTimer -= dt;
          if (STATE.comboTimer <= 0) {
            STATE.combo = 0;
            updateArcadeHUD();
          }
        }
        if (jellies.length === 0) {
          startArcadeWave(STATE.wave + 1);
        }
      }
      updateHUDCounts();
    }

    updateOrbitCamera();
    renderer.render(scene, camera);
  }

  // --------------------------------------------------------------------------
  // 13. BOOTSTRAP
  // --------------------------------------------------------------------------
  applyStage('cyber');
  setTool('grab');
  spawnJelly({ position: new THREE.Vector3(0, 3.4, 0) });
  updateArcadeHUD();
  requestAnimationFrame(animate);
})();
