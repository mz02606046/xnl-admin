// 巫溪县域边界（DataV 500238）投影到三维场景坐标：x 向东，z 向南，1 单位约 0.5 km
import boundaryRaw from "./assets/wuxi-boundary.geojson?raw";

type GeoFeatureCollection = {
  features: {
    geometry: {
      coordinates: number[][][][];
    };
  }[];
};

const boundary = JSON.parse(boundaryRaw) as GeoFeatureCollection;

const LON0 = 109.3385;
const LAT0 = 31.481;
const K = 240 / (1.2877 * Math.cos((LAT0 * Math.PI) / 180));
const KX = K * Math.cos((LAT0 * Math.PI) / 180);

export const projectLonLat = (lon: number, lat: number): [number, number] => [
  (lon - LON0) * KX,
  -(lat - LAT0) * K
];

const rings = boundary.features[0].geometry.coordinates.map(p => p[0]);
const main = rings.reduce((a, b) => (b.length > a.length ? b : a));

export const ring: [number, number][] = main.map(([lon, lat]) =>
  projectLonLat(lon, lat)
);

export const bounds = ring.reduce(
  (b, [x, z]) => ({
    minX: Math.min(b.minX, x),
    maxX: Math.max(b.maxX, x),
    minZ: Math.min(b.minZ, z),
    maxZ: Math.max(b.maxZ, z)
  }),
  { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 }
);

export function insideCounty(x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      hit = !hit;
    }
  }
  return hit;
}

// 当数据库养殖场未录入经纬度或经纬度异常时的县内兜底分布点位
const FALLBACK_COORDS: [number, number][] = [
  [109.45, 31.46],
  [109.52, 31.56],
  [109.16, 31.52],
  [109.72, 31.45],
  [109.55, 31.36],
  [108.98, 31.46],
  [109.28, 31.38],
  [109.81, 31.41]
];

export function resolveFarmSceneCoord(
  lon: number | undefined | null,
  lat: number | undefined | null,
  index: number
): [number, number] {
  if (
    typeof lon === "number" &&
    typeof lat === "number" &&
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon > 108.4 &&
    lon < 110.3 &&
    lat > 31.0 &&
    lat < 31.95
  ) {
    return projectLonLat(lon, lat);
  }
  const [fLon, fLat] = FALLBACK_COORDS[index % FALLBACK_COORDS.length];
  return projectLonLat(fLon, fLat);
}

/**
 * 防止相邻极近的场站（如相距 1~2 km 的全福、杰应）在全县三维沙盘上立杆与悬浮标牌重叠
 */
export function spreadCloseSites<T extends { x: number; z: number }>(
  items: T[],
  minDist = 24
): T[] {
  const cloned = items.map(item => ({ ...item }));
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;

  for (let iter = 0; iter < 28; iter++) {
    let moved = false;
    for (let i = 0; i < cloned.length; i++) {
      for (let j = i + 1; j < cloned.length; j++) {
        const a = cloned[i];
        const b = cloned[j];
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let dist = Math.hypot(dx, dz);
        if (dist < 0.01) {
          const angle = ((i + j + 1) * 2.1) % (Math.PI * 2);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          dist = 1;
        }
        if (dist < minDist) {
          const push = (minDist - dist) * 0.52;
          const ux = dx / dist;
          const uz = dz / dist;
          const ax = a.x - ux * push;
          const az = a.z - uz * push;
          const bx = b.x + ux * push;
          const bz = b.z + uz * push;
          if (insideCounty(ax, az)) {
            a.x = ax;
            a.z = az;
          } else {
            a.x += (cx - a.x) * 0.08;
            a.z += (cz - a.z) * 0.08;
          }
          if (insideCounty(bx, bz)) {
            b.x = bx;
            b.z = bz;
          } else {
            b.x += (cx - b.x) * 0.08;
            b.z += (cz - b.z) * 0.08;
          }
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return cloned;
}
