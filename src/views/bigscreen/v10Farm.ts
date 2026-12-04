// 场站三维场景（V10 数字孪生 + 按分区真实设备落位与点击联动）
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { makeVehicle } from "./v10Vehicle";
import {
  makeTextures,
  noise2,
  pigGeometry,
  rng,
  signTexture,
  treeGeometry
} from "./v10FarmKit";
import type { V10Barn, V10Station, V10ZoneType } from "./v10Data";

export type FarmPresetName = "day" | "dusk" | "night";
export type FarmLayerName = "real" | "heat";

type PresetConfig = {
  skyEl: number;
  lightEl: number;
  az: number;
  sun: number;
  sunC: string;
  hemi: number;
  hemiS: string;
  hemiG: string;
  fog: string;
  fogD: number;
  exp: number;
  turb: number;
  ray: number;
  lamp: number;
  win: number;
  env: number;
};

const PRESETS: Record<FarmPresetName, PresetConfig> = {
  day: {
    skyEl: 46,
    lightEl: 46,
    az: 140,
    sun: 3.0,
    sunC: "#fff2dc",
    hemi: 1.15,
    hemiS: "#cfe3f4",
    hemiG: "#46503a",
    fog: "#b4c8d4",
    fogD: 0.0017,
    exp: 0.58,
    turb: 5,
    ray: 1.1,
    lamp: 0,
    win: 0,
    env: 1
  },
  dusk: {
    skyEl: 5,
    lightEl: 14,
    az: 248,
    sun: 2.3,
    sunC: "#ffb27a",
    hemi: 0.8,
    hemiS: "#8ea6c8",
    hemiG: "#2e2b27",
    fog: "#5b6a80",
    fogD: 0.0021,
    exp: 0.62,
    turb: 9,
    ray: 2.4,
    lamp: 0.75,
    win: 0.8,
    env: 0.8
  },
  night: {
    skyEl: -12,
    lightEl: 42,
    az: 120,
    sun: 0.62,
    sunC: "#a9c4ff",
    hemi: 0.36,
    hemiS: "#3f5f93",
    hemiG: "#0d1218",
    fog: "#0b1726",
    fogD: 0.0024,
    exp: 0.82,
    turb: 8,
    ray: 1.5,
    lamp: 1.15,
    win: 1.25,
    env: 0.35
  }
};

const HEAT: [number, string][] = [
  [18, "#3b82f6"],
  [22, "#34d399"],
  [25, "#fbbf24"],
  [28, "#f87171"]
];

const heatColor = (t: number): THREE.Color => {
  for (let i = 1; i < HEAT.length; i++) {
    if (t <= HEAT[i][0] || i === HEAT.length - 1) {
      const [a, ca] = HEAT[i - 1];
      const [b, cb] = HEAT[i];
      return new THREE.Color(ca).lerp(
        new THREE.Color(cb),
        THREE.MathUtils.clamp((t - a) / (b - a), 0, 1)
      );
    }
  }
  return new THREE.Color("#34d399");
};

const smooth = (t: number) => t * t * (3 - 2 * t);

export type FarmTelemetryRead = {
  online: boolean;
  level: number | null;
  flow: number | null;
  pump: boolean;
  paused?: boolean;
  barns: {
    id: string;
    temp: number | null;
    humidity: number | null;
    fansRunning: number | null;
  }[];
};

export type PatrolState = {
  active: boolean;
  index?: number;
  total?: number;
  name?: string;
  note?: string;
  progress?: number;
};

export type FarmEngineState = {
  selected: string;
  allOpen: boolean;
  tour: boolean;
  preset: FarmPresetName;
  layer: FarmLayerName;
  flowOn: boolean;
  zoneFilter: "all" | V10ZoneType;
  showDevices: boolean;
  pip: string | null;
};

export function mountFarm(
  canvas: HTMLCanvasElement,
  labelHost: HTMLElement,
  {
    station,
    read,
    onSelect = () => {},
    onPatrol = () => {},
    onState = () => {}
  }: {
    station: V10Station;
    read: () => FarmTelemetryRead;
    onSelect?: (id: string) => void;
    onPatrol?: (p: PatrolState) => void;
    onState?: (s: FarmEngineState) => void;
  }
) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const R = rng(station.farmId * 977 + 13);
  const T = makeTextures();
  const profile = station.layout;
  const barns = station.barns;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 4000);
  camera.layers.enable(1);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 16;
  controls.maxDistance = 330;
  controls.maxPolarAngle = Math.PI / 2.12;
  controls.minPolarAngle = 0.15;

  const disposables: { dispose?: () => void }[] = [...Object.values(T)];

  // ---------- 天空与光 ----------
  const sky = new Sky();
  sky.scale.setScalar(3500);
  scene.add(sky);

  const sun = new THREE.DirectionalLight("#fff", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -125;
  sun.shadow.camera.right = 125;
  sun.shadow.camera.top = 110;
  sun.shadow.camera.bottom = -110;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 600;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight("#fff", "#333", 1);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2("#5b6a80", 0.002);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  let envRT: THREE.WebGLRenderTarget | null = null;
  const P: PresetConfig = { ...PRESETS.day };
  let presetName: FarmPresetName = "day";
  let presetFrom: PresetConfig | null = null;
  let presetTo: PresetConfig | null = null;
  let presetT = 1;

  const lampMats: THREE.MeshStandardMaterial[] = [];
  const winMats: THREE.MeshStandardMaterial[] = [];
  const poolMat = new THREE.MeshBasicMaterial({
    map: T.pool,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0
  });
  disposables.push(poolMat);
  const lampLights: THREE.PointLight[] = [];

  function applyPreset(bake: boolean) {
    const dir = (el: number, az: number) =>
      new THREE.Vector3().setFromSphericalCoords(
        1,
        THREE.MathUtils.degToRad(90 - el),
        THREE.MathUtils.degToRad(az)
      );
    const u = sky.material.uniforms;
    u.turbidity.value = P.turb;
    u.rayleigh.value = P.ray;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(dir(P.skyEl, P.az));
    sun.position.copy(dir(P.lightEl, P.az)).multiplyScalar(260);
    sun.intensity = P.sun;
    sun.color.set(P.sunC);
    hemi.intensity = P.hemi;
    hemi.color.set(P.hemiS);
    hemi.groundColor.set(P.hemiG);
    (scene.fog as THREE.FogExp2).color.set(P.fog);
    (scene.fog as THREE.FogExp2).density = P.fogD;
    renderer.toneMappingExposure = P.exp;
    scene.environmentIntensity = P.env;
    lampMats.forEach(m => {
      m.emissiveIntensity = P.lamp * 2.6;
    });
    winMats.forEach(m => {
      m.emissiveIntensity = P.win;
    });
    poolMat.opacity = P.lamp * 0.55;
    lampLights.forEach(l => {
      l.intensity = P.lamp * 260;
    });
    if (bake) {
      envScene.add(sky);
      envRT?.dispose();
      envRT = pmrem.fromScene(envScene, 0, 1, 5000);
      scene.add(sky);
      scene.environment = envRT.texture;
    }
  }

  // ---------- 材质与构造器 ----------
  const std = (o: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial({
      roughness: 0.85,
      metalness: 0,
      ...o
    });
    disposables.push(m);
    return m;
  };
  const M = {
    concrete: std({ map: T.concrete, color: "#b9bbb5" }),
    slab: std({ map: T.concrete, color: "#a4a69f" }),
    asphalt: std({ map: T.asphalt, color: "#8a8d90", roughness: 0.95 }),
    grass: std({ map: T.grass, color: "#93a77c", roughness: 1 }),
    wall: std({ map: T.wall, color: profile.wall }),
    plinth: std({ color: "#8f918b", map: T.concrete }),
    trim: std({ color: "#e9ece8", roughness: 0.6 }),
    steel: std({ color: "#c3cace", metalness: 0.75, roughness: 0.38 }),
    dark: std({ color: "#2d3438", metalness: 0.5, roughness: 0.5 }),
    silo: std({
      map: T.silo,
      color: "#dfe4e6",
      metalness: 0.55,
      roughness: 0.4
    }),
    glass: std({
      color: "#1d3445",
      metalness: 0.2,
      roughness: 0.12,
      emissive: "#ffcf96",
      emissiveIntensity: 0
    }),
    slat: std({ map: T.slat, color: "#c9c5b8" }),
    pen: std({ color: "#c9d2cf", roughness: 0.6 }),
    feeder: std({ color: "#7f8c93", metalness: 0.6, roughness: 0.4 }),
    pig: std({ vertexColors: true, roughness: 0.75 }),
    curtain: std({ map: T.curtain }),
    slurry: std({
      color: "#5b4a2d",
      roughness: 0.16,
      metalness: 0.05,
      bumpMap: T.ripple,
      bumpScale: 0.6
    }),
    pond: std({
      color: "#3f5a45",
      roughness: 0.12,
      bumpMap: T.ripple,
      bumpScale: 0.5
    }),
    water: std({
      color: "#4d7f8a",
      roughness: 0.08,
      bumpMap: T.ripple,
      bumpScale: 0.8,
      transparent: true,
      opacity: 0.9
    }),
    membrane: std({ color: "#14181b", roughness: 0.28, metalness: 0.1 }),
    tankGreen: std({
      color: "#3f6f66",
      metalness: 0.45,
      roughness: 0.45,
      map: T.silo
    }),
    red: std({ color: "#c8402f" }),
    yellow: std({ color: "#e7b93c" }),
    white: std({ color: "#f1f3f2" }),
    cyanBox: std({ color: "#1b5878", metalness: 0.4, roughness: 0.4 }),
    manure: std({ color: "#4a3a26", roughness: 1 }),
    grate: std({
      map: T.grate,
      color: "#9aa3a7",
      metalness: 0.5,
      roughness: 0.6
    }),
    lamp: std({
      color: "#fff3d6",
      emissive: "#ffd9a0",
      emissiveIntensity: 0
    }),
    tree: std({ vertexColors: true, roughness: 1 }),
    cab: std({ color: "#2f6fa6", metalness: 0.4, roughness: 0.4 }),
    office: std({ color: "#dfe3e1", map: T.wall }),
    beacon: new THREE.MeshBasicMaterial({ color: "#63e9c6" })
  };
  disposables.push(M.beacon);
  lampMats.push(M.lamp);
  winMats.push(M.glass);

  const add = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = scene,
    shadow = true
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent?: THREE.Object3D,
    shadow?: boolean
  ) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent, shadow);
  const cyl = (
    r1: number,
    r2: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent?: THREE.Object3D,
    seg = 20
  ) => add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, parent);

  type DeviceTarget = {
    group: THREE.Group;
    center: THREE.Vector3;
    radius: number;
    view: { p: [number, number, number]; t: [number, number, number] };
    label: [number, number, number];
    zone: "all" | V10ZoneType;
    isRealDevice?: boolean;
  };

  const devices = new Map<string, DeviceTarget>();
  const group = (id: string | null, x = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    if (id) g.userData.dev = id;
    scene.add(g);
    return g;
  };

  const flows: {
    tex: THREE.CanvasTexture;
    mesh: THREE.Mesh;
    speed: number;
    active: (t: FarmTelemetryRead) => boolean;
  }[] = [];

  function pipe(
    points: [number, number, number][],
    radius: number,
    mat: THREE.Material,
    parent: THREE.Object3D = scene,
    flowWhen?: (t: FarmTelemetryRead) => boolean,
    speed = 1.2,
    color = "#7ee7ff"
  ) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(p => new THREE.Vector3(...p)),
      false,
      "catmullrom",
      0.05
    );
    const len = curve.getLength();
    const m = add(
      new THREE.TubeGeometry(
        curve,
        Math.max(12, Math.round(len * 1.5)),
        radius,
        10
      ),
      mat,
      0,
      0,
      0,
      parent
    );
    if (flowWhen) {
      const tex = T.chevron.clone();
      tex.needsUpdate = true;
      tex.repeat.set(len / 1.6, 1);
      disposables.push(tex);
      const fm = new THREE.MeshBasicMaterial({
        map: tex,
        color,
        transparent: true,
        depthWrite: false,
        opacity: 0.95
      });
      disposables.push(fm);
      const f = new THREE.Mesh(
        new THREE.TubeGeometry(
          curve,
          Math.max(12, Math.round(len * 1.5)),
          radius * 1.35,
          10
        ),
        fm
      );
      f.layers.set(1);
      parent.add(f);
      flows.push({ tex, mesh: f, speed, active: flowWhen });
    }
    return m;
  }

  function strip(
    points: [number, number][],
    width: number,
    flowWhen: (t: FarmTelemetryRead) => boolean,
    speed: number,
    color: string
  ) {
    for (let i = 0; i < points.length - 1; i++) {
      const [x1, z1] = points[i];
      const [x2, z2] = points[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const tex = T.chevron.clone();
      tex.needsUpdate = true;
      tex.repeat.set(len / 2.2, 1);
      disposables.push(tex);
      const fm = new THREE.MeshBasicMaterial({
        map: tex,
        color,
        transparent: true,
        depthWrite: false,
        opacity: 0.8
      });
      disposables.push(fm);
      const f = new THREE.Mesh(
        new THREE.PlaneGeometry(len, width).rotateX(-Math.PI / 2),
        fm
      );
      f.position.set((x1 + x2) / 2, 0.34, (z1 + z2) / 2);
      f.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      f.layers.set(1);
      scene.add(f);
      flows.push({ tex, mesh: f, speed, active: flowWhen });
    }
  }

  // ---------- 场外地形、林木 ----------
  const SX = 84;
  const SZ = 58;
  const groundH = (x: number, z: number) => {
    const d = Math.max(Math.abs(x) - SX, Math.abs(z) - SZ, 0);
    if (d <= 0) return 0;
    let k = smooth(Math.min(1, d / 260));
    if (z > SZ) k *= smooth(Math.min(1, Math.abs(x - 19) / 46));
    return (
      k *
        (noise2(x * 0.006 + 3, z * 0.006) * 52 +
          noise2(x * 0.021, z * 0.021 + 9) * 16 +
          4) -
      Math.min(1, d / 30) * 0.6
    );
  };
  {
    const g = new THREE.PlaneGeometry(2400, 2400, 150, 150).rotateX(
      -Math.PI / 2
    );
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const h = groundH(x, z);
      p.setY(i, h - 0.35);
      const n = noise2(x * 0.03, z * 0.03);
      c.setRGB(
        0.2 + n * 0.1 + h * 0.0015,
        0.3 + n * 0.12 + h * 0.002,
        0.16 + n * 0.06
      );
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = add(
      g,
      std({ vertexColors: true, roughness: 1 }),
      0,
      0,
      0,
      scene,
      false
    );
    m.receiveShadow = true;
  }
  {
    const kinds = [treeGeometry(0), treeGeometry(1)];
    const n = [420, 200];
    kinds.forEach((geo, k) => {
      const im = new THREE.InstancedMesh(geo, M.tree, n[k] + 40);
      const d = new THREE.Object3D();
      let c = 0;
      for (let i = 0; i < n[k] * 3 && c < n[k]; i++) {
        const a = R() * 6.283;
        const r = 70 + R() * R() * 620;
        const x = Math.cos(a) * r * 1.25;
        const z = Math.sin(a) * r;
        if (Math.abs(x) < SX + 6 && Math.abs(z) < SZ + 6) continue;
        if (z > SZ && Math.abs(x - 19) < 12) continue;
        d.position.set(x, groundH(x, z) - 0.5, z);
        d.rotation.y = R() * 6;
        d.scale.setScalar(1.1 + R() * 1.5);
        d.updateMatrix();
        im.setMatrixAt(c++, d.matrix);
      }
      for (let i = 0; i < 40; i++) {
        const side = i % 4;
        const t = (Math.floor(i / 4) + 0.5) / 10;
        const x =
          side === 0
            ? -SX + 4 + t * 2 * (SX - 4)
            : side === 1
              ? -SX + 3.5
              : side === 2
                ? SX - 3.5
                : -SX + 4 + t * 2 * (SX - 4);
        const z =
          side === 0
            ? -SZ + 3.5
            : side === 3
              ? SZ - 3.5
              : -SZ + 4 + t * 2 * (SZ - 4);
        if ((k + i) % 2 || (side === 3 && Math.abs(x - 19) < 14)) continue;
        d.position.set(x, 0, z);
        d.rotation.y = R() * 6;
        d.scale.setScalar(0.75 + R() * 0.35);
        d.updateMatrix();
        im.setMatrixAt(c++, d.matrix);
      }
      im.count = c;
      im.castShadow = true;
      im.receiveShadow = true;
      scene.add(im);
    });
  }

  // ---------- 场地、道路、围墙 ----------
  box(SX * 2, 0.7, SZ * 2, M.grass, 0, -0.35, 0, scene, false);
  box(8.5, 0.12, SZ + 44, M.asphalt, 19, 0.06, (SZ - 44) / 2);
  box(8.5, 0.12, 260, M.asphalt, 19, -0.2, SZ + 128, scene, false);
  box(94, 0.12, 7.5, M.asphalt, -31.5, 0.06, 38);
  for (let z = -46; z < SZ; z += 7) {
    box(0.22, 0.02, 3, M.white, 19, 0.13, z, scene, false);
  }
  for (let x = -74; x < 12; x += 7) {
    box(3, 0.02, 0.22, M.white, x, 0.13, 38, scene, false);
  }
  box(56, 0.16, 96, M.slab, 54, 0.08, -8, scene, false);
  {
    const wallM = M.plinth;
    const seg = (w: number, d: number, x: number, z: number) =>
      box(w, 2.3, d, wallM, x, 1.15, z);
    seg(SX * 2, 0.35, 0, -SZ);
    seg(0.35, SZ * 2, -SX, 0);
    seg(0.35, SZ * 2, SX, 0);
    seg(SX + 19 - 6.5, 0.35, (-SX + 12.5) / 2, SZ);
    seg(SX - 19 - 6.5, 0.35, (SX + 25.5) / 2, SZ);
    const post = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.55, 2.6, 0.55),
      M.concrete,
      80
    );
    const d = new THREE.Object3D();
    let c = 0;
    for (let x = -SX; x <= SX; x += 12) {
      for (const z of [-SZ, SZ]) {
        if (z > 0 && Math.abs(x - 19) < 7) continue;
        d.position.set(x, 1.3, z);
        d.updateMatrix();
        post.setMatrixAt(c++, d.matrix);
      }
    }
    for (let z = -SZ + 11.6; z < SZ; z += 11.6) {
      for (const x of [-SX, SX]) {
        d.position.set(x, 1.3, z);
        d.updateMatrix();
        post.setMatrixAt(c++, d.matrix);
      }
    }
    post.count = c;
    post.castShadow = true;
    scene.add(post);
  }

  // ---------- 路灯 ----------
  const lampAt: [number, number][] = [
    [14.2, -42],
    [14.2, -18],
    [14.2, 6],
    [23.8, -30],
    [23.8, -6],
    [23.8, 18],
    [-60, 33.6],
    [-36, 33.6],
    [-12, 33.6],
    [40, -46],
    [74, -8],
    [38, 30],
    [74, 34],
    [-70, -46],
    [-70, 0]
  ];
  {
    const pole = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.13, 6.4, 8),
      M.dark,
      lampAt.length
    );
    const head = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.1, 0.14, 0.42),
      M.lamp,
      lampAt.length
    );
    const pool = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
      poolMat,
      lampAt.length
    );
    const d = new THREE.Object3D();
    lampAt.forEach(([x, z], i) => {
      d.position.set(x, 3.2, z);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      pole.setMatrixAt(i, d.matrix);
      d.position.set(x, 6.4, z);
      d.updateMatrix();
      head.setMatrixAt(i, d.matrix);
      d.position.set(x, 0.22 + i * 0.002, z);
      d.updateMatrix();
      pool.setMatrixAt(i, d.matrix);
    });
    pole.castShadow = true;
    pool.layers.set(0);
    pool.renderOrder = 2;
    scene.add(pole, head, pool);
    (
      [
        [19, -30],
        [19, 12],
        [-36, 36],
        [56, -20],
        [58, 26]
      ] as [number, number][]
    ).forEach(([x, z]) => {
      const l = new THREE.PointLight("#ffd7a3", 0, 70, 1.6);
      l.position.set(x, 7, z);
      scene.add(l);
      lampLights.push(l);
    });
  }

  // ---------- 猪舍 ----------
  type PigDatum = {
    pen: number;
    radius: number;
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    s: number;
    x: number;
    z: number;
    tx: number;
    tz: number;
    yaw: number;
    wait: number;
    sc: number;
    lying: boolean;
  };
  type BarnRuntime = {
    b: V10Barn;
    g: THREE.Group;
    L: number;
    W: number;
    H: number;
    rise: number;
    upper: THREE.Group;
    roof: THREE.Group;
    roofMat: THREE.MeshStandardMaterial;
    ridgeMat: THREE.MeshStandardMaterial;
    inner: THREE.Group;
    fans: THREE.Group[];
    pigs: THREE.InstancedMesh | null;
    pigData: PigDatum[];
    open: number;
    want: number;
    baseColor: THREE.Color;
  };

  const pigGeo = pigGeometry();
  const barnState = new Map<string, BarnRuntime>();
  const stageSize: Record<string, number> = {
    保育: 0.62,
    生长: 0.9,
    育肥: 1.18
  };

  barns.forEach(b => {
    const L = 30 * b.scale[0];
    const W = 19 * b.scale[1];
    const H = 4.1;
    const rise = W * 0.16 + 0.9;
    const [cx, cz] = b.center;
    const id = "barn:" + b.id;
    const g = group(id, cx, cz);

    box(L + 5, 0.14, W + 5, M.concrete, 0, 0.07, 0, g, false);
    box(L, 0.18, W, M.slat, 0, 0.23, 0, g, false);
    for (const s of [-1, 1]) {
      box(L, 1, 0.32, M.plinth, 0, 0.5, (s * W) / 2, g);
      box(0.32, 1, W, M.plinth, (s * L) / 2, 0.5, 0, g);
    }

    const upper = new THREE.Group();
    upper.position.y = 1;
    g.add(upper);
    for (const s of [-1, 1]) {
      box(L, H - 1, 0.26, M.wall, 0, (H - 1) / 2, (s * W) / 2, upper);
    }
    const gable = new THREE.Shape(
      [
        [-W / 2, 0],
        [W / 2, 0],
        [W / 2, H - 1],
        [0, H - 1 + rise],
        [-W / 2, H - 1]
      ].map(p => new THREE.Vector2(p[0], p[1]))
    );
    for (const s of [-1, 1]) {
      const ge = new THREE.ExtrudeGeometry(gable, {
        depth: 0.26,
        bevelEnabled: false
      }).rotateY(Math.PI / 2);
      add(ge, M.wall, (s * L) / 2 - 0.13, 0, 0, upper);
    }

    const nWin = Math.floor((L - 3) / 3.2);
    const win = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.8, 1.05, 0.1),
      M.glass,
      nWin * 2
    );
    const frame = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2, 1.25, 0.06),
      M.trim,
      nWin * 2
    );
    const d = new THREE.Object3D();
    for (let i = 0; i < nWin; i++) {
      for (const s of [-1, 1]) {
        d.position.set(-(nWin - 1) * 1.6 + i * 3.2, 1.65, s * (W / 2 + 0.14));
        d.updateMatrix();
        win.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), d.matrix);
        d.position.z = s * (W / 2 + 0.1);
        d.updateMatrix();
        frame.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), d.matrix);
      }
    }
    upper.add(frame, win);

    const fans: THREE.Group[] = [];
    const nFan = b.fans;
    const fw = Math.min(2.2, (W - 2) / nFan);
    for (let i = 0; i < nFan; i++) {
      const z = (-(nFan - 1) * fw) / 2 + i * fw;
      const f = new THREE.Group();
      f.position.set(L / 2 + 0.16, 1.45, z);
      upper.add(f);
      box(0.22, fw * 0.86, fw * 0.86, M.dark, 0, 0, 0, f);
      add(
        new THREE.TorusGeometry(fw * 0.36, 0.05, 8, 24).rotateY(Math.PI / 2),
        M.steel,
        0.14,
        0,
        0,
        f
      );
      const blades = new THREE.Group();
      blades.position.x = 0.15;
      for (let k = 0; k < 5; k++) {
        const bl = box(
          0.03,
          fw * 0.33,
          fw * 0.11,
          M.steel,
          0,
          0,
          0,
          blades,
          false
        );
        bl.geometry.translate(0, fw * 0.17, 0);
        bl.rotation.x = k * Math.PI * 0.4;
      }
      f.add(blades);
      fans.push(blades);
    }

    for (const s of [-1, 1]) {
      box(
        0.12,
        1.9,
        W * 0.3,
        M.curtain,
        -L / 2 - 0.14,
        1.35,
        s * W * 0.27,
        upper,
        false
      );
    }
    box(0.1, 2.3, 1.5, M.steel, -L / 2 - 0.15, 0.15, 0, upper, false);
    {
      const st = signTexture(b.name, b.stage + "舍");
      disposables.push(st);
      const sm = new THREE.MeshBasicMaterial({ map: st });
      disposables.push(sm);
      const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.12), sm);
      signMesh.position.set(-L / 2 - 0.16, H - 1 + rise * 0.32, 0);
      signMesh.rotation.y = -Math.PI / 2;
      upper.add(signMesh);
    }

    const roof = new THREE.Group();
    roof.position.y = H;
    g.add(roof);
    const roofMat = std({
      map: T.roof,
      bumpMap: T.roofBump,
      bumpScale: 0.5,
      color: profile.roof,
      metalness: 0.5,
      roughness: 0.5,
      transparent: true
    });
    const half = W / 2 + 0.9;
    const sl = Math.hypot(half, rise);
    const ang = Math.atan2(rise, half);
    for (const s of [-1, 1]) {
      const r = box(
        L + 1.8,
        0.16,
        sl,
        roofMat,
        0,
        rise / 2,
        (s * half) / 2,
        roof
      );
      r.rotation.x = s * ang;
    }
    const ridgeMat = std({
      color: "#d5dadc",
      metalness: 0.6,
      roughness: 0.4,
      transparent: true
    });
    box(L + 1.9, 0.22, 0.8, ridgeMat, 0, rise + 0.06, 0, roof);
    for (let x = -L / 2 + 4; x < L / 2 - 2; x += 6) {
      box(1.4, 0.7, 1.2, ridgeMat, x, rise + 0.45, 0, roof);
    }

    const inner = new THREE.Group();
    inner.visible = false;
    g.add(inner);
    const aisle = 1.05;
    const nPen = Math.max(3, Math.round((L - 1.2) / 4.6));
    const pl = (L - 1.2) / nPen;
    const pd = W / 2 - 0.45 - aisle;
    box(L - 0.6, 0.06, aisle * 2, M.concrete, 0, 0.35, 0, inner, false);
    for (const s of [-1, 1]) {
      box(L - 0.8, 0.95, 0.07, M.pen, 0, 0.8, s * aisle, inner);
    }
    const div = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.07, 0.95, pd),
      M.pen,
      (nPen + 1) * 2
    );
    const fd = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.42, 0.2, 0.85, 10),
      M.feeder,
      nPen * 2
    );
    for (let i = 0; i <= nPen; i++) {
      for (const s of [-1, 1]) {
        d.position.set(-L / 2 + 0.6 + i * pl, 0.8, s * (aisle + pd / 2));
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(1);
        d.updateMatrix();
        div.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), d.matrix);
        if (i < nPen) {
          d.position.set(
            -L / 2 + 0.6 + (i + 0.5) * pl,
            0.75,
            s * (aisle + 0.55)
          );
          d.updateMatrix();
          fd.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), d.matrix);
        }
      }
    }
    div.castShadow = true;
    fd.castShadow = true;
    inner.add(div, fd);
    for (const s of [-1, 1]) {
      cyl(
        0.04,
        0.04,
        L - 1,
        M.steel,
        0,
        1.7,
        s * (aisle + pd * 0.6),
        inner
      ).rotation.z = Math.PI / 2;
      box(
        L - 2,
        0.06,
        0.16,
        M.lamp,
        0,
        3.3,
        s * (aisle + pd * 0.45),
        inner,
        false
      );
    }

    // 仅当真实存栏 > 0 时渲染舍内猪只模型，严格匹配真实数据口径
    const pigData: PigDatum[] = [];
    let pigs: THREE.InstancedMesh | null = null;
    if (b.stock > 0) {
      const nPig = THREE.MathUtils.clamp(
        Math.round(b.stock / 18),
        6,
        nPen * 2 * 7
      );
      pigs = new THREE.InstancedMesh(pigGeo, M.pig, nPig);
      const size = stageSize[b.stage] || 0.9;
      for (let i = 0; i < nPig; i++) {
        const pen = i % nPen;
        const s = Math.floor(i / nPen) % 2 ? 1 : -1;
        const rad = 0.85 * size;
        const x0 = -L / 2 + 0.6 + pen * pl + rad;
        const x1 = -L / 2 + 0.6 + (pen + 1) * pl - rad;
        const z0 = aisle + rad + 0.25;
        const z1 = W / 2 - rad - 0.2;
        const slot = Math.floor(i / (nPen * 2));
        const p: PigDatum = {
          pen,
          radius: 0.76 * size,
          x0,
          x1,
          z0,
          z1,
          s,
          x: x0 + (((slot % 2) + 0.5) / 2) * (x1 - x0),
          z: z0 + ((Math.floor(slot / 2) + 0.5) / 4) * (z1 - z0),
          tx: 0,
          tz: 0,
          yaw: R() * 6.28,
          wait: R() * 8,
          sc: size * (0.9 + R() * 0.2),
          lying: R() < 0.18
        };
        p.tx = p.x;
        p.tz = p.z;
        pigData.push(p);
        pigs.setColorAt(
          i,
          new THREE.Color().setHSL(
            0.02 + R() * 0.02,
            0.25 + R() * 0.2,
            0.9 + R() * 0.1
          )
        );
      }
      pigs.castShadow = true;
      pigs.frustumCulled = false;
      inner.add(pigs);
    }

    {
      const sx = -L / 2 - 3.2;
      const sz = -W / 2 + 2.6;
      const sg = new THREE.Group();
      sg.position.set(sx, 0, sz);
      g.add(sg);
      cyl(1.5, 1.5, 4.6, M.silo, 0, 5.1, 0, sg);
      cyl(1.5, 0.35, 2.1, M.silo, 0, 1.75, 0, sg);
      cyl(0.2, 1.5, 0.9, M.silo, 0, 7.85, 0, sg);
      for (const [x, z] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1]
      ]) {
        cyl(0.07, 0.07, 2.9, M.steel, x * 1.25, 1.45, z * 1.25, sg, 6);
      }
      pipe(
        (
          [
            [sx, 0.9, sz],
            [sx + 1.6, 3.2, sz + 0.6],
            [-L / 2 + 1.5, H + rise * 0.55, -W / 4]
          ] as [number, number, number][]
        ).map(([x, y, z]) => [x - sx, y, z - sz]),
        0.13,
        M.steel,
        sg
      );
    }

    barnState.set(id, {
      b,
      g,
      L,
      W,
      H,
      rise,
      upper,
      roof,
      roofMat,
      ridgeMat,
      inner,
      fans,
      pigs,
      pigData,
      open: 0,
      want: 0,
      baseColor: new THREE.Color(profile.roof)
    });

    devices.set(id, {
      group: g,
      center: new THREE.Vector3(cx, 2, cz),
      radius: Math.hypot(L, W) / 2 + 2,
      view: {
        p: [cx + L * 0.22, 26 + W * 0.8, cz + W * 1.0 + 30],
        t: [cx, 1, cz + 1]
      },
      label: [cx, H + rise + 2.4, cz],
      zone: "barn"
    });
  });

  // ---------- 收集沟 ----------
  const zs = barns.length ? barns.map(b => b.center[1]) : [-25, 7];
  const zMax = Math.max(...zs) + 4;
  const trX = 11.2;
  box(
    1.3,
    0.1,
    zMax - -50 + 1,
    M.grate,
    trX,
    0.22,
    (zMax - 50) / 2,
    scene,
    false
  );
  box(
    36 - trX + 1.3,
    0.1,
    1.3,
    M.grate,
    (36 + trX) / 2,
    0.22,
    -50,
    scene,
    false
  );
  barns.forEach(b => {
    const L = 30 * b.scale[0];
    const x0 = b.center[0] + L / 2 + 1;
    if (x0 < trX - 0.6) {
      box(
        trX - x0,
        0.1,
        1,
        M.grate,
        (trX + x0) / 2,
        0.22,
        b.center[1],
        scene,
        false
      );
    }
  });
  strip(
    [
      [trX, zMax],
      [trX, -50],
      [36, -50]
    ],
    1.1,
    t => t.online,
    0.5,
    "#c9a66b"
  );

  // ---------- 集污暂存池 ----------
  const tank = group("tank", 48, -34);
  {
    const w = 24;
    const d = 16;
    const wh = 1.7;
    box(w + 2, 0.3, d + 2, M.concrete, 0, 0.15, 0, tank, false);
    box(w - 0.6, 0.08, d - 0.6, M.dark, 0, 0.34, 0, tank, false);
    for (const s of [-1, 1]) {
      box(w, wh, 0.55, M.concrete, 0, wh / 2 + 0.3, (s * d) / 2, tank);
      box(0.55, wh, d, M.concrete, (s * w) / 2, wh / 2 + 0.3, 0, tank);
    }
    const liquid = add(
      new THREE.PlaneGeometry(w - 0.55, d - 0.55).rotateX(-Math.PI / 2),
      M.slurry,
      0,
      1,
      0,
      tank,
      false
    );
    tank.userData.liquid = liquid;
    box(1.4, 0.12, d + 1, M.grate, 2, wh + 0.42, 0, tank);
    for (const s of [-1, 1]) {
      box(0.05, 1, d + 1, M.steel, 2 + s * 0.7, wh + 0.95, 0, tank, false);
    }
    const ruler = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, wh - 0.1),
      new THREE.MeshBasicMaterial({ map: T.ruler })
    );
    ruler.position.set(-w / 2 + 0.3, wh / 2 + 0.32, -3);
    ruler.rotation.y = Math.PI / 2;
    tank.add(ruler);
    disposables.push(ruler.material);
    cyl(0.07, 0.07, 4.2, M.steel, -w / 2 - 0.1, 2.1, 5, tank, 8);
    box(2.2, 0.08, 0.08, M.steel, -w / 2 + 1, 4.1, 5, tank, false);
    box(0.34, 0.3, 0.34, M.yellow, -w / 2 + 2, 3.9, 5, tank, false);
    const bm = M.beacon.clone();
    disposables.push(bm);
    const beacon = add(
      new THREE.SphereGeometry(0.26, 12, 10),
      bm,
      -w / 2 - 0.1,
      4.4,
      5,
      tank,
      false
    );
    tank.userData.beacon = beacon;
    cyl(0.55, 0.55, 1.3, M.dark, w / 2 - 2, 0.95, -d / 2 - 1, tank);
    devices.set("tank", {
      group: tank,
      center: new THREE.Vector3(48, 1, -34),
      radius: 16,
      view: { p: [68, 26, 0], t: [48, 1, -34] },
      label: [48, 4.6, -34],
      zone: "tank"
    });
  }

  // ---------- 转运泵 ----------
  const pump = group("pump", 40, -19);
  {
    box(5, 3, 4, M.office, 0, 1.5, 0, pump);
    const r = box(
      5.6,
      0.16,
      4.8,
      std({ color: profile.roof, map: T.roof, metalness: 0.5, roughness: 0.5 }),
      0,
      3.2,
      0,
      pump
    );
    r.rotation.x = 0.1;
    box(0.08, 2, 1, M.steel, 2.52, 1, 0.8, pump, false);
    box(2.6, 0.25, 1.4, M.concrete, 4.6, 0.2, 0, pump);
    const motor = cyl(0.42, 0.42, 1.2, M.cab, 4.2, 0.85, 0, pump, 14);
    motor.rotation.z = Math.PI / 2;
    cyl(0.5, 0.5, 0.5, M.steel, 5.2, 0.85, 0, pump, 14).rotation.z =
      Math.PI / 2;
    pump.userData.motor = motor;
    devices.set("pump", {
      group: pump,
      center: new THREE.Vector3(42, 1, -19),
      radius: 6,
      view: { p: [58, 15, -4], t: [43, 1, -19] },
      label: [40, 4.4, -19],
      zone: "tank"
    });
  }
  pipe(
    [
      [52, 1.2, -26.2],
      [52, 0.7, -23],
      [46, 0.7, -19],
      [45.2, 0.9, -19]
    ],
    0.2,
    M.steel,
    scene,
    t => t.online && t.pump,
    2.2
  );

  // ---------- 化粪池与固液处理区 ----------
  const treat = group("treatment", 52, 9);
  {
    const sx = 14;
    const sz = -22;
    for (const [x, z] of [
      [-3, -2.5],
      [3, -2.5],
      [-3, 2.5],
      [3, 2.5]
    ]) {
      cyl(0.12, 0.12, 4.4, M.steel, sx + x, 2.2, sz + z, treat, 8);
    }
    const r = box(
      7.4,
      0.14,
      6.4,
      std({ color: profile.roof, map: T.roof, metalness: 0.5, roughness: 0.5 }),
      sx,
      4.5,
      sz,
      treat
    );
    r.rotation.z = 0.08;
    box(2.4, 1.6, 1.4, M.cab, sx - 0.6, 1.1, sz, treat);
    cyl(0.5, 0.5, 2.4, M.steel, sx - 0.6, 2.1, sz, treat, 12).rotation.z =
      Math.PI / 2;
    add(
      new THREE.ConeGeometry(2, 1.6, 12),
      M.manure,
      sx + 2.6,
      0.9,
      sz + 0.4,
      treat
    );
  }
  const aerators: THREE.Group[] = [];
  if (profile.treatment === "双罐处理") {
    for (const s of [-1, 1]) {
      cyl(6, 6, 7.5, M.tankGreen, s * 7.2, 3.9, 0, treat, 32);
      add(
        new THREE.SphereGeometry(
          6.05,
          32,
          12,
          0,
          Math.PI * 2,
          0,
          Math.PI / 2.6
        ).scale(1, 0.42, 1),
        M.steel,
        s * 7.2,
        7.6,
        0,
        treat
      );
      box(0.6, 7.5, 0.12, M.steel, s * 7.2, 3.9, 6.08, treat, false);
    }
    box(4, 0.14, 1.2, M.grate, 0, 7.4, 0, treat);
    box(3, 2.6, 2.4, M.office, 0, 1.3, 9, treat);
  } else if (profile.treatment === "覆膜贮存") {
    box(31, 0.9, 23, M.concrete, 0, 0.45, 0, treat);
    add(
      new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(
        14.6,
        3.1,
        10.6
      ),
      M.membrane,
      0,
      0.85,
      0,
      treat
    );
    cyl(0.14, 0.14, 3.4, M.steel, 12, 2.6, 8.6, treat, 8);
    cyl(0.3, 0.3, 0.5, M.red, 12, 4.4, 8.6, treat, 10);
  } else {
    for (const s of [-1, 1]) {
      const px = s * 7.6;
      box(14.6, 0.3, 22, M.concrete, px, 0.15, 0, treat, false);
      for (const k of [-1, 1]) {
        box(14.6, 1.25, 0.45, M.concrete, px, 0.9, k * 10.8, treat);
        box(0.45, 1.25, 22, M.concrete, px + k * 7.1, 0.9, 0, treat);
      }
      add(
        new THREE.PlaneGeometry(13.8, 21.2).rotateX(-Math.PI / 2),
        M.pond,
        px,
        1.15,
        0,
        treat,
        false
      );
      for (const z of [-5.5, 5.5]) {
        const a = new THREE.Group();
        a.position.set(px, 1.2, z);
        treat.add(a);
        cyl(0.7, 0.7, 0.3, M.yellow, 0, 0.1, 0, a, 12);
        for (let k = 0; k < 4; k++) {
          const arm = box(2.2, 0.1, 0.3, M.steel, 0, 0.3, 0, a, false);
          arm.rotation.y = (k * Math.PI) / 4;
        }
        const rip = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: "#cfe7dd",
            transparent: true,
            opacity: 0.4,
            depthWrite: false
          })
        );
        a.userData.rip = rip;
        disposables.push(rip.material);
        treat.add(rip);
        rip.position.set(px, 1.18, z);
        aerators.push(a);
      }
    }
  }
  pipe(
    [
      [45.2, 0.9, -19],
      [59, 0.9, -19],
      [64.6, 1.4, -19],
      [64.6, 4, -13]
    ],
    0.18,
    M.steel,
    scene,
    t => t.online && t.pump,
    1.4
  );
  pipe(
    [
      [66, 1.7, -13],
      [60, 1.7, -13],
      [60, 0.7, -6],
      [52, 0.7, -6]
    ],
    0.18,
    M.steel,
    scene,
    t => t.online && t.pump,
    1.4
  );
  devices.set("treatment", {
    group: treat,
    center: new THREE.Vector3(54, 2, 4),
    radius: 22,
    view: { p: [82, 32, 49], t: [52, 1, 4] },
    label: [52, profile.treatment === "双罐处理" ? 11 : 6.2, 9],
    zone: "treatment"
  });

  // ---------- 排口计量区 ----------
  const outlet = group("outlet", 0, 0);
  {
    const pts: [number, number][] = [
      [52, 21],
      [52, 27.5],
      [SX + 3, 27.5]
    ];
    const ch = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1) + 1.6;
      const horizontal = z1 === z2;
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const w = horizontal ? len : 1.6;
      const d = horizontal ? 1.6 : len;
      box(w, 0.12, d, M.dark, mx, 0.2, mz, outlet, false);
      for (const s of [-1, 1]) {
        box(
          horizontal ? len : 0.3,
          0.75,
          horizontal ? 0.3 : len,
          M.concrete,
          mx + (horizontal ? 0 : s * 0.95),
          0.45,
          mz + (horizontal ? s * 0.95 : 0),
          outlet
        );
      }
    };
    ch(52, 20, 52, 27.5);
    ch(52, 27.5, SX + 1, 27.5);
    const wm = M.water.clone();
    wm.bumpMap = T.ripple.clone();
    wm.bumpMap.needsUpdate = true;
    disposables.push(wm, wm.bumpMap);
    outlet.userData.waterMat = wm;
    add(
      new THREE.PlaneGeometry(1.55, 8).rotateX(-Math.PI / 2),
      wm,
      52,
      0.5,
      24,
      outlet,
      false
    );
    add(
      new THREE.PlaneGeometry(SX - 51, 1.55).rotateX(-Math.PI / 2),
      wm,
      (SX + 53) / 2,
      0.5,
      27.5,
      outlet,
      false
    );
    for (const s of [-1, 1]) {
      box(3, 0.8, 0.45, M.concrete, 70, 0.45, 27.5 + s * 0.55, outlet);
    }
    box(1.1, 1.7, 0.7, M.white, 70, 1.6, 29.6, outlet);
    cyl(0.06, 0.06, 3.6, M.steel, 70, 1.8, 30.3, outlet, 8);
    const pv = box(1.6, 0.06, 1, M.dark, 70, 3.7, 30.3, outlet);
    pv.rotation.x = -0.5;
    box(0.5, 0.3, 0.5, M.yellow, 70, 1.4, 27.5, outlet, false);
    strip(pts, 1.1, t => t.online && (t.flow ?? 0) > 0, 2.4, "#8fe9ff");
    devices.set("outlet", {
      group: outlet,
      center: new THREE.Vector3(70, 1, 28),
      radius: 12,
      view: { p: [86, 17, 54], t: [68, 0.5, 27] },
      label: [70, 4.6, 29.6],
      zone: "outlet"
    });
  }

  // ---------- 出猪台、办公、门岗 ----------
  const gate = group("gate", -24, 31);
  {
    box(34, 0.14, 6.6, M.concrete, 4, 0.07, 0, gate, false);
    box(7, 1.25, 4.4, M.concrete, 0, 0.62, 0, gate);
    const ramp = box(6, 0.2, 4.2, M.concrete, -6.2, 0.62, 0, gate);
    ramp.rotation.z = 0.2;
    for (const s of [-1, 1]) {
      box(13, 1.1, 0.08, M.pen, -3, 1.85, s * 2.1, gate);
      cyl(0.1, 0.1, 4.2, M.steel, 2.6, 3.3, s * 2.3, gate, 8);
    }
    box(0.16, 0.16, 4.8, M.steel, 2.6, 5.4, 0, gate);
    const tr = makeVehicle({
      livestock: true,
      metal: M.steel,
      paint: M.cab,
      dark: M.dark,
      glass: M.glass,
      addDisposable: m => disposables.push(m)
    });
    tr.position.set(7.6, 0, 0);
    gate.add(tr);
    devices.set("gate", {
      group: gate,
      center: new THREE.Vector3(-22, 1.5, 31),
      radius: 11,
      view: { p: [-10, 17, 59], t: [-15, 1.5, 31] },
      label: [-24, 6.6, 31],
      zone: "gate"
    });
  }
  {
    const o = group(null, -58, 47);
    box(18, 7.2, 7.5, M.office, 0, 3.6, 0, o);
    box(18.6, 0.35, 8.1, M.trim, 0, 7.35, 0, o);
  }
  {
    const g = group(null, 19, SZ - 4);
    box(3.2, 3, 3.2, M.office, 6.6, 1.5, 1, g);
    box(3.8, 0.2, 3.8, M.trim, 6.6, 3.1, 1, g);
    cyl(0.12, 0.12, 1.1, M.red, 4.6, 0.55, 2.6, g, 8);
    box(8.4, 0.14, 0.14, M.white, 0.4, 1.1, 2.6, g);
    for (const s of [-1, 1]) {
      cyl(0.14, 0.14, 5.2, M.steel, s * 5, 2.6, -5, g, 8);
    }
    box(10.3, 0.3, 0.3, M.steel, 0, 5.2, -5, g);
    const st = signTexture(station.name, "洗消通道");
    disposables.push(st);
    const sm = new THREE.MeshBasicMaterial({ map: st });
    disposables.push(sm);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.5), sm);
    s.position.set(0, 6.2, -4.8);
    s.rotation.y = Math.PI;
    g.add(s);
    const s2 = s.clone();
    s2.rotation.y = 0;
    s2.position.z = -5.2;
    g.add(s2);
  }

  const truck = makeVehicle({
    metal: M.silo,
    paint: M.cab,
    dark: M.dark,
    glass: M.glass,
    addDisposable: m => disposables.push(m)
  });
  scene.add(truck);
  for (const z of [-39, 45]) {
    box(16, 0.13, 16, M.asphalt, 19, 0.065, z, scene, false);
  }
  const routePoints: [number, number][] = [
    [22.2, -39],
    [22.2, -12],
    [22.2, 18],
    [22.2, 45],
    [19, 49],
    [15.8, 45],
    [15.8, 18],
    [15.8, -12],
    [15.8, -39],
    [19, -43]
  ];
  const truckRoute = new THREE.CatmullRomCurve3(
    routePoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal"
  );
  const truckRouteLength = truckRoute.getLength();

  // ---------- 真实分区设备三维点位（摄像机立杆+视锥 / 传感器立杆+信标） ----------
  const camCones = new Map<string, THREE.Mesh>();
  const devHitGeo = new THREE.SphereGeometry(2.2, 10, 8);
  const devHitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(devHitGeo, devHitMat);

  station.zoneDevices.forEach(zd => {
    const [x, y, z] = zd.pos;
    const g = group(zd.key);
    const ledColor = zd.online ? "#35f0c4" : "#8296aa";
    const ledMat = new THREE.MeshBasicMaterial({ color: ledColor });
    disposables.push(ledMat);

    // 地面与立杆底座
    cyl(0.45, 0.55, 0.18, M.concrete, x, 0.09, z, g, 12);
    cyl(0.08, 0.12, y, M.steel, x, y / 2, z, g, 8);

    if (zd.kind === "camera") {
      const head = new THREE.Group();
      head.position.set(x, y, z);
      head.lookAt(...zd.lookAt);
      g.add(head);
      box(0.36, 0.34, 0.92, M.white, 0, 0, 0.35, head);
      box(0.44, 0.07, 1.04, M.dark, 0, 0.21, 0.35, head, false);
      add(
        new THREE.SphereGeometry(0.11, 10, 8),
        ledMat,
        0,
        0.32,
        0.1,
        head,
        false
      );

      const dist = Math.min(
        26,
        Math.hypot(zd.lookAt[0] - x, zd.lookAt[1] - y, zd.lookAt[2] - z)
      );
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(dist * 0.38, dist, 4, 1, true)
          .rotateX(-Math.PI / 2)
          .translate(0, 0, dist / 2)
          .rotateZ(Math.PI / 4),
        new THREE.MeshBasicMaterial({
          color: zd.online ? "#3fe0ff" : "#8296aa",
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      cone.scale.set(1.25, 0.75, 1);
      cone.layers.set(1);
      cone.visible = false;
      head.add(cone);
      disposables.push(cone.material);
      camCones.set(zd.key, cone);
    } else {
      // 环境传感器 / 液位计 / 流量计立杆机箱与状态球
      box(
        0.65,
        0.82,
        0.48,
        zd.kind === "liquid" || zd.kind === "flow" ? M.yellow : M.cyanBox,
        x,
        y - 0.5,
        z,
        g
      );
      const pv = box(0.95, 0.05, 0.7, M.dark, x, y + 0.25, z, g, false);
      pv.rotation.x = -0.4;
      add(
        new THREE.SphereGeometry(0.22, 12, 10),
        ledMat,
        x,
        y + 0.55,
        z,
        g,
        false
      );
    }

    // 增大点击热区，确保鼠标点击三维设备灵敏准确
    const hit = new THREE.Mesh(devHitGeo, devHitMat);
    hit.position.set(x, y * 0.75, z);
    hit.userData.dev = zd.key;
    g.add(hit);

    devices.set(zd.key, {
      group: g,
      center: new THREE.Vector3(x, y * 0.75, z),
      radius: 2.8,
      view: {
        p: [x + 16, Math.max(15, y + 12), z + 22],
        t: [zd.lookAt[0], 1, zd.lookAt[2]]
      },
      label: [x, y + 1.25, z],
      zone: zd.zone,
      isRealDevice: true
    });
  });

  // ---------- 选中框与告警环 ----------
  const frames = new Map<string, THREE.Box3Helper>();
  const rings = new Map<
    string,
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  >();
  devices.forEach((d, id) => {
    const b = d.isRealDevice
      ? new THREE.Box3().setFromCenterAndSize(
          d.center,
          new THREE.Vector3(2.1, 2.6, 2.1)
        )
      : new THREE.Box3().setFromObject(d.group);
    if (id.startsWith("barn:")) b.max.y = Math.min(b.max.y, 9.5);
    const h = new THREE.Box3Helper(b, new THREE.Color("#5fe1ff"));
    const hMat = h.material as THREE.LineBasicMaterial;
    hMat.transparent = true;
    hMat.opacity = 0.9;
    hMat.depthTest = false;
    h.layers.set(1);
    h.visible = false;
    h.renderOrder = 9;
    scene.add(h);
    frames.set(id, h);
    disposables.push(h.geometry, hMat);

    if (d.isRealDevice) return;
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.965, 1, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: "#ffc44d",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false
      })
    );
    r.position.set(d.center.x, 0.5, d.center.z);
    r.userData.r = d.radius;
    r.layers.set(1);
    r.visible = false;
    r.renderOrder = 8;
    scene.add(r);
    rings.set(id, r);
    disposables.push(r.geometry, r.material);
  });

  // ---------- 场景悬浮标签（分区设施 + 真实设备标签） ----------
  labelHost.innerHTML = "";
  type FloatingLabel = {
    id: string;
    el: HTMLButtonElement;
    pos: THREE.Vector3;
    val: HTMLSpanElement;
    zone: "all" | V10ZoneType;
    isDevice: boolean;
    online?: boolean;
  };
  const labels: FloatingLabel[] = [];

  const facilityLabelDefs: [string, string, "all" | V10ZoneType][] = [
    ...barns.map(
      b => ["barn:" + b.id, b.name, "barn"] as [string, string, V10ZoneType]
    ),
    ["tank", "集污池", "tank"],
    ["treatment", `化粪·${profile.treatment}`, "treatment"],
    ["outlet", "排口计量", "outlet"],
    ["gate", "出入栏通道", "gate"]
  ];

  facilityLabelDefs.forEach(([id, name, zone]) => {
    const devTarget = devices.get(id);
    if (!devTarget) return;
    const el = document.createElement("button");
    el.className = "flabel";
    el.dataset.dev = id;
    el.innerHTML = `<i></i><b>${name}</b><span></span>`;
    labelHost.appendChild(el);
    labels.push({
      id,
      el,
      pos: new THREE.Vector3(...devTarget.label),
      val: el.querySelector("span") as HTMLSpanElement,
      zone,
      isDevice: false
    });
  });

  station.zoneDevices.forEach(zd => {
    const devTarget = devices.get(zd.key);
    if (!devTarget) return;
    const el = document.createElement("button");
    el.className = `flabel dev-pin ${zd.online ? "" : "offline"}`;
    el.dataset.dev = zd.key;
    const iconTag = zd.kind === "camera" ? "监控" : "传感";
    el.innerHTML = `<i></i><em>${iconTag}</em><b>${zd.name}</b><span>${zd.summaryText}</span>`;
    labelHost.appendChild(el);
    labels.push({
      id: zd.key,
      el,
      pos: new THREE.Vector3(...devTarget.label),
      val: el.querySelector("span") as HTMLSpanElement,
      zone: zd.zone,
      isDevice: true,
      online: zd.online
    });
  });

  // ---------- 视图状态与相机巡场 ----------
  let selected = "overall";
  let hovered: string | null = null;
  let flight: {
    fp: THREE.Vector3;
    ft: THREE.Vector3;
    tp: THREE.Vector3;
    tt: THREE.Vector3;
    t: number;
    dur: number;
  } | null = null;
  let disposed = false;
  let active = true;
  let last = performance.now();
  let anim = 0;
  let tour = false;
  let tourI = 0;
  let tourT = 0;
  let layer: FarmLayerName = "real";
  let flowOn = true;
  let zoneFilter: "all" | V10ZoneType = "all";
  let showDevices = true;
  let alerts: Record<string, string> = {};
  let labelTick = 0;
  let allOpen = false;

  const zoneViews: Record<
    "all" | V10ZoneType,
    { p: [number, number, number]; t: [number, number, number] }
  > = {
    all: { p: [150, 140, 182], t: [6, 0, 6] },
    barn: { p: [-15, 76, 62], t: [-25, 1, -8] },
    gate: { p: [-4, 24, 68], t: [-20, 1.5, 31] },
    tank: { p: [78, 34, -4], t: [48, 1, -30] },
    treatment: { p: [88, 38, 46], t: [52, 1.5, 8] },
    outlet: { p: [92, 22, 56], t: [68, 0.6, 27.5] }
  };

  const patrol = [
    ...barns.map(b => ({
      id: "barn:" + b.id,
      name: `${b.name} · ${b.stage}舍`,
      note: `存栏 ${b.stock} 头 · 栏舍环境与监控巡检`
    })),
    { id: "tank", name: "集污暂存区", note: "查看池内液位计与暂存设施" },
    {
      id: "treatment",
      name: "化粪处理区",
      note: `${profile.treatment} · 化粪池容量与固液分离`
    },
    { id: "outlet", name: "排口计量区", note: "核查排口流量计与排放记录" },
    { id: "overall", name: "场区总览", note: "复核全部分区设备运行状态" }
  ];

  function flyToPose(
    pose: { p: [number, number, number]; t: [number, number, number] },
    dur = 1.4
  ) {
    if (reduced) {
      camera.position.fromArray(pose.p);
      controls.target.fromArray(pose.t);
      flight = null;
      return;
    }
    flight = {
      fp: camera.position.clone(),
      ft: controls.target.clone(),
      tp: new THREE.Vector3(...pose.p),
      tt: new THREE.Vector3(...pose.t),
      t: 0,
      dur
    };
  }

  function fly(id: string, dur = 1.4) {
    const v = id === "overall" ? zoneViews.all : devices.get(id)?.view;
    if (v) flyToPose(v, dur);
  }

  function setOpen() {
    barnState.forEach((s, id) => {
      s.want = allOpen || selected === id ? 1 : 0;
    });
  }

  function emit() {
    onState({
      selected,
      allOpen,
      tour,
      preset: presetName,
      layer,
      flowOn,
      zoneFilter,
      showDevices,
      pip: selected.startsWith("dev:") ? selected : null
    });
  }

  function stopTour() {
    tour = false;
    onPatrol({ active: false });
    emit();
  }

  function select(
    id: string,
    {
      silent = false,
      keepTour = false
    }: { silent?: boolean; keepTour?: boolean } = {}
  ) {
    if (!keepTour && tour) stopTour();
    if (id === "barn" && barns[0]) id = "barn:" + barns[0].id;
    if (id !== "overall" && !devices.has(id)) return;
    selected = id;
    setOpen();
    fly(id);
    camCones.forEach((cone, key) => {
      cone.visible = key === id;
    });
    if (!silent) onSelect(id);
    emit();
  }

  function enterStop(i: number) {
    tourI = i;
    tourT = 0;
    select(patrol[i].id, { keepTour: true });
  }

  controls.addEventListener("start", () => {
    flight = null;
    if (tour) stopTour();
  });

  // ---------- 鼠标拾取交互 ----------
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  ray.layers.set(0);
  let down: { x: number; y: number } | null = null;
  const pickRoots = [...devices.values()].map(d => d.group);

  function pick(e: PointerEvent): string | null {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    ptr.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1
    );
    ray.setFromCamera(ptr, camera);
    const hits = ray.intersectObjects(pickRoots, true);
    // 优先命中真实设备点位（dev:*），其次命中分区建筑
    let fallbackFacility: string | null = null;
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      let vis = true;
      let dev: string | null = null;
      while (o) {
        if (!o.visible && o.userData.dev == null) vis = false;
        dev = dev || (o.userData.dev as string) || null;
        o = o.parent;
      }
      if (dev && dev.startsWith("dev:")) return dev;
      if (vis && dev && !fallbackFacility) fallbackFacility = dev;
    }
    return fallbackFacility;
  }

  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
      down = null;
      return;
    }
    down = null;
    const id = pick(e);
    if (id) select(id);
  };
  const onMove = (e: PointerEvent) => {
    if (e.buttons) return;
    const id = pick(e);
    if (id !== hovered) {
      hovered = id;
      canvas.style.cursor = id ? "pointer" : "grab";
      camCones.forEach((cone, key) => {
        cone.visible = key === selected || key === hovered;
      });
    }
  };

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointermove", onMove);

  const onLabel = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest(
      ".flabel"
    ) as HTMLElement | null;
    if (b?.dataset.dev) select(b.dataset.dev);
  };
  const onLabelHover = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest(
      ".flabel"
    ) as HTMLElement | null;
    hovered = b?.dataset.dev || null;
    camCones.forEach((cone, key) => {
      cone.visible = key === selected || key === hovered;
    });
  };
  const onLabelOut = () => {
    hovered = null;
    camCones.forEach((cone, key) => {
      cone.visible = key === selected;
    });
  };
  labelHost.addEventListener("click", onLabel);
  labelHost.addEventListener("mouseover", onLabelHover);
  labelHost.addEventListener("mouseout", onLabelOut);

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = 34 * Math.pow(Math.max(1, 16 / 9 / (w / h)), 0.9);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();
  applyPreset(true);
  camera.position.set(70, 430, 110);
  controls.target.set(4, 0, 2);
  fly("overall", 2.4);

  // ---------- 渲染帧循环 ----------
  const dummy = new THREE.Object3D();
  const v3 = new THREE.Vector3();
  dummy.rotation.order = "YXZ";

  function frame(now: number) {
    if (disposed) return;
    requestAnimationFrame(frame);
    const elapsed = Math.max(0, (now - last) / 1000);
    const wall = Math.min(0.1, elapsed);
    last = now;
    if (!active || document.hidden) return;

    const t = read();
    const dt = t.paused || reduced ? 0 : wall;
    anim += dt;

    if (presetT < 1 && presetFrom && presetTo) {
      presetT = Math.min(1, presetT + wall / 1.6);
      const k = smooth(presetT);
      (Object.keys(presetTo) as (keyof PresetConfig)[]).forEach(key => {
        const a = presetFrom![key];
        const b = presetTo![key];
        (P as Record<string, unknown>)[key] =
          typeof a === "number" && typeof b === "number"
            ? a + (b - a) * k
            : "#" +
              new THREE.Color(a as string)
                .lerp(new THREE.Color(b as string), k)
                .getHexString();
      });
      applyPreset(presetT === 1 || Math.abs(presetT - 0.5) < 0.02);
    }

    if (tour) {
      tourT += elapsed;
      if (tourT >= 9) enterStop((tourI + 1) % patrol.length);
      const s = patrol[tourI];
      onPatrol({
        active: true,
        index: tourI,
        total: patrol.length,
        name: s.name,
        note: s.note,
        progress: Math.min(1, tourT / 9)
      });
    }

    if (flight) {
      flight.t = Math.min(1, flight.t + elapsed / flight.dur);
      const k = smooth(smooth(flight.t));
      camera.position.lerpVectors(flight.fp, flight.tp, k);
      controls.target.lerpVectors(flight.ft, flight.tt, k);
      if (flight.t === 1) flight = null;
    } else if (
      selected === "overall" &&
      zoneFilter === "all" &&
      !down &&
      !reduced
    ) {
      const a = wall * 0.01;
      const x = camera.position.x - controls.target.x;
      const z = camera.position.z - controls.target.z;
      camera.position.x = controls.target.x + x * Math.cos(a) - z * Math.sin(a);
      camera.position.z = controls.target.z + x * Math.sin(a) + z * Math.cos(a);
    }
    controls.update();

    barnState.forEach(s => {
      const tele = t.barns.find(b => b.id === s.b.id);
      if (s.open !== s.want) {
        s.open = THREE.MathUtils.clamp(
          s.open + (Math.sign(s.want - s.open) * wall) / 0.8,
          0,
          1
        );
        const k = smooth(s.open);
        s.roof.position.y = s.H + k * 7;
        s.roofMat.opacity = s.ridgeMat.opacity = 1 - k;
        s.roof.visible = k < 0.98;
        s.upper.scale.y = Math.max(0.001, 1 - k);
        s.upper.visible = k < 0.98;
        s.inner.visible = k > 0.02;
        s.roofMat.depthWrite = s.ridgeMat.depthWrite = k < 0.5;
      }
      if (t.online && tele?.fansRunning != null) {
        s.fans.forEach((f, i) => {
          if (i < (tele.fansRunning ?? 0)) f.rotation.x += dt * 9;
        });
      }
      const target =
        layer === "heat" && t.online && tele?.temp != null
          ? heatColor(tele.temp)
          : s.baseColor;
      s.roofMat.color.lerp(target, Math.min(1, wall * 4));

      if (s.open > 0.02 && s.pigs && s.pigData.length) {
        if (dt > 0) {
          for (let i = 0; i < s.pigData.length; i++) {
            for (let j = i + 1; j < s.pigData.length; j++) {
              const a = s.pigData[i];
              const b = s.pigData[j];
              if (a.pen !== b.pen || a.s !== b.s) continue;
              const dx = a.x - b.x;
              const dz = a.z - b.z;
              const dist = Math.hypot(dx, dz);
              const min = a.radius + b.radius;
              if (dist < min && dist > 0.001) {
                const push = (min - dist) * Math.min(1, dt * 4) * 0.5;
                const px = (dx / dist) * push;
                const pz = (dz / dist) * push;
                a.x = THREE.MathUtils.clamp(a.x + px, a.x0, a.x1);
                a.z = THREE.MathUtils.clamp(a.z + pz, a.z0, a.z1);
                b.x = THREE.MathUtils.clamp(b.x - px, b.x0, b.x1);
                b.z = THREE.MathUtils.clamp(b.z - pz, b.z0, b.z1);
              }
            }
          }
        }
        s.pigData.forEach((p, i) => {
          if (p.wait > 0) p.wait -= dt;
          else {
            const dx = p.tx - p.x;
            const dz = p.tz - p.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.08) {
              p.tx = p.x0 + R() * (p.x1 - p.x0);
              p.tz = p.z0 + R() * (p.z1 - p.z0);
              p.wait = 2 + R() * 9;
              p.lying = R() < 0.18;
            } else {
              const sp = (0.5 * dt) / dist;
              p.x += dx * sp;
              p.z += dz * sp;
              const want = Math.atan2(-dz * p.s, dx);
              let dy = want - p.yaw;
              dy = Math.atan2(Math.sin(dy), Math.cos(dy));
              p.yaw += dy * Math.min(1, dt * 4);
              p.lying = false;
            }
          }
          dummy.position.set(p.x, 0.32, p.z * p.s);
          dummy.rotation.set(p.lying && p.wait > 0 ? 1.25 : 0, p.yaw, 0);
          dummy.scale.setScalar(p.sc);
          if (p.lying && p.wait > 0) dummy.position.y = 0.32 + 0.2 * p.sc;
          else {
            dummy.position.y =
              0.32 + Math.abs(Math.sin(anim * 7 + i)) * (p.wait > 0 ? 0 : 0.03);
          }
          dummy.updateMatrix();
          s.pigs!.setMatrixAt(i, dummy.matrix);
        });
        s.pigs.instanceMatrix.needsUpdate = true;
      }
    });

    const lv = t.level ?? 0;
    const liquid = tank.userData.liquid as THREE.Mesh;
    liquid.position.y +=
      (0.45 + (lv / 100) * 1.4 - liquid.position.y) * Math.min(1, wall * 2);
    M.slurry.color.set(t.online ? "#5b4a2d" : "#4a4d4c");
    T.ripple.offset.x = anim * 0.012;
    T.ripple.offset.y = anim * 0.008;
    const warn = t.online && lv >= 80;
    const beacon = tank.userData.beacon as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshBasicMaterial
    >;
    beacon.material.color.set(
      !t.online ? "#6f7f8a" : warn ? "#ffb23d" : "#63e9c6"
    );
    beacon.scale.setScalar(warn ? 1 + Math.abs(Math.sin(anim * 4)) * 0.7 : 1);
    if (t.online && t.pump) {
      (pump.userData.motor as THREE.Mesh).position.y =
        0.85 + Math.sin(anim * 60) * 0.012;
    }
    aerators.forEach((a, i) => {
      if (!t.online) return;
      a.rotation.y += dt * 2.4;
      const r = a.userData.rip as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial
      >;
      const k = (anim * 0.5 + i * 0.37) % 1;
      r.scale.setScalar(1.2 + k * 3.4);
      r.material.opacity = 0.38 * (1 - k);
    });
    const wm = outlet.userData.waterMat as THREE.MeshStandardMaterial;
    wm.opacity = t.online && (t.flow ?? 0) > 0 ? 0.92 : 0.35;
    if (t.online && (t.flow ?? 0) > 0 && wm.bumpMap) {
      wm.bumpMap.offset.x -= dt * 0.5;
    }
    flows.forEach(f => {
      const on = flowOn && f.active(t);
      f.mesh.visible = on;
      if (on) f.tex.offset.x -= dt * f.speed * 0.35;
    });
    {
      const k = ((anim * 1.25) / truckRouteLength) % 1;
      const pos = truckRoute.getPointAt(k);
      const dir = truckRoute.getTangentAt(k);
      truck.position.copy(pos);
      truck.rotation.y = Math.atan2(-dir.z, dir.x);
      (truck.userData.wheels as THREE.Group[]).forEach(w => {
        w.rotation.z = (-anim * 1.25) / 0.64;
      });
    }

    rings.forEach((r, id) => {
      const a = alerts[id] || (id === "tank" && warn ? "#ffc44d" : null);
      r.visible = Boolean(a);
      if (a) {
        const k = (anim * 0.45) % 1;
        r.material.color.set(a);
        r.scale.setScalar(r.userData.r * (0.75 + k * 0.5));
        r.material.opacity = 0.85 * (1 - k);
      }
    });
    frames.forEach((f, id) => {
      f.visible =
        id === hovered || (id === selected && !id.startsWith("barn:"));
      (f.material as THREE.LineBasicMaterial).opacity =
        id === hovered ? 0.95 : 0.65;
    });

    // 投影与防重叠悬浮标牌刷新
    labelTick -= wall;
    const refresh = labelTick <= 0;
    if (refresh) labelTick = 0.5;
    const W = canvas.clientWidth;
    const Hh = canvas.clientHeight;
    const sc =
      Number(
        labelHost.closest(".wuxi-v10-root")?.getAttribute("data-scale") || 1
      ) || 1;
    const margin = (W - 1920 * sc) / 2;

    const placedBoxes: { x: number; y: number }[] = [];
    labels.forEach(l => {
      const zoneMatch = zoneFilter === "all" || l.zone === zoneFilter;
      if (!zoneMatch || (l.isDevice && !showDevices)) {
        l.el.style.visibility = "hidden";
        return;
      }

      v3.copy(l.pos).project(camera);
      const st = barnState.get(l.id);
      const px = (v3.x * 0.5 + 0.5) * W;
      let py = (-v3.y * 0.5 + 0.5) * Hh;
      const hide =
        px < margin + 436 * sc ||
        px > W - margin - 436 * sc ||
        py < 178 * sc ||
        py > Hh - 94 * sc ||
        v3.z > 1 ||
        (st && st.open > 0.5) ||
        camera.position.distanceTo(l.pos) < 18;

      if (hide) {
        l.el.style.visibility = "hidden";
        return;
      }

      // 屏幕空间轻度垂直避让，避免同分区相邻多台设备标签互相遮挡
      if (l.isDevice && l.id !== selected && l.id !== hovered) {
        for (let attempt = 0; attempt < 4; attempt++) {
          const hit = placedBoxes.find(
            b => Math.abs(b.x - px) < 92 * sc && Math.abs(b.y - py) < 25 * sc
          );
          if (!hit) break;
          py -= 26 * sc;
        }
      }
      placedBoxes.push({ x: px, y: py });

      l.el.style.visibility = "visible";
      l.el.style.zIndex =
        l.id === selected
          ? "9"
          : l.id === hovered
            ? "8"
            : l.isDevice
              ? "4"
              : "5";
      l.el.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) scale(${sc}) translate(-50%,-100%)`;
      l.el.classList.toggle("sel", l.id === selected);
      l.el.classList.toggle("hov", l.id === hovered);

      if (refresh && !l.isDevice) {
        const tele = st && t.barns.find(b => b.id === st.b.id);
        let txt = "";
        let cls = "";
        if (st) {
          txt = `${st.b.stock.toLocaleString()} 头${t.online && tele?.temp != null ? " · " + tele.temp.toFixed(1) + "℃" : ""}`;
        } else if (l.id === "tank") {
          txt =
            station.sewageLevel != null
              ? `${station.sewageLevel.toFixed(2)} m`
              : station.dungLevel != null
                ? `${station.dungLevel.toFixed(2)} m`
                : t.online
                  ? "在线"
                  : "离线";
          cls = warn ? "alert" : "";
        } else if (l.id === "treatment") {
          txt =
            station.dungPoolVolume != null
              ? `${station.dungPoolVolume} m³`
              : "处理设施";
        } else if (l.id === "outlet") {
          txt =
            t.flow != null && t.flow > 0
              ? `${t.flow.toFixed(1)} m³/h`
              : `今日 ${station.todayDischarge} m³`;
        } else if (l.id === "gate") {
          txt = `出栏 ${station.out30d} 头`;
        }
        if (alerts[l.id]) cls = alerts[l.id] === "#ff6a4d" ? "danger" : "alert";
        if (!t.online && !st && l.id !== "gate") cls = "offline";
        l.val.textContent = txt;
        l.el.className = `flabel ${cls} ${l.id === selected ? "sel" : ""} ${l.id === hovered ? "hov" : ""}`;
      }
    });

    renderer.setViewport(0, 0, W, Hh);
    renderer.render(scene, camera);
  }

  const resumeClock = () => {
    last = performance.now();
  };
  document.addEventListener("visibilitychange", resumeClock);
  requestAnimationFrame(frame);

  return {
    select,
    focus: (id: string) => fly(id),
    get selected() {
      return selected;
    },
    setZoneFilter(z: "all" | V10ZoneType) {
      zoneFilter = z;
      if (z === "all") {
        selected = "overall";
        setOpen();
      }
      flyToPose(zoneViews[z], 1.3);
      emit();
    },
    toggleDevices(on?: boolean) {
      showDevices = on ?? !showDevices;
      emit();
      return showDevices;
    },
    toggleRoofs() {
      allOpen = !allOpen;
      setOpen();
      if (allOpen && selected === "overall") {
        flight = {
          fp: camera.position.clone(),
          ft: controls.target.clone(),
          tp: new THREE.Vector3(52, 120, 96),
          tt: new THREE.Vector3(-18, 0, 2),
          t: 0,
          dur: 1.4
        };
      }
      emit();
      return allOpen;
    },
    toggleTour(on?: boolean) {
      if (on === tour) return tour;
      if (tour) {
        stopTour();
        return false;
      }
      tour = true;
      enterStop(0);
      emit();
      return true;
    },
    tourStep(dir: number) {
      if (!tour) tour = true;
      enterStop((tourI + dir + patrol.length) % patrol.length);
      emit();
    },
    setPreset(name: FarmPresetName) {
      if (!PRESETS[name] || name === presetName) return;
      presetName = name;
      presetFrom = { ...P };
      presetTo = PRESETS[name];
      presetT = 0;
      emit();
    },
    setLayer(name: FarmLayerName) {
      layer = name;
      emit();
    },
    setFlow(on: boolean) {
      flowOn = on;
      emit();
    },
    setAlerts(a: Record<string, string>) {
      alerts = a || {};
    },
    setActive(a: boolean) {
      active = a;
      last = performance.now();
    },
    dispose() {
      disposed = true;
      document.removeEventListener("visibilitychange", resumeClock);
      controls.dispose();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointermove", onMove);
      labelHost.removeEventListener("click", onLabel);
      labelHost.removeEventListener("mouseover", onLabelHover);
      labelHost.removeEventListener("mouseout", onLabelOut);
      labelHost.innerHTML = "";
      const geos = new Set<THREE.BufferGeometry>();
      scene.traverse(o => {
        const meshObj = o as THREE.Mesh;
        if (meshObj.geometry) geos.add(meshObj.geometry);
        if (meshObj.material) {
          ([] as THREE.Material[])
            .concat(meshObj.material)
            .forEach(m => m.dispose?.());
        }
      });
      geos.forEach(g => g.dispose());
      disposables.forEach(d => d.dispose?.());
      envRT?.dispose();
      pmrem.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
    }
  };
}
