import {
  type BizAlert,
  type BizDevice,
  type BizEntryExitRecord,
  type BizEnvData,
  type BizFarm,
  type BizPen,
  type BizSewageData,
  type BizWorkOrder,
  type MonitorFactorItem,
  type VideoPointVo,
  getAirDataLatest,
  getAirDataTrend,
  getAlerts,
  getDashboardOverview,
  getDeviceFactorTrend,
  getDeviceLatestFactors,
  getDevicesPage,
  getEntryExitRecords,
  getFarmOptions,
  getFarmPens,
  getFarmsPage,
  getSewageDataPage,
  getSewageLatest,
  getSewageSummary,
  getVideoPointsByFarm,
  getWorkOrders
} from "@/api/bigscreen";
import { resolveFarmSceneCoord, spreadCloseSites } from "./v10Geo";

export const ALERT_TYPE_MAP: Record<number, string> = {
  1: "猪舍温度偏高",
  2: "猪舍温度偏低",
  3: "猪舍湿度偏高",
  4: "猪舍湿度偏低",
  5: "氨气浓度超标",
  6: "硫化氢浓度超标",
  7: "污水池液位预警",
  8: "集污池容量预警",
  9: "疑似偷排",
  10: "日排放量超标",
  11: "存栏数据未上报",
  12: "存栏异常波动",
  13: "进出栏数据不平衡"
};

export const AIR_ALERT_TYPES = [1, 2, 3, 4, 5, 6] as const;
export const SEWAGE_ALERT_TYPES = [7, 8, 9, 10] as const;
export const ENV_EXCEED_ALERT_TYPES = [
  ...AIR_ALERT_TYPES,
  ...SEWAGE_ALERT_TYPES
] as const;

export const ALERT_LEVEL_MAP: Record<number, string> = {
  1: "高风险",
  2: "中风险",
  3: "低风险"
};

export const ALERT_STATUS_MAP: Record<number, string> = {
  0: "未处理",
  1: "已处理",
  2: "已确认"
};

export const VERIFY_STATUS_MAP: Record<number, string> = {
  0: "待核实",
  1: "有效",
  2: "误报"
};

export const SCALE_TYPE_MAP: Record<number, string> = {
  1: "大型规模场",
  2: "中型规模场",
  3: "小型规模场",
  4: "散养户"
};

export const COLOR = {
  normal: "#3fe0ff",
  attention: "#ffc44d",
  overdue: "#ff6a4d",
  offline: "#8296aa",
  done: "#35f0c4"
} as const;

export type StationStatusKey = "normal" | "attention" | "overdue" | "offline";

export const STATUS_TEXT: Record<StationStatusKey, string> = {
  normal: "运行正常",
  attention: "有待处理预警",
  overdue: "存在逾期工单",
  offline: "采集设备离线"
};

const LAYOUTS = [
  {
    name: "双列标准区",
    roof: "#557e91",
    wall: "#c3ccbd",
    treatment: "开放池组",
    scale: [1, 1] as [number, number],
    centers: [
      [-43, -25],
      [-7, -25],
      [-43, 7],
      [-7, 7]
    ] as [number, number][]
  },
  {
    name: "山地错台区",
    roof: "#8a8170",
    wall: "#d3c8ad",
    treatment: "覆膜贮存",
    scale: [1, 0.9] as [number, number],
    centers: [
      [-47, -29],
      [-12, -10],
      [-47, 14]
    ] as [number, number][]
  },
  {
    name: "六栋集约区",
    roof: "#507c80",
    wall: "#bfcbbd",
    treatment: "双罐处理",
    scale: [0.92, 0.72] as [number, number],
    centers: [
      [-45, -32],
      [-10, -32],
      [-45, -10],
      [-10, -10],
      [-45, 12],
      [-10, 12]
    ] as [number, number][]
  },
  {
    name: "纵列长舍区",
    roof: "#787d91",
    wall: "#c9c6bb",
    treatment: "覆膜贮存",
    scale: [1.75, 0.72] as [number, number],
    centers: [
      [-29, -32],
      [-29, -10],
      [-29, 12]
    ] as [number, number][]
  }
];

export type V10Barn = {
  id: string;
  penId?: number;
  name: string;
  stage: string;
  center: [number, number];
  scale: [number, number];
  stock: number;
  capacity: number;
  fans: number;
  fansRunning: number | null;
  temp: number | null;
  humidity: number | null;
  ammonia: number | null;
  hydrogenSulfide: number | null;
};

export type V10ZoneType = "barn" | "gate" | "tank" | "treatment" | "outlet";
export type V10DeviceKind = "camera" | "env" | "liquid" | "flow" | "gateway";

export type V10ZoneDevice = {
  key: string;
  deviceId: number;
  deviceSn: string;
  name: string;
  zone: V10ZoneType;
  zoneLabel: string;
  facilityId: string;
  kind: V10DeviceKind;
  kindLabel: string;
  status: number;
  online: boolean;
  penId?: number;
  penName?: string;
  installLocation?: string;
  poolType?: number;
  cameraType?: number;
  streamUrl?: string;
  streamUrlRight?: string;
  pos: [number, number, number];
  lookAt: [number, number, number];
  summaryText: string;
};

export type V10Station = {
  id: string;
  farmId: number;
  name: string;
  code: string;
  address: string;
  zone: string;
  scaleLabel: string;
  leader: string;
  leaderPhone: string;
  longitude: number | null;
  latitude: number | null;
  x: number;
  z: number;
  stock: number;
  out30d: number;
  in30d: number;
  online: boolean;
  deviceTotal: number;
  deviceOnline: number;
  deviceOffline: number;
  cameraTotal: number;
  cameraOnline: number;
  envDeviceTotal: number;
  envDeviceOnline: number;
  sewageDeviceTotal: number;
  sewageDeviceOnline: number;
  dungPoolVolume: number | null;
  sewagePoolVolume: number | null;
  dungPoolArea: number | null;
  sewagePoolArea: number | null;
  dungLevel: number | null;
  sewageLevel: number | null;
  dungCurrentVolume: number | null;
  levelPct: number | null;
  flowRate: number | null;
  yesterdayDischarge: number;
  todayDischarge: number;
  todayDischargeCount: number;
  unhandledAlertCount: number;
  highAlertCount: number;
  totalAlertCount: number;
  overdueOrderCount: number;
  status: StationStatusKey;
  avgTemp: number | null;
  avgHumidity: number | null;
  avgAmmonia: number | null;
  avgH2s: number | null;
  layout: (typeof LAYOUTS)[number];
  barns: V10Barn[];
  zoneDevices: V10ZoneDevice[];
  rawDevices: BizDevice[];
  videoPoints: VideoPointVo[];
  farmAlerts: BizAlert[];
  sewageHistory: BizSewageData[];
  airHistory: BizEnvData[];
  detailLoaded?: boolean;
};

export type V10OverviewState = {
  stations: V10Station[];
  totalStock: number;
  totalOut30d: number;
  totalIn30d: number;
  airAlertCount: number;
  sewageAlertCount: number;
  totalAlertCount: number;
  unhandledAlertCount: number;
  highAlertCount: number;
  entryExitRecords: BizEntryExitRecord[];
  exceedAlerts: BizAlert[];
  sewageRank: V10Station[];
  workOrders: BizWorkOrder[];
  farmNameMap: Map<number, string>;
  loadedAt: string;
};

export type DeviceTelemetryResult = {
  title: string;
  zoneLabel: string;
  kindLabel: string;
  online: boolean;
  statusLabel: string;
  primaryValue: string;
  primaryUnit: string;
  detailLine: string;
  collectTime: string;
  factors: MonitorFactorItem[];
  trendTitle: string;
  trendUnit: string;
  trendScale: string;
  trendPoints: { time: string; value: number }[];
  streamUrl?: string;
  streamUrlRight?: string;
  deviceSn: string;
};

const chinaFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export function nowChinaParts() {
  const str = chinaFormatter.format(new Date());
  const [datePart, timePart] = str.split(" ");
  return {
    full: str,
    dateDots: datePart.replace(/-/g, "."),
    dateDash: datePart,
    time: timePart
  };
}

function shiftDateDash(daysOffset: number): string {
  const target = new Date(Date.now() + daysOffset * 86400000);
  return chinaFormatter.format(target).slice(0, 10);
}

export function getTimeRanges() {
  const now = nowChinaParts();
  const yesterday = shiftDateDash(-1);
  const start30d = shiftDateDash(-29);
  return {
    todayStart: `${now.dateDash} 00:00:00`,
    todayEnd: `${now.dateDash} 23:59:59`,
    yesterdayStart: `${yesterday} 00:00:00`,
    yesterdayEnd: `${yesterday} 23:59:59`,
    start30d: `${start30d} 00:00:00`,
    nowFull: now.full,
    period30dLabel: `${start30d.slice(5).replace("-", ".")}—${now.dateDash.slice(5).replace("-", ".")}`
  };
}

export const fmtInt = (n: number | null | undefined): string =>
  n == null || !Number.isFinite(Number(n))
    ? "—"
    : Math.round(Number(n)).toLocaleString("zh-CN");

export const fmtNum = (n: number | null | undefined, digits = 1): string => {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  return Number(n).toLocaleString("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits
  });
};

export const fmtFixed = (n: number | null | undefined, digits = 1): string => {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  return Number(n).toFixed(digits);
};

export const shortDateTime = (s?: string | null): string => {
  if (!s) return "—";
  const clean = s.replace("T", " ");
  return clean.length >= 16 ? clean.slice(5, 16).replace("-", ".") : clean;
};

export const shortHms = (s?: string | null): string => {
  if (!s) return "—";
  const clean = s.replace("T", " ");
  return clean.length >= 19
    ? clean.slice(11, 19)
    : clean.slice(11, 16) || clean;
};

export const alertTypeName = (code?: number): string =>
  (code != null && ALERT_TYPE_MAP[code]) || `预警类型${code ?? ""}`;

export function isAirAlert(code?: number): boolean {
  return (
    code != null &&
    (AIR_ALERT_TYPES as readonly number[]).includes(Number(code))
  );
}

export function isSewageAlert(code?: number): boolean {
  return (
    code != null &&
    (SEWAGE_ALERT_TYPES as readonly number[]).includes(Number(code))
  );
}

function classifyDeviceKind(
  dev: BizDevice,
  vp?: VideoPointVo
): { kind: V10DeviceKind; kindLabel: string } {
  if (vp || dev.productType === 1 || dev.productType === 2 || dev.cameraType) {
    return {
      kind: "camera",
      kindLabel: dev.productType === 1 ? "鱼眼摄像机" : "高清摄像机"
    };
  }
  if (dev.productType === 6 || dev.deviceType === 1) {
    return { kind: "flow", kindLabel: "排口流量计" };
  }
  if (dev.productType === 4 || dev.deviceType === 2) {
    return {
      kind: "liquid",
      kindLabel: dev.poolType === 1 ? "化粪池液位计" : "集污池液位计"
    };
  }
  if (dev.productType === 3 || dev.deviceType === 3 || dev.deviceType === 4) {
    return { kind: "env", kindLabel: "环境传感器" };
  }
  if (dev.deviceType === 5) {
    return { kind: "gateway", kindLabel: "环境数采仪" };
  }
  const text = `${dev.deviceName || ""} ${dev.installLocation || ""}`;
  if (/摄像头|球机|枪机|鱼眼|视频|监控/.test(text)) {
    return { kind: "camera", kindLabel: "监控摄像机" };
  }
  if (/流量/.test(text)) {
    return { kind: "flow", kindLabel: "排口流量计" };
  }
  if (/液位/.test(text)) {
    return { kind: "liquid", kindLabel: "液位监测仪" };
  }
  return { kind: "env", kindLabel: "环境监测设备" };
}

function buildBarnsForFarm(
  farmIndex: number,
  stock: number,
  pens: BizPen[],
  avgTemp: number | null,
  avgHumidity: number | null
): { layout: (typeof LAYOUTS)[number]; barns: V10Barn[] } {
  const barnPens = pens.filter(
    p => p.penType === 1 || p.penType === 2 || p.penType == null
  );
  const layout =
    barnPens.length >= 5
      ? LAYOUTS[2]
      : barnPens.length === 3
        ? LAYOUTS[1]
        : LAYOUTS[farmIndex % LAYOUTS.length];

  const centers = layout.centers;
  const count =
    barnPens.length > 0
      ? Math.min(barnPens.length, centers.length)
      : centers.length;

  let assigned = 0;
  const barns: V10Barn[] = [];
  for (let n = 0; n < count; n++) {
    const pen = barnPens[n];
    const center = centers[n % centers.length];
    const share =
      stock > 0
        ? n === count - 1
          ? Math.max(0, stock - assigned)
          : Math.round(stock / count)
        : 0;
    assigned += share;
    const stage =
      pen?.penType === 2
        ? "保育"
        : /保育/.test(pen?.penName || "")
          ? "保育"
          : /育肥/.test(pen?.penName || "")
            ? "育肥"
            : ["保育", "生长", "育肥"][(farmIndex + n) % 3];
    const capacity =
      pen?.capacity && pen.capacity > 0
        ? pen.capacity
        : share > 0
          ? Math.ceil((share * 1.15) / 50) * 50
          : 0;

    barns.push({
      id: pen ? `P${pen.id}` : `B${String(n + 1).padStart(2, "0")}`,
      penId: pen?.id,
      name: pen?.penName || `${String(n + 1).padStart(2, "0")}栋`,
      stage,
      center,
      scale: layout.scale,
      stock: share,
      capacity,
      fans: 6,
      fansRunning: avgTemp != null ? (avgTemp >= 26 ? 5 : 3) : null,
      temp: avgTemp,
      humidity: avgHumidity,
      ammonia: null,
      hydrogenSulfide: null
    });
  }

  return { layout, barns };
}

function buildZoneDevices(
  barns: V10Barn[],
  devices: BizDevice[],
  videoPoints: VideoPointVo[],
  pens: BizPen[],
  dungLevel: number | null,
  sewageLevel: number | null,
  flowRate: number | null,
  avgTemp: number | null
): V10ZoneDevice[] {
  const vpByDeviceId = new Map<number, VideoPointVo>();
  const vpBySn = new Map<string, VideoPointVo>();
  for (const vp of videoPoints) {
    if (vp.deviceId != null) vpByDeviceId.set(vp.deviceId, vp);
    if (vp.deviceSn) vpBySn.set(vp.deviceSn, vp);
  }
  const penMap = new Map<number, BizPen>(pens.map(p => [p.id, p]));

  // 合并设备列表与视频点位（防止仅出现在 video-points 中的摄像头遗漏）
  const mergedDevices: BizDevice[] = [...devices];
  const seenIds = new Set(devices.map(d => d.id));
  for (const vp of videoPoints) {
    if (vp.deviceId != null && !seenIds.has(vp.deviceId)) {
      seenIds.add(vp.deviceId);
      mergedDevices.push({
        id: vp.deviceId,
        deviceSn: vp.deviceSn,
        deviceName: vp.deviceName || vp.penName || "监控摄像机",
        productType: 2,
        cameraType: vp.cameraType,
        farmId: vp.farmId,
        penId: vp.penId,
        installLocation: vp.installLocation,
        status: vp.status ?? 1
      });
    }
  }

  const slotCounters = new Map<string, number>();
  const nextSlot = (bucket: string) => {
    const idx = slotCounters.get(bucket) ?? 0;
    slotCounters.set(bucket, idx + 1);
    return idx;
  };

  return mergedDevices.map(dev => {
    const vp = vpByDeviceId.get(dev.id) || vpBySn.get(dev.deviceSn);
    const { kind, kindLabel } = classifyDeviceKind(dev, vp);
    const pen = dev.penId ? penMap.get(dev.penId) : undefined;
    const locText = `${dev.installLocation || ""} ${vp?.installLocation || ""} ${pen?.penName || ""} ${vp?.penName || ""} ${dev.deviceName || ""}`;

    let zone: V10ZoneType = "barn";
    let zoneLabel = "猪舍养殖区";
    let facilityId = barns[0] ? `barn:${barns[0].id}` : "overall";
    let pos: [number, number, number] = [0, 5, 0];
    let lookAt: [number, number, number] = [0, 1, 0];

    if (kind === "flow" || /排口|排放|出水|总排/.test(locText)) {
      zone = "outlet";
      zoneLabel = "排口计量区";
      facilityId = "outlet";
      const s = nextSlot("outlet");
      const ox = 68 + (s % 3) * 4.2 - 3;
      const oz = 24 + Math.floor(s / 3) * 4.5;
      pos = [ox, kind === "camera" ? 6.2 : 3.8, oz];
      lookAt = [70, 0.6, 27.5];
    } else if (
      dev.poolType === 1 ||
      pen?.penType === 5 ||
      /化粪/.test(locText)
    ) {
      zone = "treatment";
      zoneLabel = "化粪处理区";
      facilityId = "treatment";
      const s = nextSlot("septic");
      const tx = 50 + (s % 3) * 6 - 6;
      const tz = 4 + Math.floor(s / 3) * 6;
      pos = [tx, kind === "camera" ? 7.2 : 4.8, tz];
      lookAt = [52, 1.2, 9];
    } else if (
      dev.poolType === 2 ||
      kind === "liquid" ||
      pen?.penType === 4 ||
      /集污|污水|暂存|固液/.test(locText)
    ) {
      zone = "tank";
      zoneLabel = "集污暂存区";
      facilityId = "tank";
      const s = nextSlot("tank");
      const kx = 42 + (s % 3) * 5.5;
      const kz = -38 + Math.floor(s / 3) * 5.5;
      pos = [kx, kind === "camera" ? 6.6 : 4.3, kz];
      lookAt = [48, 1.0, -34];
    } else if (
      dev.cameraType === 2 ||
      vp?.cameraType === 2 ||
      pen?.penType === 3 ||
      /出入栏|出栏|进栏|出猪|赶猪|通道|大门|门岗|洗消/.test(locText)
    ) {
      zone = "gate";
      zoneLabel = "出入栏通道区";
      facilityId = "gate";
      const s = nextSlot("gate");
      const gx = -28 + (s % 3) * 5.2;
      const gz = 27 + Math.floor(s / 3) * 4.8;
      pos = [gx, kind === "camera" ? 6.4 : 4.2, gz];
      lookAt = [-22, 1.2, 31];
    } else {
      // 匹配对应栏舍，若未绑定具体栏舍则按序号均匀落位到各栋猪舍周边
      let matchedBarn =
        dev.penId != null
          ? barns.find(b => b.penId === dev.penId)
          : barns.find(b => b.name && locText.includes(b.name));
      if (!matchedBarn && barns.length > 0) {
        const bIdx = nextSlot("barn_rr") % barns.length;
        matchedBarn = barns[bIdx];
      }
      if (matchedBarn) {
        zone = "barn";
        zoneLabel = `${matchedBarn.name}养殖区`;
        facilityId = `barn:${matchedBarn.id}`;
        const s = nextSlot(`barn_${matchedBarn.id}`);
        const [bx, bz] = matchedBarn.center;
        const halfL = 15 * matchedBarn.scale[0];
        const halfW = 9.5 * matchedBarn.scale[1];
        const offsets: [number, number][] = [
          [-halfL + 2.5, halfW + 1.4],
          [halfL - 2.5, halfW + 1.4],
          [0, -halfW - 1.4],
          [-halfL - 1.5, 0],
          [halfL + 1.5, 0],
          [0, halfW + 1.6]
        ];
        const [dx, dz] = offsets[s % offsets.length];
        pos = [bx + dx, kind === "camera" ? 6.2 : 4.8, bz + dz];
        lookAt = [bx, 1.2, bz];
      }
    }

    const online = dev.status === 1;
    let summaryText = online ? "在线" : dev.status === 2 ? "故障" : "离线";
    if (online) {
      if (kind === "camera") {
        summaryText =
          vp?.streamUrl || vp?.streamUrlRight ? "实时画面" : "在线监控";
      } else if (kind === "liquid") {
        const lv = dev.poolType === 1 ? dungLevel : (sewageLevel ?? dungLevel);
        summaryText = lv != null ? `${fmtNum(lv, 2)} m` : "在线监测";
      } else if (kind === "flow") {
        summaryText =
          flowRate != null ? `${fmtNum(flowRate, 1)} m³/h` : "在线计量";
      } else if (avgTemp != null) {
        summaryText = `${fmtFixed(avgTemp, 1)}℃`;
      }
    }

    return {
      key: `dev:${dev.id}`,
      deviceId: dev.id,
      deviceSn: dev.deviceSn,
      name: dev.deviceName || vp?.deviceName || `${zoneLabel}${kindLabel}`,
      zone,
      zoneLabel,
      facilityId,
      kind,
      kindLabel,
      status: dev.status ?? 0,
      online,
      penId: dev.penId ?? vp?.penId,
      penName: pen?.penName || vp?.penName,
      installLocation: dev.installLocation || vp?.installLocation,
      poolType: dev.poolType,
      cameraType: dev.cameraType ?? vp?.cameraType,
      streamUrl: vp?.streamUrl,
      streamUrlRight: vp?.streamUrlRight,
      pos,
      lookAt,
      summaryText
    };
  });
}

async function fetchAllEntryExits30d(
  startTime: string,
  endTime: string
): Promise<BizEntryExitRecord[]> {
  const first = await getEntryExitRecords({
    startTime,
    endTime,
    pageNum: 1,
    pageSize: 200
  });
  const records = [...(first.records ?? [])];
  const totalPages = Math.min(
    5,
    Math.ceil((first.total ?? 0) / (first.pageSize || 200))
  );
  if (totalPages > 1) {
    const rest = await Promise.allSettled(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        getEntryExitRecords({
          startTime,
          endTime,
          pageNum: i + 2,
          pageSize: 200
        })
      )
    );
    for (const r of rest) {
      if (r.status === "fulfilled" && r.value.records) {
        records.push(...r.value.records);
      }
    }
  }
  return records;
}

export async function loadOverviewData(): Promise<V10OverviewState> {
  const ranges = getTimeRanges();

  const [
    dashRes,
    farmsPageRes,
    devicesRes,
    videoRes,
    entry30dRes,
    entryLatestRes,
    totalAlertRes,
    unhandledAlertRes,
    highAlertRes,
    alertsListRes,
    ordersRes,
    ...typeCountResults
  ] = await Promise.allSettled([
    getDashboardOverview(),
    getFarmsPage({ pageNum: 1, pageSize: 200 }),
    getDevicesPage({ pageNum: 1, pageSize: 2000 }),
    getVideoPointsByFarm(),
    fetchAllEntryExits30d(ranges.start30d, ranges.nowFull),
    getEntryExitRecords({ pageNum: 1, pageSize: 50 }),
    getAlerts({ pageNum: 1, pageSize: 1 }),
    getAlerts({ status: 0, pageNum: 1, pageSize: 1 }),
    getAlerts({ level: 1, pageNum: 1, pageSize: 1 }),
    getAlerts({ pageNum: 1, pageSize: 200 }),
    getWorkOrders({ pageNum: 1, pageSize: 200 }),
    ...AIR_ALERT_TYPES.map(type =>
      getAlerts({ type, pageNum: 1, pageSize: 1 })
    ),
    ...SEWAGE_ALERT_TYPES.map(type =>
      getAlerts({ type, pageNum: 1, pageSize: 1 })
    )
  ]);

  const dashboard = dashRes.status === "fulfilled" ? dashRes.value : null;

  let rawFarms: BizFarm[] =
    farmsPageRes.status === "fulfilled"
      ? (farmsPageRes.value.records ?? [])
      : [];
  if (!rawFarms.length) {
    try {
      rawFarms = (await getFarmOptions()) ?? [];
    } catch {
      rawFarms = [];
    }
  }

  const allDevices: BizDevice[] =
    devicesRes.status === "fulfilled" ? (devicesRes.value.records ?? []) : [];
  const allVideoPoints: VideoPointVo[] =
    videoRes.status === "fulfilled" ? (videoRes.value ?? []) : [];
  const entry30d: BizEntryExitRecord[] =
    entry30dRes.status === "fulfilled" ? entry30dRes.value : [];
  const entryLatest: BizEntryExitRecord[] =
    entryLatestRes.status === "fulfilled"
      ? (entryLatestRes.value.records ?? [])
      : [];

  // 合并去重近期进出栏记录，按时间倒序展示真实猪只买卖记录
  const entryMap = new Map<number, BizEntryExitRecord>();
  for (const item of [...entryLatest, ...entry30d]) {
    entryMap.set(item.id, item);
  }
  const entryExitRecords = [...entryMap.values()].sort((a, b) =>
    (b.recordTime || "").localeCompare(a.recordTime || "")
  );

  // 统计精确预警条数（利用后端 PageResult.total SQL 计数）
  const airResults = typeCountResults.slice(0, AIR_ALERT_TYPES.length);
  const sewageResults = typeCountResults.slice(AIR_ALERT_TYPES.length);
  const airAlertCount = airResults.reduce(
    (sum, r) => sum + (r.status === "fulfilled" ? (r.value.total ?? 0) : 0),
    0
  );
  const sewageAlertCount = sewageResults.reduce(
    (sum, r) => sum + (r.status === "fulfilled" ? (r.value.total ?? 0) : 0),
    0
  );
  const totalAlertCount =
    totalAlertRes.status === "fulfilled"
      ? (totalAlertRes.value.total ?? 0)
      : airAlertCount + sewageAlertCount;
  const unhandledAlertCount =
    unhandledAlertRes.status === "fulfilled"
      ? (unhandledAlertRes.value.total ?? 0)
      : (dashboard?.alertTotal ?? 0);
  const highAlertCount =
    highAlertRes.status === "fulfilled"
      ? (highAlertRes.value.total ?? 0)
      : (dashboard?.alertHigh ?? 0);

  const recentAlerts: BizAlert[] =
    alertsListRes.status === "fulfilled"
      ? (alertsListRes.value.records ?? [])
      : [];
  const workOrders: BizWorkOrder[] =
    ordersRes.status === "fulfilled" ? (ordersRes.value.records ?? []) : [];

  const stockByFarm = new Map<number, number>();
  for (const row of dashboard?.stockRank ?? []) {
    stockByFarm.set(row.farmId, row.stock ?? 0);
  }

  // 计算各场近 30 日进出栏头数
  const out30dByFarm = new Map<number, number>();
  const in30dByFarm = new Map<number, number>();
  for (const rec of entry30d) {
    const qty = rec.finalCount ?? rec.aiCount ?? 0;
    if (rec.recordType === 2) {
      out30dByFarm.set(rec.farmId, (out30dByFarm.get(rec.farmId) ?? 0) + qty);
    } else if (rec.recordType === 1) {
      in30dByFarm.set(rec.farmId, (in30dByFarm.get(rec.farmId) ?? 0) + qty);
    }
  }

  // 并行拉取各场昨日排污总量、今日排污汇总、最新池液位、栏舍、最新空气均值及未处理预警数
  const perFarmDetails = await Promise.all(
    rawFarms.map(async farm => {
      const [
        yestRes,
        todayRes,
        latestSewageRes,
        pensRes,
        airRes,
        farmUnhandledRes,
        farmTotalAlertRes
      ] = await Promise.allSettled([
        getSewageSummary({
          farmId: farm.id,
          start: ranges.yesterdayStart,
          end: ranges.yesterdayEnd
        }),
        getSewageSummary({
          farmId: farm.id,
          start: ranges.todayStart,
          end: ranges.todayEnd
        }),
        getSewageLatest(farm.id),
        getFarmPens(farm.id),
        getAirDataLatest({ farmId: farm.id }),
        getAlerts({ farmId: farm.id, status: 0, pageNum: 1, pageSize: 1 }),
        getAlerts({ farmId: farm.id, pageNum: 1, pageSize: 1 })
      ]);

      return {
        farmId: farm.id,
        yesterdayDischarge:
          yestRes.status === "fulfilled"
            ? Number(yestRes.value?.dischargeVolume ?? 0)
            : 0,
        todayDischarge:
          todayRes.status === "fulfilled"
            ? Number(todayRes.value?.dischargeVolume ?? 0)
            : 0,
        sewageLatest:
          latestSewageRes.status === "fulfilled"
            ? (latestSewageRes.value ?? [])
            : [],
        pens: pensRes.status === "fulfilled" ? (pensRes.value ?? []) : [],
        airLatest: airRes.status === "fulfilled" ? airRes.value : null,
        unhandledAlerts:
          farmUnhandledRes.status === "fulfilled"
            ? (farmUnhandledRes.value.total ?? 0)
            : 0,
        totalAlerts:
          farmTotalAlertRes.status === "fulfilled"
            ? (farmTotalAlertRes.value.total ?? 0)
            : 0
      };
    })
  );

  const detailByFarm = new Map(perFarmDetails.map(d => [d.farmId, d]));
  const rawCoords = rawFarms.map((farm, index) => {
    const [x, z] = resolveFarmSceneCoord(farm.longitude, farm.latitude, index);
    return { farmId: farm.id, x, z };
  });
  const spreadCoords = spreadCloseSites(rawCoords, 24);
  const coordMap = new Map(spreadCoords.map(c => [c.farmId, c]));

  const farmNameMap = new Map<number, string>();
  for (const f of rawFarms) {
    farmNameMap.set(f.id, f.farmName);
  }

  const stations: V10Station[] = rawFarms.map((farm, index) => {
    const det = detailByFarm.get(farm.id);
    const farmDevices =
      allDevices.filter(d => d.farmId === farm.id).length > 0
        ? allDevices.filter(d => d.farmId === farm.id)
        : (farm.devices ?? []);
    const farmVideos = allVideoPoints.filter(v => v.farmId === farm.id);

    const deviceTotal = farmDevices.length;
    const deviceOnline = farmDevices.filter(d => d.status === 1).length;
    const deviceOffline = Math.max(0, deviceTotal - deviceOnline);

    const isCam = (d: BizDevice) =>
      d.productType === 1 || d.productType === 2 || Boolean(d.cameraType);
    const isSewageDev = (d: BizDevice) =>
      d.productType === 4 ||
      d.productType === 6 ||
      d.deviceType === 1 ||
      d.deviceType === 2;

    const cams = farmDevices.filter(isCam);
    const sewageDevs = farmDevices.filter(isSewageDev);
    const envDevs = farmDevices.filter(d => !isCam(d) && !isSewageDev(d));

    const dungRow = det?.sewageLatest.find(
      r => r.poolType === 1 && r.liquidLevel != null
    );
    const sewageRow = det?.sewageLatest.find(
      r => r.poolType === 2 && r.liquidLevel != null
    );
    const flowRow = det?.sewageLatest.find(r => r.flowRate != null);

    const dungLevel = dungRow?.liquidLevel ?? null;
    const sewageLevel = sewageRow?.liquidLevel ?? null;
    const dungPoolVolume = farm.dungPoolVolume ?? null;
    const sewagePoolVolume = farm.sewagePoolVolume ?? null;
    const dungPoolArea = farm.dungPoolArea ?? null;
    const sewagePoolArea = farm.sewagePoolArea ?? null;

    const dungCurrentVolume =
      dungLevel != null && dungPoolArea != null && dungPoolArea > 0
        ? Number((dungLevel * dungPoolArea).toFixed(2))
        : null;

    let levelPct: number | null = null;
    if (
      dungCurrentVolume != null &&
      dungPoolVolume != null &&
      dungPoolVolume > 0
    ) {
      levelPct = Math.min(
        100,
        Math.max(0, (dungCurrentVolume / dungPoolVolume) * 100)
      );
    } else if (dungLevel != null) {
      // 若未配置面积/池容，按常规 3.5m 池深换算液位高度占比用于三维液面展示
      levelPct = Math.min(100, Math.max(5, (dungLevel / 3.5) * 100));
    } else if (sewageLevel != null) {
      levelPct = Math.min(100, Math.max(5, (sewageLevel / 3.5) * 100));
    }

    const avgTemp = det?.airLatest?.temperature ?? null;
    const avgHumidity = det?.airLatest?.humidity ?? null;
    const avgAmmonia = det?.airLatest?.ammonia ?? null;
    const avgH2s = det?.airLatest?.hydrogenSulfide ?? null;

    const stock = stockByFarm.get(farm.id) ?? 0;
    const { layout, barns } = buildBarnsForFarm(
      index,
      stock,
      det?.pens ?? [],
      avgTemp,
      avgHumidity
    );

    const flowRate = flowRow?.flowRate ?? null;
    const zoneDevices = buildZoneDevices(
      barns,
      farmDevices,
      farmVideos,
      det?.pens ?? [],
      dungLevel,
      sewageLevel,
      flowRate,
      avgTemp
    );

    const farmAlerts = recentAlerts.filter(a => a.farmId === farm.id);
    const farmOrders = workOrders.filter(o => o.farmId === farm.id);
    const overdueOrderCount = farmOrders.filter(o => o.status === 3).length;
    const unhandledCount = det?.unhandledAlerts ?? 0;
    const highCount = farmAlerts.filter(
      a => a.alertLevel === 1 && a.status === 0
    ).length;

    const online = deviceTotal > 0 ? deviceOnline > 0 : farm.status === 1;
    let status: StationStatusKey = "normal";
    if (!online) status = "offline";
    else if (overdueOrderCount > 0 || highCount > 0) status = "overdue";
    else if (unhandledCount > 0) status = "attention";

    const coord = coordMap.get(farm.id) ?? { x: 0, z: 0 };

    return {
      id: `F${farm.id}`,
      farmId: farm.id,
      name: farm.farmName,
      code: farm.farmCode || `FARM-${farm.id}`,
      address: farm.address || "巫溪县辖区",
      zone: farm.address || SCALE_TYPE_MAP[farm.scaleType ?? 0] || "巫溪辖区",
      scaleLabel: SCALE_TYPE_MAP[farm.scaleType ?? 0] || "备案养殖场",
      leader: farm.leader || "—",
      leaderPhone: farm.leaderPhone || "—",
      longitude: farm.longitude ?? null,
      latitude: farm.latitude ?? null,
      x: coord.x,
      z: coord.z,
      stock,
      out30d: out30dByFarm.get(farm.id) ?? 0,
      in30d: in30dByFarm.get(farm.id) ?? 0,
      online,
      deviceTotal,
      deviceOnline,
      deviceOffline,
      cameraTotal: cams.length,
      cameraOnline: cams.filter(d => d.status === 1).length,
      envDeviceTotal: envDevs.length,
      envDeviceOnline: envDevs.filter(d => d.status === 1).length,
      sewageDeviceTotal: sewageDevs.length,
      sewageDeviceOnline: sewageDevs.filter(d => d.status === 1).length,
      dungPoolVolume,
      sewagePoolVolume,
      dungPoolArea,
      sewagePoolArea,
      dungLevel,
      sewageLevel,
      dungCurrentVolume,
      levelPct,
      flowRate,
      yesterdayDischarge: det?.yesterdayDischarge ?? 0,
      todayDischarge: det?.todayDischarge ?? 0,
      todayDischargeCount: 0,
      unhandledAlertCount: unhandledCount,
      highAlertCount: highCount,
      totalAlertCount: det?.totalAlerts ?? farmAlerts.length,
      overdueOrderCount,
      status,
      avgTemp,
      avgHumidity,
      avgAmmonia,
      avgH2s,
      layout,
      barns,
      zoneDevices,
      rawDevices: farmDevices,
      videoPoints: farmVideos,
      farmAlerts,
      sewageHistory: [],
      airHistory: []
    };
  });

  // 环境指标超标列表（空气 1~6 + 排污 7~10），未处理及高风险优先，再按时间倒序
  const exceedAlerts = recentAlerts
    .filter(a =>
      (ENV_EXCEED_ALERT_TYPES as readonly number[]).includes(a.alertType)
    )
    .map(a => ({
      ...a,
      farmName: a.farmName || farmNameMap.get(a.farmId) || `养殖场#${a.farmId}`
    }))
    .sort(
      (a, b) =>
        Number(a.status !== 0) - Number(b.status !== 0) ||
        (a.alertLevel ?? 3) - (b.alertLevel ?? 3) ||
        (b.alertTime || "").localeCompare(a.alertTime || "")
    );

  // 各养殖场化粪池容量和昨日排污总量排序（按昨日排污总量降序，次序按化粪池容量降序）
  const sewageRank = [...stations].sort(
    (a, b) =>
      b.yesterdayDischarge - a.yesterdayDischarge ||
      (b.dungPoolVolume ?? 0) - (a.dungPoolVolume ?? 0)
  );

  const totalStock =
    dashboard?.totalStock ?? stations.reduce((sum, s) => sum + s.stock, 0);
  const totalOut30d = stations.reduce((sum, s) => sum + s.out30d, 0);
  const totalIn30d = stations.reduce((sum, s) => sum + s.in30d, 0);

  return {
    stations,
    totalStock,
    totalOut30d,
    totalIn30d,
    airAlertCount,
    sewageAlertCount,
    totalAlertCount,
    unhandledAlertCount,
    highAlertCount,
    entryExitRecords,
    exceedAlerts,
    sewageRank,
    workOrders,
    farmNameMap,
    loadedAt: ranges.nowFull
  };
}

/**
 * 进入单场巡检页时，补充拉取该场今日排污明细（精确统计今日排放次数与排放量）、本场预警滚动列表及温湿度趋势
 */
export async function hydrateStationDetail(station: V10Station): Promise<void> {
  const ranges = getTimeRanges();
  const [sewageTodayRes, alertsRes, airTrendRes] = await Promise.allSettled([
    getSewageDataPage({
      farmId: station.farmId,
      startTime: ranges.todayStart,
      endTime: ranges.todayEnd,
      pageNum: 1,
      pageSize: 200
    }),
    getAlerts({
      farmId: station.farmId,
      pageNum: 1,
      pageSize: 100
    }),
    getAirDataTrend({
      farmId: station.farmId,
      hours: 24
    })
  ]);

  if (sewageTodayRes.status === "fulfilled") {
    const rows = sewageTodayRes.value.records ?? [];
    station.sewageHistory = rows;
    const outletRows = rows.filter(r => r.flowDirection === 2);
    station.todayDischargeCount = outletRows.length;
    if (outletRows.length > 0) {
      const calcVol = outletRows.reduce(
        (sum, r) => sum + (r.dischargeVolume ?? 0),
        0
      );
      if (calcVol > 0) station.todayDischarge = Number(calcVol.toFixed(2));
    }
    const latestFlow = outletRows.find(r => r.flowRate != null);
    if (latestFlow?.flowRate != null) {
      station.flowRate = latestFlow.flowRate;
    }
  }

  if (alertsRes.status === "fulfilled") {
    station.farmAlerts = (alertsRes.value.records ?? []).map(a => ({
      ...a,
      farmName: a.farmName || station.name
    }));
    station.totalAlertCount =
      alertsRes.value.total ?? station.farmAlerts.length;
  }

  if (airTrendRes.status === "fulfilled") {
    const trend = airTrendRes.value ?? [];
    station.airHistory = trend;
    // 若各栏舍有独立环境记录，回填栏舍实时温湿度
    for (const barn of station.barns) {
      if (barn.penId != null) {
        const latestPen = [...trend]
          .reverse()
          .find(r => r.penId === barn.penId && r.temperature != null);
        if (latestPen) {
          barn.temp = latestPen.temperature ?? barn.temp;
          barn.humidity = latestPen.humidity ?? barn.humidity;
          barn.ammonia = latestPen.ammonia ?? barn.ammonia;
          barn.hydrogenSulfide =
            latestPen.hydrogenSulfide ?? barn.hydrogenSulfide;
        }
      }
    }
  }

  station.detailLoaded = true;
}

/**
 * 点击三维场站中的具体设备时，获取该设备对应的实时画面地址或真实传感器因子数据与曲线
 */
export async function fetchZoneDeviceTelemetry(
  station: V10Station,
  dev: V10ZoneDevice
): Promise<DeviceTelemetryResult> {
  const statusLabel = dev.online
    ? "设备在线"
    : dev.status === 2
      ? "设备故障"
      : "设备离线";

  if (dev.kind === "camera") {
    const hasStream = Boolean(dev.streamUrl || dev.streamUrlRight);
    return {
      title: dev.name,
      zoneLabel: dev.zoneLabel,
      kindLabel: dev.kindLabel,
      online: dev.online,
      statusLabel: hasStream && dev.online ? "实时视频在线" : statusLabel,
      primaryValue: dev.online ? (hasStream ? "LIVE" : "在线") : "离线",
      primaryUnit: dev.streamUrl && dev.streamUrlRight ? "双通道" : "单通道",
      detailLine: [
        `编号 ${dev.deviceSn}`,
        dev.installLocation || dev.penName || dev.zoneLabel,
        hasStream
          ? "点击右下角或弹窗可切换通道/放大查看"
          : "暂未配置流媒体播放地址"
      ]
        .filter(Boolean)
        .join(" · "),
      collectTime: nowChinaParts().time,
      factors: [],
      trendTitle: "",
      trendUnit: "",
      trendScale: "",
      trendPoints: [],
      streamUrl: dev.streamUrl,
      streamUrlRight: dev.streamUrlRight,
      deviceSn: dev.deviceSn
    };
  }

  const [factorLatestRes, factorTrendRes] = await Promise.allSettled([
    getDeviceLatestFactors(dev.deviceId),
    getDeviceFactorTrend(dev.deviceId, { limit: 60 })
  ]);

  const factorSnap =
    factorLatestRes.status === "fulfilled" ? factorLatestRes.value : null;
  const factorTrend =
    factorTrendRes.status === "fulfilled" ? factorTrendRes.value : null;

  const factors = factorSnap?.factors ?? [];
  if (factors.length > 0) {
    const first = factors[0];
    const firstSeries = factorTrend?.series?.[0];
    const pts = (firstSeries?.points ?? [])
      .filter(p => p.value != null)
      .slice(-30)
      .map(p => ({
        time: shortHms(p.collectTime),
        value: Number(p.value)
      }));

    const vals = pts.map(p => p.value);
    const minV = vals.length ? Math.min(...vals) : 0;
    const maxV = vals.length ? Math.max(...vals) : 100;

    return {
      title: dev.name,
      zoneLabel: dev.zoneLabel,
      kindLabel: dev.kindLabel,
      online: dev.online,
      statusLabel,
      primaryValue: first.value != null ? fmtNum(first.value, 2) : "—",
      primaryUnit: first.unit || "",
      detailLine: factors
        .map(
          f =>
            `${f.metricName || f.metric}: ${f.value != null ? fmtNum(f.value, 2) : "—"}${f.unit || ""}`
        )
        .join(" · "),
      collectTime: shortDateTime(factorSnap?.collectTime),
      factors,
      trendTitle: firstSeries?.metricName || first.metricName || first.metric,
      trendUnit: firstSeries?.unit || first.unit || "",
      trendScale: pts.length
        ? `${fmtNum(minV, 1)} — ${fmtNum(maxV, 1)} ${firstSeries?.unit || first.unit || ""}`
        : "暂无曲线点",
      trendPoints: pts,
      deviceSn: dev.deviceSn
    };
  }

  // 若 monitor_data 原始帧表暂无该设备独立帧，回退读取同场站/分区的排污或空气监测表真实数据
  if (dev.kind === "liquid" || dev.kind === "flow") {
    const isDung = dev.poolType === 1;
    const val =
      dev.kind === "flow"
        ? station.flowRate
        : isDung
          ? station.dungLevel
          : (station.sewageLevel ?? station.dungLevel);
    const unit = dev.kind === "flow" ? "m³/h" : "m";
    const relevantRows = [...station.sewageHistory]
      .filter(r =>
        dev.kind === "flow"
          ? r.flowRate != null || r.dischargeVolume != null
          : r.liquidLevel != null
      )
      .reverse()
      .slice(-24);
    const pts = relevantRows.map(r => ({
      time: shortHms(r.collectTime),
      value: Number(
        dev.kind === "flow"
          ? (r.flowRate ?? r.dischargeVolume ?? 0)
          : (r.liquidLevel ?? 0)
      )
    }));
    const vals = pts.map(p => p.value);
    return {
      title: dev.name,
      zoneLabel: dev.zoneLabel,
      kindLabel: dev.kindLabel,
      online: dev.online,
      statusLabel,
      primaryValue: val != null ? fmtNum(val, 2) : "—",
      primaryUnit: unit,
      detailLine:
        dev.kind === "flow"
          ? `今日排放 ${station.todayDischargeCount} 次 · 累计 ${fmtNum(station.todayDischarge, 2)} m³`
          : `化粪池容量 ${fmtNum(station.dungPoolVolume, 1)} m³ · 当前液位 ${fmtNum(val, 2)} m`,
      collectTime: relevantRows.at(-1)?.collectTime
        ? shortDateTime(relevantRows.at(-1)?.collectTime)
        : "实时",
      factors: [],
      trendTitle: dev.kind === "flow" ? "排口流量/排放变化" : "池体液位变化",
      trendUnit: unit,
      trendScale: vals.length
        ? `${fmtNum(Math.min(...vals), 2)} — ${fmtNum(Math.max(...vals), 2)} ${unit}`
        : "",
      trendPoints: pts,
      deviceSn: dev.deviceSn
    };
  }

  // 环境监测/数采仪回退读取本场/本栏舍空气监测数据
  const penAir = dev.penId
    ? [...station.airHistory].reverse().find(r => r.penId === dev.penId)
    : [...station.airHistory].at(-1);
  const tVal = penAir?.temperature ?? station.avgTemp;
  const hVal = penAir?.humidity ?? station.avgHumidity;
  const nh3Val = penAir?.ammonia ?? station.avgAmmonia;
  const h2sVal = penAir?.hydrogenSulfide ?? station.avgH2s;

  const airPts = station.airHistory
    .filter(r => (!dev.penId || r.penId === dev.penId) && r.temperature != null)
    .slice(-24)
    .map(r => ({
      time: shortHms(r.collectTime),
      value: Number(r.temperature)
    }));
  const airVals = airPts.map(p => p.value);

  const fallbackFactors: MonitorFactorItem[] = [
    { metric: "temp", metricName: "温度", value: tVal ?? undefined, unit: "℃" },
    { metric: "hum", metricName: "湿度", value: hVal ?? undefined, unit: "%" },
    {
      metric: "nh3",
      metricName: "氨气",
      value: nh3Val ?? undefined,
      unit: "ppm"
    },
    {
      metric: "h2s",
      metricName: "硫化氢",
      value: h2sVal ?? undefined,
      unit: "ppm"
    }
  ].filter(f => f.value != null);

  return {
    title: dev.name,
    zoneLabel: dev.zoneLabel,
    kindLabel: dev.kindLabel,
    online: dev.online,
    statusLabel,
    primaryValue: tVal != null ? fmtFixed(tVal, 1) : "—",
    primaryUnit: tVal != null ? "℃" : "",
    detailLine: [
      `湿度 ${fmtNum(hVal, 0)}%`,
      `NH₃ ${fmtNum(nh3Val, 2)} ppm`,
      `H₂S ${fmtNum(h2sVal, 2)} ppm`
    ].join(" · "),
    collectTime: penAir?.collectTime
      ? shortDateTime(penAir.collectTime)
      : "实时",
    factors: fallbackFactors,
    trendTitle: "环境温度趋势",
    trendUnit: "℃",
    trendScale: airVals.length
      ? `${fmtFixed(Math.min(...airVals), 1)} — ${fmtFixed(Math.max(...airVals), 1)} ℃`
      : "",
    trendPoints: airPts,
    deviceSn: dev.deviceSn
  };
}
