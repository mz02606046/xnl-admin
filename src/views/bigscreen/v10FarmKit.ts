// 场区模型用到的程序贴图与零件。全部本地生成，不依赖外部资源。
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const rng = (seed: number) => (): number =>
  (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  rx = 1,
  ry = 1,
  color = true
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function speckle(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  n: number,
  lo: number,
  hi: number,
  a: number,
  r = rng(7)
) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(lo + r() * (hi - lo));
    g.fillStyle = `rgba(${v},${v},${v},${a * (0.4 + r() * 0.6)})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2);
  }
}

export type FarmTextures = Record<
  | "concrete"
  | "asphalt"
  | "grass"
  | "roof"
  | "roofBump"
  | "wall"
  | "slat"
  | "curtain"
  | "silo"
  | "grate"
  | "chevron"
  | "ripple"
  | "pool"
  | "ruler"
  | "sludge",
  THREE.CanvasTexture
>;

export function makeTextures(): FarmTextures {
  const concrete = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#9a9d98";
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 9000, 70, 210, 0.16);
      g.strokeStyle = "rgba(40,44,44,.35)";
      g.lineWidth = 2;
      g.strokeRect(0, 0, w, h);
      const r = rng(3);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = `rgba(50,48,40,${0.04 + r() * 0.05})`;
        g.beginPath();
        g.ellipse(
          r() * w,
          r() * h,
          20 + r() * 50,
          10 + r() * 30,
          r() * 3,
          0,
          7
        );
        g.fill();
      }
    },
    4,
    4
  );
  const asphalt = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#3a3d40";
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 14000, 20, 120, 0.22);
    },
    6,
    6
  );
  const grass = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#5a7442";
      g.fillRect(0, 0, w, h);
      const r = rng(11);
      for (let i = 0; i < 16000; i++) {
        const k = r();
        g.fillStyle = `rgba(${40 + k * 70},${80 + k * 80},${30 + k * 40},.22)`;
        g.fillRect(r() * w, r() * h, 1 + r() * 2, 2 + r() * 4);
      }
    },
    14,
    10
  );
  const roofDraw = (g: CanvasRenderingContext2D, w: number, h: number) => {
    for (let x = 0; x < w; x += 16) {
      const gr = g.createLinearGradient(x, 0, x + 16, 0);
      gr.addColorStop(0, "#8f8f8f");
      gr.addColorStop(0.45, "#ffffff");
      gr.addColorStop(0.55, "#f2f2f2");
      gr.addColorStop(1, "#7c7c7c");
      g.fillStyle = gr;
      g.fillRect(x, 0, 16, h);
    }
    speckle(g, w, h, 2500, 60, 200, 0.08);
    g.fillStyle = "rgba(0,0,0,.18)";
    for (let y = 0; y < h; y += 128) g.fillRect(0, y, w, 2);
  };
  const roof = canvasTex(256, 256, roofDraw, 3, 1);
  const roofBump = canvasTex(256, 256, roofDraw, 3, 1, false);
  const wall = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#f1f0ea";
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        g.fillStyle = "rgba(0,0,0,.10)";
        g.fillRect(x, 0, 1.5, h);
        g.fillStyle = "rgba(255,255,255,.5)";
        g.fillRect(x + 2, 0, 1, h);
      }
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.55, "rgba(60,50,30,0)");
      gr.addColorStop(1, "rgba(60,50,30,.22)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      speckle(g, w, h, 2500, 90, 200, 0.06);
    },
    5,
    1
  );
  const slat = canvasTex(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = "#b5b1a4";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        g.fillStyle = "#4e4f49";
        g.fillRect(0, y, w, 2);
      }
      for (let x = 0; x < w; x += 42) {
        g.fillStyle = "#8b8a80";
        g.fillRect(x, 0, 2, h);
      }
      speckle(g, w, h, 1500, 60, 150, 0.12);
    },
    8,
    5
  );
  const curtain = canvasTex(
    64,
    64,
    (g, w, h) => {
      g.fillStyle = "#6d5a41";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = "rgba(0,0,0,.35)";
      for (let i = 0; i < w; i += 6) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, h);
        g.moveTo(0, i);
        g.lineTo(w, i);
        g.stroke();
      }
    },
    3,
    2
  );
  const silo = canvasTex(
    64,
    128,
    (g, w, h) => {
      g.fillStyle = "#d9dee0";
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        g.fillStyle = "rgba(0,0,0,.16)";
        g.fillRect(0, y, w, 2);
        g.fillStyle = "rgba(255,255,255,.5)";
        g.fillRect(0, y + 2, w, 1.5);
      }
    },
    4,
    3
  );
  const grate = canvasTex(
    64,
    64,
    (g, w, h) => {
      g.fillStyle = "#2b3033";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#6f777b";
      for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h);
      g.fillRect(0, 0, w, 3);
    },
    1,
    12
  );
  const chevron = canvasTex(64, 32, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 6;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(20, 5);
    g.lineTo(40, 16);
    g.lineTo(20, 27);
    g.stroke();
  });
  const ripple = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = "#808080";
      g.fillRect(0, 0, w, h);
      const r = rng(5);
      for (let i = 0; i < 260; i++) {
        const v = 90 + r() * 80;
        g.strokeStyle = `rgba(${v},${v},${v},.5)`;
        g.lineWidth = 1 + r() * 2;
        g.beginPath();
        const x = r() * w;
        const y = r() * h;
        g.ellipse(x, y, 8 + r() * 26, 2 + r() * 5, 0, 0, 7);
        g.stroke();
      }
    },
    3,
    2,
    false
  );
  const pool = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,214,150,.9)");
    gr.addColorStop(0.35, "rgba(255,200,130,.35)");
    gr.addColorStop(1, "rgba(255,190,120,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const ruler = canvasTex(32, 256, (g, w, h) => {
    g.fillStyle = "#f4f4f0";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#c73a2e";
    g.fillRect(0, 0, w, h * 0.2);
    g.fillStyle = "#1c2a33";
    for (let i = 0; i <= 20; i++) {
      g.fillRect(0, (i * h) / 20 - 1, i % 5 ? 12 : 22, 2);
    }
  });
  ruler.wrapS = ruler.wrapT = THREE.ClampToEdgeWrapping;
  const sludge = canvasTex(128, 128, g => {
    const r = rng(9);
    for (let i = 0; i < 26; i++) {
      const x = 20 + r() * 88;
      const y = 20 + r() * 88;
      const s = 8 + r() * 22;
      const gr = g.createRadialGradient(x, y, 0, x, y, s);
      gr.addColorStop(0, "rgba(38,28,14,.85)");
      gr.addColorStop(1, "rgba(38,28,14,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
  });

  return {
    concrete,
    asphalt,
    grass,
    roof,
    roofBump,
    wall,
    slat,
    curtain,
    silo,
    grate,
    chevron,
    ripple,
    pool,
    ruler,
    sludge
  };
}

export function signTexture(text: string, sub = ""): THREE.CanvasTexture {
  return canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = "#0e3a55";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d9e8ef";
    g.lineWidth = 6;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = "#f2f7f9";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font =
      '700 68px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
    g.fillText(text.slice(0, 8), w / 2, sub ? 62 : 84);
    if (sub) {
      g.font =
        '500 34px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      g.fillStyle = "#a9cbdc";
      g.fillText(sub, w / 2, 122);
    }
  });
}

const tint = (geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return geo;
};

export function pigGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.CapsuleGeometry(0.27, 0.62, 6, 12)
    .rotateZ(Math.PI / 2)
    .translate(0, 0.46, 0);
  body.scale(1, 1, 1.05);
  parts.push(tint(body, "#eab5ac"));
  parts.push(
    tint(
      new THREE.SphereGeometry(0.21, 12, 10).translate(0.6, 0.5, 0),
      "#ecbab1"
    )
  );
  parts.push(
    tint(
      new THREE.CylinderGeometry(0.085, 0.1, 0.16, 10)
        .rotateZ(Math.PI / 2)
        .translate(0.82, 0.46, 0),
      "#d99a93"
    )
  );
  for (const s of [-1, 1]) {
    parts.push(
      tint(
        new THREE.ConeGeometry(0.08, 0.16, 6)
          .rotateX(s * 0.5)
          .translate(0.56, 0.72, s * 0.13),
        "#d99a93"
      )
    );
  }
  for (const [x, z] of [
    [0.34, 0.15],
    [0.34, -0.15],
    [-0.3, 0.15],
    [-0.3, -0.15]
  ]) {
    parts.push(
      tint(
        new THREE.CylinderGeometry(0.06, 0.05, 0.3, 6).translate(x, 0.15, z),
        "#dba59c"
      )
    );
  }
  parts.push(
    tint(
      new THREE.TorusGeometry(0.06, 0.018, 5, 10, 4.5)
        .rotateY(Math.PI / 2)
        .translate(-0.64, 0.56, 0),
      "#d99a93"
    )
  );
  return mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)));
}

export function treeGeometry(kind = 0): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    tint(
      new THREE.CylinderGeometry(0.22, 0.32, 2.2, 6).translate(0, 1.1, 0),
      "#4a3a2a"
    )
  ];
  if (kind === 0) {
    (
      [
        [2.1, 3.4, 2.6, "#2f5236"],
        [1.65, 3, 4.4, "#33593a"],
        [1.1, 2.6, 6.1, "#3a6341"]
      ] as [number, number, number, string][]
    ).forEach(([r, h, y, c]) =>
      parts.push(tint(new THREE.ConeGeometry(r, h, 8).translate(0, y, 0), c))
    );
  } else {
    parts.push(
      tint(
        new THREE.IcosahedronGeometry(2.3, 1)
          .scale(1, 1.15, 1)
          .translate(0, 4.2, 0),
        "#3d6a3c"
      )
    );
    parts.push(
      tint(
        new THREE.IcosahedronGeometry(1.6, 1).translate(1.1, 5.2, 0.5),
        "#467643"
      )
    );
    parts.push(
      tint(
        new THREE.IcosahedronGeometry(1.5, 1).translate(-1, 5, -0.6),
        "#35603a"
      )
    );
  }
  return mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)));
}

export function noise2(x: number, z: number): number {
  const h = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  return (
    (h(xi, zi) * (1 - u) + h(xi + 1, zi) * u) * (1 - v) +
    (h(xi, zi + 1) * (1 - u) + h(xi + 1, zi + 1) * u) * v
  );
}
