// Renderer, sky, sun and moon, rain, puddle reflections and the final film look.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GARAGE, THEATRE } from '../../shared/world.ts';
import { uniforms } from './city.ts';
import type { Lamp } from './city.ts';

export type Quality = 'low' | 'medium' | 'high';
const Q = { low: { px: 0.75, ref: 0, shadow: 1024, bloom: 0.4, msaa: 0, rain: 1500 }, medium: { px: 1, ref: 0.4, shadow: 2048, bloom: 0.5, msaa: 2, rain: 3500 }, high: { px: 1.5, ref: 0.6, shadow: 3072, bloom: 0.5, msaa: 4, rain: 6000 } };
const c = (h: string) => new THREE.Color(h);
const NIGHT = { top: c('#050a18'), low: c('#33254a'), glow: c('#8a4a3c'), fog: c('#1d1a2c') }, DAY = { top: c('#3f7fb8'), low: c('#c9d8df'), glow: c('#f2dfc2'), fog: c('#b9c6cc') }, DUSK = { top: c('#23305e'), low: c('#e08058'), glow: c('#ffb06a'), fog: c('#8a6468') };

export class Stage {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
  private composer!: EffectComposer; private bloom!: UnrealBloomPass; private film!: ShaderPass;
  private sun = new THREE.DirectionalLight('#fff', 1); private hemi = new THREE.HemisphereLight('#fff', '#443', 1);
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; private rain: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pool: THREE.PointLight[] = []; private pmrem: THREE.PMREMGenerator; private envAt = -1e9; private envRT: THREE.WebGLRenderTarget | null = null;
  private mirror = new THREE.PerspectiveCamera(); private mirrorRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  quality: Quality; private scale = 1; private slow = 0; private frames = 0; fps = 60; night = 1;

  constructor(el: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas: el, powerPreference: 'high-performance', antialias: false });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.12;
    this.camera.layers.enable(1); this.mirror.layers.set(0);
    this.scene.fog = new THREE.FogExp2('#1d1a2c', 0.0062);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: c('#000') }, low: { value: c('#000') }, glow: { value: c('#000') }, night: { value: 1 }, sun: { value: new THREE.Vector3() }, cloud: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, low, glow, sun; uniform float night, cloud, t;
        float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 col = mix(low, top, pow(y, .45)); col = mix(col, glow, exp(-y * 9.) * .75);
          vec2 q = v.xz / (y + .12); float cl = smoothstep(.62 - cloud * .35, .95, n(q * 1.3 + t * .01) * .6 + n(q * 3.1 - t * .013) * .4) * smoothstep(0., .2, y);
          vec2 s = floor(v.xz / (abs(v.y) + .4) * 190.); col += step(.9975, h(s)) * night * (1. - cl) * (1. - cloud) * h(s + 4.) * smoothstep(.08, .4, y);
          float m = dot(v, sun); col += (night > .5 ? vec3(.75, .85, 1.) : vec3(1., .85, .6)) * (smoothstep(.9992, .9995, m) * 2.5 + pow(max(m, 0.), 180.) * .35) * (1. - cl * .8);
          col = mix(col, mix(low, glow, .35) * mix(1.1, .75, night), cl * .75); gl_FragColor = vec4(col, 1.); }`,
    }));
    this.sky.frustumCulled = false; this.scene.add(this.sky);
    this.sun.castShadow = true; const s = this.sun.shadow; s.camera.left = s.camera.bottom = -48; s.camera.right = s.camera.top = 48; s.camera.near = 1; s.camera.far = 220; s.bias = -0.0006; s.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    for (let i = 0; i < 9; i++) { const l = new THREE.PointLight('#fff', 0, 26, 1.8); this.pool.push(l); this.scene.add(l); }
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const N = 6000, pos = new Float32Array(N * 6), end = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random() * 44, y = Math.random() * 22, z = Math.random() * 44; pos.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    const box = (r: { x0: number; x1: number; z0: number; z1: number }) => new THREE.Vector4(r.x0, r.x1, r.z0, r.z1);
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, eye: { value: new THREE.Vector3() }, amt: { value: 0 }, col: { value: c('#9fb6d8') }, a: { value: box(THEATRE) }, b: { value: box(GARAGE) } },
      vertexShader: `attribute float end; uniform float t; uniform vec3 eye; uniform vec4 a, b; varying float k;
        bool inn(vec3 p, vec4 r, float h){ return p.x > r.x && p.x < r.y && p.z > r.z && p.z < r.w && p.y < h; }
        void main(){ vec3 p = position; p.y -= t * 19.; p.x += t * 2.; vec3 o = eye - vec3(22., 9., 22.); p = o + mod(p - o, vec3(44., 22., 44.)); k = (1. - end) * .55; if (inn(p, a, 13.) || inn(p, b, 6.8) || (abs(p.x) < 4.6 && p.y < 9.)) k = 0.; p.y += end * .55; p.x -= end * .055; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform float amt; uniform vec3 col; varying float k; void main(){ gl_FragColor = vec4(col, k * amt * .5); }',
    }));
    this.rain.frustumCulled = false; this.rain.layers.set(1); this.scene.add(this.rain);
    this.setQuality(quality); addEventListener('resize', () => this.resize());
  }
  setQuality(q: Quality) {
    this.quality = q; this.scale = 1; const o = Q[q];
    this.sun.shadow.mapSize.setScalar(o.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null as any;
    uniforms.uRefOn.value = o.ref ? 1 : 0; this.rain.geometry.setDrawRange(0, o.rain * 2);
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: o.msaa }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.6, 0.65, 0.95);
    this.film = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, t: { value: 0 }, fade: { value: 0 }, dark: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float t, fade, dark; varying vec2 u; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec2 d = u - .5; float r = dot(d, d); vec3 col = vec3(texture2D(tDiffuse, u - d * r * .012).r, texture2D(tDiffuse, u).g, texture2D(tDiffuse, u + d * r * .012).b);
          float l = dot(col, vec3(.2126, .7152, .0722)); col = mix(vec3(l), col, 1.12); col += mix(vec3(-.004, .006, .016), vec3(.014, .004, -.01), smoothstep(0., .7, l));
          col *= 1. - r * .75; col += (h(u * 900. + fract(t)) - .5) * .022; gl_FragColor = vec4(max(col, 0.) * (1. - fade), 1.); }`,
    });
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass()); this.composer.addPass(this.film);
    this.resize();
  }
  set fade(v: number) { this.film.uniforms.fade.value = v; } get fade() { return this.film.uniforms.fade.value; }
  resize() {
    const o = Q[this.quality], w = innerWidth, h = innerHeight, px = Math.min(devicePixelRatio || 1, o.px) * this.scale;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(px); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(px); this.composer.setSize(w, h); this.bloom.setSize(w * px * o.bloom, h * px * o.bloom);
    this.mirrorRT.setSize(Math.max(4, w * px * o.ref), Math.max(4, h * px * o.ref)); uniforms.tRef.value = this.mirrorRT.texture;
  }
  /** hour 0-24, rain 0-1, focus is the player, indoor hides the sky entirely (the archive). */
  update(dt: number, t: number, hour: number, rain: number, focus: THREE.Vector3, lamps: Lamp[], under: boolean) {
    const sunA = ((hour - 6) / 12) * Math.PI, up = Math.sin(sunA), day = THREE.MathUtils.smoothstep(up, -0.06, 0.28), dusk = Math.max(0, 1 - Math.abs(up) / 0.26) * (hour > 4 && hour < 21 ? 1 : 0), night = 1 - day; this.night = night;
    const mix = (k: 'top' | 'low' | 'glow' | 'fog') => NIGHT[k].clone().lerp(DAY[k], day).lerp(DUSK[k], dusk * 0.65).lerp(c('#59616a').multiplyScalar(0.12 + day * 0.9), rain * (0.25 + 0.4 * day));
    const u = this.sky.material.uniforms, dir = night > 0.5 ? new THREE.Vector3(-0.45, 0.62, 0.38).normalize() : new THREE.Vector3(Math.cos(sunA) * 0.9, Math.max(up, 0.09), 0.42).normalize();
    u.top.value = mix('top'); u.low.value = mix('low'); u.glow.value = mix('glow'); u.night.value = night; u.sun.value = dir; u.cloud.value = rain; u.t.value = t;
    const fog = this.scene.fog as THREE.FogExp2; fog.color.copy(under ? c('#02090a') : mix('fog')); fog.density = under ? 0.02 : 0.0046 + rain * 0.0045 - day * 0.0015; this.sky.visible = !under;
    this.sky.position.copy(this.camera.position); if (under) this.renderer.setClearColor('#02090a');
    this.sun.intensity = under ? 0 : (night > 0.5 ? 0.5 : 4.4 * day) * (1 - rain * 0.6); this.sun.color.set(night > 0.5 ? '#8fb0ff' : dusk > 0.4 ? '#ffb27a' : '#fff1da');
    const snap = 48 / 512; this.sun.target.position.set(Math.round(focus.x / snap) * snap, 0, Math.round(focus.z / snap) * snap); this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 110);
    this.hemi.intensity = under ? 0.22 : 0.5 + day * 1.5; this.hemi.color.copy(mix('low')).lerp(c('#8fa6d8'), night * 0.4); this.hemi.groundColor.set('#4a3b34').multiplyScalar(0.4 + day);
    if (t - this.envAt > 20) { this.envAt = t; const s = new THREE.Scene(), m = this.sky.clone(); m.position.set(0, 0, 0); m.visible = true; s.add(m); const rt = this.pmrem.fromScene(s, 0.03, 1, 900); this.envRT?.dispose(); this.envRT = rt; this.scene.environment = rt.texture; }
    this.scene.environmentIntensity = under ? 0.05 : 0.5 + day * 0.35;
    // Only the closest lamps are real lights. The rest are painted glow.
    const on = under ? 1 : Math.max(0.12, night), near = lamps.map(l => ({ l, d: (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2 })).filter(o => o.d < 1500 && (!o.l.on || o.l.on())).sort((a, b) => a.d - b.d);
    this.pool.forEach((p, i) => { const o = near[i]; if (!o) { p.intensity = 0; return; } p.position.set(o.l.x, o.l.y, o.l.z); p.color.set(o.l.color); p.intensity = o.l.power * on * (1 - THREE.MathUtils.smoothstep(Math.sqrt(o.d), 24, 38)); });
    uniforms.uWet.value += (Math.min(1, 0.2 + rain * 1.2) - uniforms.uWet.value) * Math.min(1, dt * 0.2); uniforms.uTime.value = t;
    const ru = this.rain.material.uniforms; ru.t.value = t % 600; ru.eye.value.copy(this.camera.position); ru.amt.value = under ? 0 : rain; this.rain.visible = !under && rain > 0.02; ru.col.value.set(night > 0.5 ? '#a8bfe6' : '#e6eef5');
    this.bloom.strength = 0.22 + night * 0.36; this.film.uniforms.t.value = t;
    // Steps the resolution down when the graphics card cannot keep up, and back up when it can.
    this.frames++; this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.04; if (this.frames > 200) { if (this.fps < 40) this.slow++; else if (this.fps > 57) this.slow--; else this.slow = 0; if (this.slow > 90 && this.scale > 0.6) { this.scale -= 0.1; this.slow = 0; this.resize(); } else if (this.slow < -600 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.1); this.slow = 0; this.resize(); } }
  }
  render(under = false) {
    if (Q[this.quality].ref && !under && this.camera.position.y > 0.05) {
      const a = this.camera, m = this.mirror, e = new THREE.Vector3(), f = new THREE.Vector3(), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(a.quaternion); a.updateMatrixWorld(); a.getWorldPosition(e); a.getWorldDirection(f);
      m.position.set(e.x, -e.y, e.z); m.up.set(upv.x, -upv.y, upv.z).negate(); m.lookAt(e.x + f.x, -(e.y + f.y), e.z + f.z); m.projectionMatrix.copy(a.projectionMatrix); m.updateMatrixWorld(); m.matrixWorldInverse.copy(m.matrixWorld).invert();
      uniforms.uRefM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
      const auto = this.renderer.shadowMap.autoUpdate; this.renderer.shadowMap.autoUpdate = false; const y = this.sky.position.clone(); this.sky.position.copy(m.position);  this.sky.updateMatrixWorld();
      this.renderer.setRenderTarget(this.mirrorRT); this.renderer.clear(); this.renderer.render(this.scene, m); this.renderer.setRenderTarget(null); this.renderer.shadowMap.autoUpdate = auto; this.sky.position.copy(y); this.sky.updateMatrixWorld();
    }
    this.composer.render();
  }
}
