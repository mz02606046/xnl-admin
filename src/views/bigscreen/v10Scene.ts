// 县域三维场景：沿用 V10 巫溪山地底图，按县界挤出成立体板块，支持动态更新真实场站点位与完整销毁清理
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { bounds, ring } from "./v10Geo";
import terrainUrl from "./assets/county-terrain.jpg";

export type CountySitePoint = {
  id: string;
  x: number;
  z: number;
  color: string;
  online: boolean;
  height?: number;
};

type MarkerEntry = {
  s: CountySitePoint;
  g: THREE.Group;
  hit: THREE.Mesh;
  base: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  rim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  pulse: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  stem: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  head: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  headRim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  dot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  phase: number;
  appear: number;
  delay: number;
  k: number;
  spot?: boolean;
  top: THREE.Vector3;
  basePos: THREE.Vector3;
};

const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const DEPTH = 7;
const TOP = DEPTH;
const STEM_H = 6.5;

export function createCountyScene(
  canvas: HTMLCanvasElement,
  initialSites: CountySitePoint[],
  {
    onPick,
    onHover
  }: {
    onPick?: (id: string) => void;
    onHover?: (id: string | null) => void;
  } = {}
) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 1, 3000);
  const disposables: { dispose: () => void }[] = [];

  // ---- 县域立体板块 ----
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const W = bounds.maxX - bounds.minX;
  const imgH = W / (1681 / 936);
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH,
    bevelEnabled: false,
    curveSegments: 1
  });
  geo.rotateX(-Math.PI / 2);
  disposables.push(geo);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(
      i,
      (pos.getX(i) - bounds.minX) / W,
      0.5 - (pos.getZ(i) - cz) / imgH
    );
  }

  const tex = new THREE.TextureLoader().load(terrainUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  disposables.push(tex);

  const topMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: tex },
      uFocus: { value: new THREE.Vector3(0, 0, 0) },
      uDim: { value: 0 }
    },
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uFocus; uniform float uDim; varying vec2 vUv; varying vec3 vP;
      void main(){ vec3 c=texture2D(uMap,vUv).rgb; c=mix(c,vec3(.02,.23,.29),.12);
        float d=distance(vP.xz,uFocus.xy); c*=mix(1.,mix(.5,1.08,smoothstep(uFocus.z*1.25,uFocus.z*.6,d)),uDim);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const sideMat = new THREE.ShaderMaterial({
    vertexShader: `varying float vY; void main(){ vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float vY; void main(){ float t=vY/${DEPTH.toFixed(1)};
      vec3 c=mix(vec3(.024,.137,.224),vec3(.075,.247,.376),t);
      float band=0.; for(int i=1;i<5;i++){ band+=1.-smoothstep(0.,.035,abs(t-float(i)*.2)); }
      c+=vec3(.08,.42,.59)*band*.22; gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  });
  disposables.push(topMat, sideMat);

  const county = new THREE.Mesh(geo, [topMat, sideMat]);
  scene.add(county);

  // 县界描边
  const edgePts: number[] = [];
  ring.concat([ring[0]]).forEach(([x, z]) => edgePts.push(x, TOP + 0.05, z));
  const edgeMats: LineMaterial[] = [];
  const addEdge = (width: number, color: string, opacity: number) => {
    const g = new LineGeometry();
    g.setPositions(edgePts);
    const m = new LineMaterial({
      color: new THREE.Color(color).getHex(),
      linewidth: width,
      transparent: opacity < 1,
      opacity,
      depthWrite: false
    });
    edgeMats.push(m);
    disposables.push(g, m);
    const l = new Line2(g, m);
    l.computeLineDistances();
    scene.add(l);
    return l;
  };
  addEdge(4, "#48caff", 0.12);
  addEdge(1.6, "#63d9ff", 0.86);

  {
    const p: number[] = [];
    ring.concat([ring[0]]).forEach(([x, z]) => p.push(x, 0.02, z));
    const g = new LineGeometry();
    g.setPositions(p);
    const m = new LineMaterial({
      color: new THREE.Color("#1a6f98").getHex(),
      linewidth: 1.2
    });
    edgeMats.push(m);
    disposables.push(g, m);
    scene.add(new Line2(g, m));
  }

  // ---- 场站标记（支持动态刷新） ----
  const markers = new Map<string, MarkerEntry>();
  const hits: THREE.Mesh[] = [];
  const ringGeo = new THREE.RingGeometry(1.25, 1.65, 40).rotateX(-Math.PI / 2);
  const pulseGeo = new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
  const discGeo = new THREE.CircleGeometry(1.25, 40).rotateX(-Math.PI / 2);
  const stemGeo = new THREE.CylinderGeometry(0.13, 0.13, STEM_H, 8).translate(
    0,
    STEM_H / 2,
    0
  );
  const headGeo = new THREE.SphereGeometry(0.95, 24, 16);
  const headRimGeo = new THREE.TorusGeometry(0.98, 0.2, 8, 32);
  const dotGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const hitGeo = new THREE.CylinderGeometry(
    3.6,
    3.6,
    STEM_H + 4.5,
    8
  ).translate(0, (STEM_H + 4.5) / 2, 0);
  disposables.push(
    ringGeo,
    pulseGeo,
    discGeo,
    stemGeo,
    headGeo,
    headRimGeo,
    dotGeo,
    hitGeo
  );

  function clearMarkers() {
    markers.forEach(m => {
      scene.remove(m.g);
      scene.remove(m.hit);
      [
        m.base.material,
        m.rim.material,
        m.pulse.material,
        m.stem.material,
        m.head.material,
        m.headRim.material,
        m.dot.material,
        m.hit.material as THREE.Material
      ].forEach(mat => mat.dispose());
    });
    markers.clear();
    hits.length = 0;
  }

  function setSites(sites: CountySitePoint[], immediate = false) {
    clearMarkers();
    sites.forEach((s, i) => {
      const g = new THREE.Group();
      g.position.set(s.x, TOP + 0.08, s.z);
      const col = new THREE.Color(s.color);
      const base = new THREE.Mesh(
        discGeo,
        new THREE.MeshBasicMaterial({
          color: "#063147",
          transparent: true,
          opacity: 0.85,
          depthWrite: false
        })
      );
      const rim = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          depthWrite: false
        })
      );
      const pulse = new THREE.Mesh(
        pulseGeo,
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0,
          depthWrite: false
        })
      );
      const stem = new THREE.Mesh(
        stemGeo,
        new THREE.MeshBasicMaterial({ color: col })
      );
      const head = new THREE.Mesh(
        headGeo,
        new THREE.MeshBasicMaterial({ color: "#103c4e" })
      );
      head.position.y = STEM_H + 0.6;
      const headRim = new THREE.Mesh(
        headRimGeo,
        new THREE.MeshBasicMaterial({ color: col })
      );
      headRim.position.y = head.position.y;
      const dot = new THREE.Mesh(
        dotGeo,
        new THREE.MeshBasicMaterial({ color: col })
      );
      dot.position.y = head.position.y;
      g.add(base, rim, pulse, stem, head, headRim, dot);
      g.scale.setScalar(immediate ? 1 : 0.001);
      scene.add(g);

      const hit = new THREE.Mesh(
        hitGeo,
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.copy(g.position);
      hit.userData.id = s.id;
      scene.add(hit);
      hits.push(hit);

      markers.set(s.id, {
        s,
        g,
        hit,
        base,
        rim,
        pulse,
        stem,
        head,
        headRim,
        dot,
        phase: i * 0.53,
        appear: immediate ? 1 : 0,
        delay: immediate ? 0 : 0.35 + i * 0.1,
        k: 1,
        top: new THREE.Vector3(s.x, TOP + STEM_H + 2.2, s.z),
        basePos: new THREE.Vector3(s.x, TOP, s.z)
      });
    });
  }

  if (initialSites.length) {
    setSites(initialSites);
  }

  // ---- 相机与飞行 ----
  type CamPose = {
    tx: number;
    ty: number;
    tz: number;
    r: number;
    el: number;
    az: number;
  };
  const HOME: CamPose = { tx: cx, ty: 0, tz: cz + 6, r: 520, el: 1.0, az: 0 };
  const cam: CamPose = { tx: cx, ty: 0, tz: cz, r: 640, el: 1.3, az: 0 };
  const goal: CamPose = { ...HOME };
  let active = true;
  let disposed = false;
  let focusId: string | null = null;
  let zoom = 1;
  let userAz = 0;
  let last = performance.now();
  let time = 0;
  let paused = false;
  let frameCb: ((dt: number) => void) | null = null;
  let flyFrom: CamPose | null = null;
  let flyT = 1;
  let flyDur = 2;

  const fly = (to: CamPose, dur: number) => {
    if (reduced) {
      Object.assign(cam, to);
      Object.assign(goal, to);
      flyT = 1;
      return;
    }
    flyFrom = { ...cam };
    Object.assign(goal, to);
    flyT = 0;
    flyDur = dur;
  };
  fly(HOME, 2.2);

  function focus(id: string | null) {
    focusId = id;
    userAz = 0;
    zoom = 1;
    if (!id) {
      topMat.uniforms.uDim.value = 0;
      return fly(HOME, 1.6);
    }
    const m = markers.get(id);
    if (!m) return;
    topMat.uniforms.uFocus.value.set(m.basePos.x, m.basePos.z, 30);
    fly(
      {
        tx: m.basePos.x,
        ty: TOP,
        tz: m.basePos.z + 2,
        r: 235,
        el: 0.95,
        az: 0
      },
      1.6
    );
  }

  function applyCamera() {
    const az = cam.az + userAz;
    const r = cam.r * zoom;
    const ce = Math.cos(cam.el);
    camera.position.set(
      cam.tx + Math.sin(az) * ce * r,
      cam.ty + Math.sin(cam.el) * r,
      cam.tz + Math.cos(az) * ce * r
    );
    camera.lookAt(cam.tx, cam.ty, cam.tz);
  }

  // ---- 交互 ----
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let down: { x: number; az: number } | null = null;
  let moved = false;

  const pickAt = (e: PointerEvent): string | null => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    mouse.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1
    );
    ray.setFromCamera(mouse, camera);
    return (
      (ray.intersectObjects(hits)[0]?.object.userData.id as string) || null
    );
  };

  const onPointerDown = (e: PointerEvent) => {
    down = { x: e.clientX, az: userAz };
    moved = false;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (down) {
      const dx = e.clientX - down.x;
      if (Math.abs(dx) > 4) moved = true;
      userAz = THREE.MathUtils.clamp(down.az - dx * 0.003, -0.9, 0.9);
    } else if (e.target === canvas) {
      const id = pickAt(e);
      canvas.style.cursor = id ? "pointer" : "grab";
      onHover?.(id);
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    if (down && !moved && e.target === canvas) {
      const id = pickAt(e);
      if (id) onPick?.(id);
    }
    down = null;
  };
  const onWheel = (e: globalThis.WheelEvent) => {
    e.preventDefault();
    zoom = THREE.MathUtils.clamp(
      zoom * (1 + Math.sign(e.deltaY) * 0.08),
      0.6,
      1.4
    );
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = 30 * Math.pow(Math.max(1, 16 / 9 / (w / h)), 0.9);
    camera.updateProjectionMatrix();
    edgeMats.forEach(m => m.resolution.set(w, h));
  }
  window.addEventListener("resize", resize);
  resize();

  const v = new THREE.Vector3();
  const screen = (vec: THREE.Vector3 | undefined) => {
    if (!vec) return { x: -9999, y: -9999, visible: false };
    v.copy(vec).project(camera);
    return {
      x: (v.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-v.y * 0.5 + 0.5) * canvas.clientHeight,
      visible: v.z < 1
    };
  };

  function update(dt: number) {
    time += dt;
    if (flyT < 1 && flyFrom) {
      flyT = Math.min(1, flyT + dt / flyDur);
      const k = ease(flyT);
      (Object.keys(goal) as (keyof CamPose)[]).forEach(key => {
        cam[key] = flyFrom![key] + (goal[key] - flyFrom![key]) * k;
      });
    }
    if (focusId) {
      topMat.uniforms.uDim.value = Math.min(
        1,
        topMat.uniforms.uDim.value + dt * 1.5
      );
    }
    markers.forEach((m, id) => {
      if (time > m.delay && m.appear < 1) {
        m.appear = Math.min(1, m.appear + dt / 0.6);
        const k = 1 - Math.pow(1 - m.appear, 3);
        m.g.scale.setScalar(k * m.k);
      }
      const target = focusId && id !== focusId ? 0.55 : 1;
      m.k += (target - m.k) * Math.min(1, dt * 4);
      if (m.appear >= 1) {
        m.g.scale.setScalar(m.k * (m.spot ? 1.18 : 1));
      }
      if (m.s.online !== false && !reduced) {
        const t = ((time + m.phase) % 3) / 3;
        m.pulse.scale.setScalar(1.6 + t * 3.4);
        m.pulse.material.opacity =
          (1 - t) * 0.5 * (focusId && id !== focusId ? 0.3 : 1);
      }
      m.top.y = TOP + (STEM_H + 2.2) * m.g.scale.y;
    });
  }

  function frame(now: number) {
    if (disposed) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!active) return;
    if (!paused) update(dt);
    applyCamera();
    renderer.render(scene, camera);
    frameCb?.(dt);
  }
  requestAnimationFrame(frame);

  return {
    focus,
    resize,
    screen,
    setSites,
    top: (id: string) => markers.get(id)?.top,
    setColor(id: string, color: string) {
      const m = markers.get(id);
      if (!m) return;
      [m.rim, m.pulse, m.stem, m.headRim, m.dot].forEach(o =>
        o.material.color.set(color)
      );
    },
    spotlight(id: string | null) {
      markers.forEach((m, k) => {
        m.spot = k === id;
      });
    },
    setPaused(p: boolean) {
      paused = p;
    },
    setActive(a: boolean) {
      active = a;
      if (a) last = performance.now();
    },
    onFrame(cb: (dt: number) => void) {
      frameCb = cb;
    },
    resetView() {
      focus(null);
    },
    skipIntro() {
      flyT = 1;
      Object.assign(cam, goal);
      time = 3;
      markers.forEach(m => {
        m.appear = 1;
        m.g.scale.setScalar(1);
      });
    },
    dispose() {
      disposed = true;
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", resize);
      clearMarkers();
      disposables.forEach(d => d.dispose());
      renderer.dispose();
    }
  };
}
