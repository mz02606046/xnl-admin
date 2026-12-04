<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch
} from "vue";
import { useRoute, useRouter } from "vue-router";
import type { BizAlert, BizWorkOrder } from "@/api/bigscreen";
import { mediaLink } from "@/views/quantity/format";
import VideoFeed from "@/views/safety/VideoFeed.vue";
import bgUrl from "./assets/mountain-atmosphere.jpg";
import AlertDetailModal, {
  type AlertCategoryFilter
} from "./AlertDetailModal.vue";
import DeviceInspectModal from "./DeviceInspectModal.vue";
import {
  ALERT_LEVEL_MAP,
  ALERT_STATUS_MAP,
  COLOR,
  STATUS_TEXT,
  type DeviceTelemetryResult,
  type V10OverviewState,
  type V10Station,
  type V10ZoneDevice,
  type V10ZoneType,
  alertTypeName,
  fetchZoneDeviceTelemetry,
  fmtFixed,
  fmtInt,
  fmtNum,
  getTimeRanges,
  hydrateStationDetail,
  loadOverviewData,
  nowChinaParts,
  shortDateTime
} from "./v10Data";
import { type FarmEngineState, type PatrolState, mountFarm } from "./v10Farm";
import { createCountyScene } from "./v10Scene";

defineOptions({ name: "BigScreen" });

type SubView = "overview" | "station" | "cases";

const route = useRoute();
const router = useRouter();

const rootRef = ref<HTMLElement | null>(null);
const countyCanvasRef = ref<HTMLCanvasElement | null>(null);
const farmCanvasRef = ref<HTMLCanvasElement | null>(null);
const farmLabelsRef = ref<HTMLElement | null>(null);
const tagElMap = new Map<string, HTMLElement>();

function setTagRef(id: string, el: unknown) {
  if (el instanceof HTMLElement) tagElMap.set(id, el);
  else tagElMap.delete(id);
}

const scaleFactor = ref(1);
const hudTransform = ref("translate(0px, 0px) scale(1)");
const fading = ref(false);
const view = ref<SubView>("overview");
const activeStationId = ref<string>("");
const selectedFacilityId = ref<string>("overall");
const hoveredSiteId = ref<string | null>(null);
const enteringStation = ref(false);

const clockDate = ref(nowChinaParts().dateDots);
const clockTime = ref(nowChinaParts().time);
const period30dLabel = ref(getTimeRanges().period30dLabel);

const loadingData = ref(true);
const overview = reactive<V10OverviewState>({
  stations: [],
  totalStock: 0,
  totalOut30d: 0,
  totalIn30d: 0,
  airAlertCount: 0,
  sewageAlertCount: 0,
  totalAlertCount: 0,
  unhandledAlertCount: 0,
  highAlertCount: 0,
  entryExitRecords: [],
  exceedAlerts: [],
  sewageRank: [],
  workOrders: [],
  farmNameMap: new Map(),
  loadedAt: ""
});

// 场站三维状态与设备监测详情
const farmEngineState = reactive<FarmEngineState>({
  selected: "overall",
  allOpen: false,
  tour: false,
  preset: "day",
  layer: "real",
  flowOn: true,
  zoneFilter: "all",
  showDevices: true,
  pip: null
});
const patrolInfo = reactive<PatrolState>({ active: false });
const deviceTelemetry = shallowRef<DeviceTelemetryResult | null>(null);
const pipChannel = ref<"main" | "right">("main");
const pipHiddenManually = ref(false);

// 弹窗状态：预警明细弹层 & 设备详情放大弹层
const alertModal = reactive<{
  visible: boolean;
  category: AlertCategoryFilter;
  farmId?: number;
  status?: number;
  alert: BizAlert | null;
}>({
  visible: false,
  category: "all",
  farmId: undefined,
  status: undefined,
  alert: null
});

const deviceModalVisible = ref(false);

// 整改闭环页（#cases）状态
const orderFilter = ref<"all" | "open" | "overdue" | "done">("all");
const selectedOrderId = ref<number | null>(null);

// 自动巡览状态
const demoRunning = ref(false);
const demoCaption = ref("");
let demoTimer: ReturnType<typeof setTimeout> | null = null;
let demoStep = 0;

let countyScene: ReturnType<typeof createCountyScene> | null = null;
let farmScene: ReturnType<typeof mountFarm> | null = null;
let clockTimer: ReturnType<typeof setInterval> | null = null;
let refreshTimer: ReturnType<typeof setInterval> | null = null;

const bgCssVar = computed(() => ({
  "--bg": `url(${bgUrl})`,
  "--s": String(scaleFactor.value)
}));

const maxStock = computed(() =>
  Math.max(1, ...overview.stations.map(s => s.stock))
);

const onlineFarmCount = computed(
  () => overview.stations.filter(s => s.online).length
);

const totalDeviceCount = computed(() =>
  overview.stations.reduce((sum, s) => sum + s.deviceTotal, 0)
);

const currentStation = computed<V10Station | null>(() => {
  if (!overview.stations.length) return null;
  return (
    overview.stations.find(s => s.id === activeStationId.value) ||
    overview.stations[0]
  );
});

const selectedZoneDevice = computed<V10ZoneDevice | null>(() => {
  const st = currentStation.value;
  if (!st || !selectedFacilityId.value.startsWith("dev:")) return null;
  return st.zoneDevices.find(d => d.key === selectedFacilityId.value) || null;
});

const filteredZoneDevices = computed<V10ZoneDevice[]>(() => {
  const st = currentStation.value;
  if (!st) return [];
  if (farmEngineState.zoneFilter === "all") return st.zoneDevices;
  return st.zoneDevices.filter(d => d.zone === farmEngineState.zoneFilter);
});

const activePipStream = computed(() => {
  const zd = selectedZoneDevice.value;
  if (!zd || zd.kind !== "camera") return undefined;
  if (pipChannel.value === "right" && zd.streamUrlRight) {
    return zd.streamUrlRight;
  }
  return zd.streamUrl || zd.streamUrlRight;
});

const showPipWindow = computed(
  () =>
    view.value === "station" &&
    selectedZoneDevice.value?.kind === "camera" &&
    !pipHiddenManually.value
);

// 场站右下预警滚动列表：超过 4 条时首尾无缝克隆滚动
const stationTickerAlerts = computed(() => {
  const list = currentStation.value?.farmAlerts ?? [];
  if (list.length >= 4) return [...list, ...list];
  return list;
});

const stationTickerShouldScroll = computed(
  () => (currentStation.value?.farmAlerts.length ?? 0) >= 4
);

const stationTickerDuration = computed(() => {
  const len = currentStation.value?.farmAlerts.length ?? 0;
  return `${Math.max(18, len * 3.6)}s`;
});

// 点位监测面板计算属性
const pointMonitorView = computed(() => {
  const st = currentStation.value;
  if (!st) {
    return {
      title: "场区总览",
      state: "待加载",
      stateColor: COLOR.offline,
      desc: "正在读取场站监测数据",
      value: "—",
      unit: "",
      detail: "",
      rateHint: "点击场景中的分区或设备",
      trendTitle: "",
      trendScale: "",
      trendTime: "",
      sparkPath: ""
    };
  }

  const sel = selectedFacilityId.value;
  if (sel.startsWith("dev:") && selectedZoneDevice.value) {
    const zd = selectedZoneDevice.value;
    const tele = deviceTelemetry.value;
    const pts = tele?.trendPoints ?? [];
    return {
      title: tele?.title || zd.name,
      state: tele?.statusLabel || (zd.online ? "设备在线" : "设备离线"),
      stateColor: zd.online ? COLOR.done : COLOR.offline,
      desc: `${zd.zoneLabel} · ${zd.kindLabel} · SN ${zd.deviceSn}`,
      value: tele?.primaryValue ?? (zd.online ? "在线" : "离线"),
      unit: tele?.primaryUnit ?? "",
      detail: tele?.detailLine || zd.installLocation || zd.zoneLabel,
      rateHint: zd.kind === "camera" ? "实时视频点位" : "真实传感器因子采样",
      trendTitle: tele?.trendTitle || "",
      trendScale: tele?.trendScale || "",
      trendTime: tele?.collectTime || "",
      sparkPath: buildSparkPath(pts.map(p => p.value))
    };
  }

  if (sel.startsWith("barn:")) {
    const barnId = sel.slice(5);
    const barn = st.barns.find(b => b.id === barnId);
    const airPts = st.airHistory
      .filter(
        r => (!barn?.penId || r.penId === barn.penId) && r.temperature != null
      )
      .slice(-24)
      .map(r => Number(r.temperature));
    return {
      title: barn ? `${barn.name} · ${barn.stage}舍` : "栏舍监测",
      state: st.online ? "环境在线" : "设备离线",
      stateColor: st.online ? COLOR.normal : COLOR.offline,
      desc: `${st.name} · 栏舍存栏与温湿度监测`,
      value: barn?.temp != null ? fmtFixed(barn.temp, 1) : fmtInt(barn?.stock),
      unit: barn?.temp != null ? "℃" : "头",
      detail: [
        `存栏 ${fmtInt(barn?.stock)} 头`,
        `湿度 ${fmtNum(barn?.humidity ?? st.avgHumidity, 0)}%`,
        `NH₃ ${fmtNum(barn?.ammonia ?? st.avgAmmonia, 2)} ppm`
      ].join(" · "),
      rateHint: "点击舍旁传感器或摄像头查看单机详情",
      trendTitle: "24h 舍温趋势",
      trendScale: airPts.length
        ? `${fmtFixed(Math.min(...airPts), 1)}—${fmtFixed(Math.max(...airPts), 1)} ℃`
        : "",
      trendTime: st.airHistory.at(-1)?.collectTime
        ? shortDateTime(st.airHistory.at(-1)?.collectTime)
        : "",
      sparkPath: buildSparkPath(airPts)
    };
  }

  if (sel === "tank" || sel === "pump") {
    const lv = st.sewageLevel ?? st.dungLevel;
    const lvPts = [...st.sewageHistory]
      .filter(r => r.liquidLevel != null)
      .reverse()
      .slice(-24)
      .map(r => Number(r.liquidLevel));
    return {
      title: sel === "pump" ? "集污转运泵组" : "集污暂存池",
      state: st.online ? "在线监测" : "设备离线",
      stateColor: st.online ? COLOR.normal : COLOR.offline,
      desc: `集污池容量 ${fmtNum(st.sewagePoolVolume, 1)} m³ · 液位实时监测`,
      value: lv != null ? fmtNum(lv, 2) : fmtNum(st.sewagePoolVolume, 1),
      unit: lv != null ? "m" : st.sewagePoolVolume != null ? "m³" : "",
      detail: `污水池面积 ${fmtNum(st.sewagePoolArea, 1)} ㎡ · 化粪池容量 ${fmtNum(st.dungPoolVolume, 1)} m³`,
      rateHint: "集污暂存分区",
      trendTitle: "池内液位曲线",
      trendScale: lvPts.length
        ? `${fmtNum(Math.min(...lvPts), 2)}—${fmtNum(Math.max(...lvPts), 2)} m`
        : "",
      trendTime: st.sewageHistory[0]?.collectTime
        ? shortDateTime(st.sewageHistory[0]?.collectTime)
        : "",
      sparkPath: buildSparkPath(lvPts)
    };
  }

  if (sel === "treatment") {
    const capVal = st.dungCurrentVolume ?? st.dungPoolVolume;
    return {
      title: `化粪池 · ${st.layout.treatment}`,
      state: st.online ? "在线监测" : "离线",
      stateColor: st.online ? COLOR.normal : COLOR.offline,
      desc: "化粪池容量与液位实时核算",
      value:
        capVal != null
          ? fmtNum(capVal, 1)
          : st.dungLevel != null
            ? fmtNum(st.dungLevel, 2)
            : "—",
      unit: capVal != null ? "m³" : st.dungLevel != null ? "m" : "",
      detail: `设计池容 ${fmtNum(st.dungPoolVolume, 1)} m³ · 当前液位 ${fmtNum(st.dungLevel, 2)} m`,
      rateHint: "化粪处理分区",
      trendTitle: "",
      trendScale: "",
      trendTime: "",
      sparkPath: ""
    };
  }

  if (sel === "outlet") {
    const outPts = [...st.sewageHistory]
      .filter(r => r.flowDirection === 2 && r.dischargeVolume != null)
      .reverse()
      .slice(-24)
      .map(r => Number(r.dischargeVolume));
    return {
      title: "排口计量监测",
      state: (st.flowRate ?? 0) > 0 ? "排口有流" : "在线计量",
      stateColor: (st.flowRate ?? 0) > 0 ? COLOR.done : COLOR.normal,
      desc: `今日排放 ${st.todayDischargeCount} 次 · 昨日总量 ${fmtNum(st.yesterdayDischarge, 2)} m³`,
      value: fmtNum(st.todayDischarge, 2),
      unit: "m³",
      detail: `实时流速 ${fmtNum(st.flowRate, 2)} m³/h · 今日累计排放 ${st.todayDischargeCount} 次`,
      rateHint: "排口计量分区",
      trendTitle: "今日单次排放量曲线",
      trendScale: outPts.length
        ? `${fmtNum(Math.min(...outPts), 2)}—${fmtNum(Math.max(...outPts), 2)} m³`
        : "",
      trendTime: st.sewageHistory[0]?.collectTime
        ? shortDateTime(st.sewageHistory[0]?.collectTime)
        : "",
      sparkPath: buildSparkPath(outPts)
    };
  }

  if (sel === "gate") {
    return {
      title: "出入栏通道监控",
      state: "AI 计数台账",
      stateColor: COLOR.normal,
      desc: "近 30 日进出栏买卖猪只汇总",
      value: fmtInt(st.out30d),
      unit: "头",
      detail: `近30日出栏(卖猪) ${fmtInt(st.out30d)} 头 · 进栏(买猪) ${fmtInt(st.in30d)} 头`,
      rateHint: "出入栏通道分区",
      trendTitle: "",
      trendScale: "",
      trendTime: "",
      sparkPath: ""
    };
  }

  const airPts = st.airHistory
    .filter(r => r.temperature != null)
    .slice(-24)
    .map(r => Number(r.temperature));
  return {
    title: "场区总览",
    state: STATUS_TEXT[st.status],
    stateColor: COLOR[st.status],
    desc: `${st.scaleLabel} · 负责人 ${st.leader}`,
    value: fmtInt(st.stock),
    unit: "头",
    detail: `登记设备 ${st.deviceTotal} 台（在线 ${st.deviceOnline} 台） · 近30日出栏 ${fmtInt(st.out30d)} 头`,
    rateHint: "点击三维场景设备查看画面或数据",
    trendTitle: airPts.length ? "全场环境温度趋势" : "",
    trendScale: airPts.length
      ? `${fmtFixed(Math.min(...airPts), 1)}—${fmtFixed(Math.max(...airPts), 1)} ℃`
      : "",
    trendTime: st.airHistory.at(-1)?.collectTime
      ? shortDateTime(st.airHistory.at(-1)?.collectTime)
      : "",
    sparkPath: buildSparkPath(airPts)
  };
});

// 整改闭环页（#cases）过滤与当前选中工单
const filteredWorkOrders = computed(() =>
  overview.workOrders.filter(o => {
    if (orderFilter.value === "open") return o.status === 1 || o.status === 3;
    if (orderFilter.value === "overdue") return o.status === 3;
    if (orderFilter.value === "done") return o.status === 2 || o.status === 4;
    return true;
  })
);

const activeWorkOrder = computed<BizWorkOrder | null>(() => {
  const list = filteredWorkOrders.value;
  if (!list.length) return null;
  return list.find(o => o.id === selectedOrderId.value) || list[0];
});

const workOrderSummary = computed(() => ({
  open: overview.workOrders.filter(o => o.status === 1 || o.status === 3)
    .length,
  overdue: overview.workOrders.filter(o => o.status === 3).length,
  done: overview.workOrders.filter(o => o.status === 2 || o.status === 4).length
}));

function buildSparkPath(values: number[], w = 340, h = 62): string {
  if (values.length < 2) return "";
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  return values
    .map(
      (v, i) =>
        `${i ? "L" : "M"}${((i / (values.length - 1)) * w).toFixed(1)},${(
          h -
          5 -
          ((v - lo) / span) * (h - 10)
        ).toFixed(1)}`
    )
    .join(" ");
}

function fitStage() {
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  scaleFactor.value = s;
  const dx = (window.innerWidth - 1920 * s) / 2;
  const dy = (window.innerHeight - 1080 * s) / 2;
  hudTransform.value = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s})`;
}

function syncQueryState(nextView: SubView, stId?: string) {
  const query: Record<string, string> = {};
  if (nextView !== "overview") query.view = nextView;
  if (stId) query.station = stId;
  void router.replace({ path: "/bigscreen", query });
}

function hoverSite(id: string | null) {
  hoveredSiteId.value = id;
  countyScene?.spotlight(id);
}

function alertColor(alert: BizAlert): string {
  if (alert.alertLevel === 1) return COLOR.overdue;
  if (alert.alertLevel === 2) return COLOR.attention;
  return COLOR.normal;
}

function orderColor(order: BizWorkOrder): string {
  if (order.status === 3) return COLOR.overdue;
  if (order.status === 1) return COLOR.attention;
  return COLOR.done;
}

function orderStatusText(status?: number): string {
  return (
    { 1: "处置中", 2: "已办结", 3: "已超期", 4: "超期完成" }[status ?? 0] ||
    "待处理"
  );
}

function farmNameById(farmId: number): string {
  return overview.farmNameMap.get(farmId) || `养殖场 #${farmId}`;
}

function openAlertModal(opts: {
  category?: AlertCategoryFilter;
  farmId?: number;
  status?: number;
  alert?: BizAlert | null;
}) {
  alertModal.category = opts.category ?? "all";
  alertModal.farmId = opts.farmId;
  alertModal.status = opts.status;
  alertModal.alert = opts.alert ?? null;
  alertModal.visible = true;
}

function handleAlertModalEnterFarm(farmId: number) {
  alertModal.visible = false;
  const target = overview.stations.find(s => s.farmId === farmId);
  if (target) {
    if (view.value === "overview") enterStation(target.id);
    else switchToView("station", target.id);
  }
}

async function handleSelectFacilityOrDevice(id: string) {
  selectedFacilityId.value = id;
  pipChannel.value = "main";
  pipHiddenManually.value = false;
  const st = currentStation.value;
  if (!st || !id.startsWith("dev:")) {
    deviceTelemetry.value = null;
    return;
  }
  const zd = st.zoneDevices.find(d => d.key === id);
  if (!zd) return;
  deviceTelemetry.value = await fetchZoneDeviceTelemetry(st, zd);
}

function selectInFarm3D(id: string) {
  if (farmScene) {
    farmScene.select(id);
  } else {
    void handleSelectFacilityOrDevice(id);
  }
}

async function mountCurrentStationScene() {
  const st = currentStation.value;
  const canvas = farmCanvasRef.value;
  const labels = farmLabelsRef.value;
  if (!st || !canvas || !labels) return;

  farmScene?.dispose();
  farmScene = null;
  selectedFacilityId.value = "overall";
  deviceTelemetry.value = null;

  if (!st.detailLoaded) {
    await hydrateStationDetail(st);
  }

  if (view.value !== "station" || currentStation.value?.id !== st.id) return;

  farmScene = mountFarm(canvas, labels, {
    station: st,
    read: () => ({
      online: st.online,
      level: st.levelPct ?? 0,
      flow: st.flowRate ?? 0,
      pump: (st.flowRate ?? 0) > 0,
      barns: st.barns.map(b => ({
        id: b.id,
        temp: b.temp ?? st.avgTemp,
        humidity: b.humidity ?? st.avgHumidity,
        fansRunning: b.fansRunning
      }))
    }),
    onSelect: id => {
      void handleSelectFacilityOrDevice(id);
    },
    onPatrol: p => {
      Object.assign(patrolInfo, p);
    },
    onState: s => {
      Object.assign(farmEngineState, s);
    }
  });

  const alertMap: Record<string, string> = {};
  if (st.unhandledAlertCount > 0) {
    const hasSewage = st.farmAlerts.some(
      a => a.status === 0 && a.alertType >= 7 && a.alertType <= 10
    );
    if (hasSewage) {
      alertMap.tank = st.highAlertCount > 0 ? COLOR.overdue : COLOR.attention;
      alertMap.outlet = COLOR.attention;
    }
  }
  farmScene.setAlerts(alertMap);
}

function enterStation(stationId: string) {
  if (enteringStation.value) return;
  const target = overview.stations.find(s => s.id === stationId);
  if (!target) return;

  if (view.value !== "overview") {
    switchToView("station", target.id);
    return;
  }

  enteringStation.value = true;
  hoverSite(target.id);
  countyScene?.focus(target.id);
  setTimeout(() => {
    fading.value = true;
  }, 750);
  setTimeout(() => {
    activeStationId.value = target.id;
    view.value = "station";
    countyScene?.setActive(false);
    syncQueryState("station", target.id);
    enteringStation.value = false;
    void nextTick(() => {
      void mountCurrentStationScene();
      setTimeout(() => {
        fading.value = false;
      }, 140);
    });
  }, 1050);
}

function enterStationByFarmId(farmId: number) {
  const st = overview.stations.find(s => s.farmId === farmId);
  if (st) enterStation(st.id);
}

function switchToView(next: SubView, stationId?: string) {
  if (
    next === view.value &&
    (!stationId || stationId === activeStationId.value)
  ) {
    return;
  }
  fading.value = true;
  setTimeout(() => {
    const prev = view.value;
    if (prev === "station" && next !== "station") {
      farmScene?.dispose();
      farmScene = null;
      patrolInfo.active = false;
    }
    if (stationId) activeStationId.value = stationId;
    else if (
      next === "station" &&
      !activeStationId.value &&
      overview.stations[0]
    ) {
      activeStationId.value = overview.stations[0].id;
    }
    view.value = next;
    hoverSite(null);
    countyScene?.setActive(next === "overview");
    if (next === "overview" && prev !== "overview") {
      countyScene?.focus(null);
    }
    syncQueryState(
      next,
      next === "station" ? activeStationId.value : undefined
    );

    void nextTick(() => {
      if (next === "station") {
        void mountCurrentStationScene();
      }
      setTimeout(() => {
        fading.value = false;
      }, 140);
    });
  }, 220);
}

function syncCountySites(immediate = false) {
  if (!countyScene) return;
  countyScene.setSites(
    overview.stations.map(s => ({
      id: s.id,
      x: s.x,
      z: s.z,
      color: COLOR[s.status],
      online: s.online
    })),
    immediate
  );
}

async function reloadData(isInitial = false) {
  loadingData.value = true;
  try {
    const data = await loadOverviewData();
    Object.assign(overview, data);
    period30dLabel.value = getTimeRanges().period30dLabel;
    if (!activeStationId.value && data.stations[0]) {
      activeStationId.value = data.stations[0].id;
    }
    syncCountySites(!isInitial);
    if (view.value === "station" && currentStation.value) {
      await mountCurrentStationScene();
    }
  } finally {
    loadingData.value = false;
  }
}

// ---------- 自动巡览 ----------
function stopDemo() {
  if (demoTimer) {
    clearTimeout(demoTimer);
    demoTimer = null;
  }
  demoRunning.value = false;
  demoCaption.value = "";
  farmScene?.toggleTour(false);
}

function playDemoStep() {
  if (!demoRunning.value || !overview.stations.length) return;
  const firstSt = overview.stations[0];
  const steps: { run: () => void; text: string; dur: number }[] = [
    {
      run: () => switchToView("overview"),
      text: `全县接入养殖场 ${overview.stations.length} 家，存栏 ${fmtInt(overview.totalStock)} 头，预警总数 ${fmtInt(overview.totalAlertCount)} 条`,
      dur: 7000
    },
    {
      run: () => enterStation(firstSt.id),
      text: `进入「${firstSt.name}」三维数字孪生场站，查看分区设备与今日排污数据`,
      dur: 9000
    },
    {
      run: () => {
        farmScene?.toggleTour(true);
      },
      text: `自动巡场：依次巡检猪舍、集污池、化粪池及排口计量设备`,
      dur: 16000
    },
    {
      run: () => {
        farmScene?.toggleTour(false);
        switchToView("cases");
      },
      text: `问题整改闭环：共 ${overview.workOrders.length} 项工单留痕管理`,
      dur: 7000
    }
  ];
  const cur = steps[demoStep % steps.length];
  cur.run();
  demoCaption.value = cur.text;
  demoTimer = setTimeout(() => {
    demoStep++;
    playDemoStep();
  }, cur.dur);
}

function toggleDemo() {
  if (demoRunning.value) stopDemo();
  else {
    demoRunning.value = true;
    demoStep = 0;
    playDemoStep();
  }
}

function resetAllView() {
  stopDemo();
  alertModal.visible = false;
  deviceModalVisible.value = false;
  if (view.value !== "overview") {
    switchToView("overview");
  } else {
    countyScene?.resetView();
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void rootRef.value?.requestFullscreen?.();
  }
}

function backToAdmin() {
  stopDemo();
  void router.push("/welcome");
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    if (deviceModalVisible.value) {
      deviceModalVisible.value = false;
      return;
    }
    if (alertModal.visible) {
      alertModal.visible = false;
      return;
    }
    stopDemo();
    if (view.value !== "overview") switchToView("overview");
  }
}

watch(
  () => activeStationId.value,
  () => {
    if (view.value === "station") {
      void mountCurrentStationScene();
    }
  }
);

onMounted(async () => {
  fitStage();
  window.addEventListener("resize", fitStage);
  window.addEventListener("keydown", onKeyDown);

  clockTimer = setInterval(() => {
    const p = nowChinaParts();
    clockDate.value = p.dateDots;
    clockTime.value = p.time;
  }, 1000);

  if (countyCanvasRef.value) {
    countyScene = createCountyScene(countyCanvasRef.value, [], {
      onPick: id => enterStation(id),
      onHover: id => hoverSite(id)
    });
    countyScene.onFrame(() => {
      if (view.value !== "overview" || !countyScene) return;
      const sc = scaleFactor.value;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const leftMargin = (w - 1920 * sc) / 2;
      const rightEdge = w - leftMargin;

      for (const s of overview.stations) {
        const el = tagElMap.get(s.id);
        if (!el) continue;
        const p = countyScene.screen(countyScene.top(s.id));
        const inSafeZone =
          p.visible &&
          p.x > leftMargin + 440 * sc &&
          p.x < rightEdge - 440 * sc &&
          p.y > 215 * sc &&
          p.y < h - 80 * sc;
        el.style.visibility = inSafeZone ? "visible" : "hidden";
        el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) scale(${sc})`;
      }
    });
  }

  await reloadData(true);

  // 恢复地址栏查询参数中的子页面状态
  const qView = route.query.view as string | undefined;
  const qStation = route.query.station as string | undefined;
  if (qStation && overview.stations.some(s => s.id === qStation)) {
    activeStationId.value = qStation;
  }
  if (qView === "station" || qView === "cases") {
    view.value = qView;
    countyScene?.setActive(false);
    if (qView === "station") {
      await nextTick();
      await mountCurrentStationScene();
    }
  }

  // 每 60 秒自动静默同步一次真实数据
  refreshTimer = setInterval(() => {
    if (!document.hidden && view.value === "overview") {
      void reloadData(false);
    }
  }, 60000);
});

onBeforeUnmount(() => {
  stopDemo();
  if (clockTimer) clearInterval(clockTimer);
  if (refreshTimer) clearInterval(refreshTimer);
  window.removeEventListener("resize", fitStage);
  window.removeEventListener("keydown", onKeyDown);
  farmScene?.dispose();
  countyScene?.dispose();
});
</script>

<template>
  <div
    ref="rootRef"
    class="wuxi-v10-root"
    :data-view="view"
    :data-scale="scaleFactor"
    :style="bgCssVar"
  >
    <!-- 全县三维 WebGL 画布 & 场站数字孪生 WebGL 画布 -->
    <canvas ref="countyCanvasRef" class="gl-canvas" />
    <canvas ref="farmCanvasRef" class="farm-gl-canvas" />
    <div class="vignette" />

    <!-- 全县三维场站悬浮标牌（点击预警数弹出明细，点击卡片下钻场站） -->
    <div class="labels-layer">
      <div
        v-for="s in overview.stations"
        :key="s.id"
        :ref="el => setTagRef(s.id, el)"
        class="tag"
        :class="{ spot: hoveredSiteId === s.id }"
        :style="{ '--c': COLOR[s.status] }"
        @mouseenter="hoverSite(s.id)"
        @mouseleave="hoverSite(null)"
        @click="enterStation(s.id)"
      >
        <div class="tag-in">
          <b>{{ s.name }}</b>
          <span
            v-if="s.unhandledAlertCount > 0"
            class="tag-sub is-alert"
            title="点击查看本场预警明细"
            @click.stop="openAlertModal({ farmId: s.farmId, status: 0 })"
          >
            <i>{{ s.unhandledAlertCount }}</i
            >条未处理预警
          </span>
          <span v-else-if="!s.online" class="tag-sub">采集设备离线</span>
          <span v-else class="tag-sub">
            <i>{{ fmtInt(s.stock) }}</i
            >头
          </span>
          <em>
            存栏 {{ fmtInt(s.stock) }} 头 · 设备 {{ s.deviceOnline }}/{{
              s.deviceTotal
            }}
            台<br />点击进入三维场站 ›
          </em>
        </div>
      </div>
    </div>

    <!-- 场站三维分区与真实设备悬浮标牌挂载容器 -->
    <div ref="farmLabelsRef" class="farm-labels-layer" />

    <!-- 1920x1080 等比自适应 HUD 主舞台 -->
    <div class="hud-stage" :style="{ transform: hudTransform }">
      <!-- 顶部标题与全局导航栏 -->
      <header class="top">
        <div class="top-left">
          <b>重庆市 · 巫溪县</b>
          <div class="nav">
            <button
              v-if="view !== 'overview'"
              class="btn-back"
              @click="
                switchToView(
                  view === 'cases' && activeStationId ? 'station' : 'overview'
                )
              "
            >
              ‹ 返回
            </button>
            <nav class="crumbs">
              <button
                :class="{ cur: view === 'overview' }"
                @click="switchToView('overview')"
              >
                全域态势
              </button>
              <i>/</i>
              <button
                :class="{ cur: view === 'station' }"
                @click="switchToView('station', activeStationId)"
              >
                场站巡检
              </button>
              <i>/</i>
              <button
                :class="{ cur: view === 'cases' }"
                @click="switchToView('cases')"
              >
                整改闭环
              </button>
            </nav>
          </div>
        </div>

        <div class="top-title">
          <svg
            viewBox="0 0 1920 96"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="v10-hl" x1="0" x2="1">
                <stop offset="0" stop-color="#3fe0ff" stop-opacity="0" />
                <stop offset=".22" stop-color="#3fe0ff" stop-opacity=".55" />
                <stop offset=".5" stop-color="#b9f6ff" />
                <stop offset=".78" stop-color="#3fe0ff" stop-opacity=".55" />
                <stop offset="1" stop-color="#3fe0ff" stop-opacity="0" />
              </linearGradient>
              <linearGradient id="v10-hf" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#0b3550" stop-opacity="0" />
                <stop offset="1" stop-color="#0d4a6a" stop-opacity=".55" />
              </linearGradient>
            </defs>
            <path d="M560 0 L610 74 H1310 L1360 0 Z" fill="url(#v10-hf)" />
            <path
              d="M0 58 H520 L556 86 H1364 L1400 58 H1920"
              fill="none"
              stroke="url(#v10-hl)"
              stroke-width="1.5"
            />
          </svg>
          <h1>巫溪县养殖生产与环保监管</h1>
        </div>

        <div class="top-right">
          <div class="clock">
            <span>{{ clockDate }}</span>
            <b>{{ clockTime }}</b>
          </div>
          <button
            class="btn-demo"
            :class="{ on: demoRunning }"
            @click="toggleDemo"
          >
            <i />{{ demoRunning ? "巡览中" : "自动巡览" }}
          </button>
          <button title="刷新实时接口数据" @click="reloadData(false)">
            刷新
          </button>
          <button title="恢复初始视角" @click="resetAllView">重置</button>
          <button title="切换全屏" @click="toggleFullscreen">全屏</button>
          <button title="返回管理后台" @click="backToAdmin">返回后台</button>
        </div>
      </header>

      <!-- ==================== 页面 1：全域态势（#overview） ==================== -->
      <div class="map-heading">
        <span>COUNTY SITUATION</span>
        <h2>巫溪县域监管一张图</h2>
        <p>生产分布 · 环境超标监测 · 化粪排污监管</p>
      </div>

      <div class="map-legend">
        <span><i class="normal" />运行正常</span>
        <span><i class="attention" />有待处理预警</span>
        <span><i class="overdue" />高风险/逾期</span>
        <span><i class="offline" />采集离线</span>
      </div>

      <!-- 顶部 6 项核心指标（右 3 项替换为：空气预警条数、排污预警条数、总条数，点击弹出预警明细） -->
      <section class="kpis">
        <div class="kpi">
          <label>接入养殖场</label>
          <b class="teal">{{ fmtInt(overview.stations.length) }}</b>
          <em>个</em>
          <small>
            在线 {{ onlineFarmCount }} 场 · 登记设备 {{ totalDeviceCount }} 台
          </small>
        </div>

        <div class="kpi">
          <label>最新上报存栏</label>
          <b>{{ fmtInt(overview.totalStock) }}</b>
          <em>头</em>
          <small>全县实时存栏台账汇总</small>
        </div>

        <div class="kpi">
          <label>近30日出栏</label>
          <b>{{ fmtInt(overview.totalOut30d) }}</b>
          <em>头</em>
          <small>{{ period30dLabel }} 出栏台账</small>
        </div>

        <div
          class="kpi clickable"
          title="点击查看空气预警明细"
          @click="openAlertModal({ category: 'air' })"
        >
          <label>
            <span>空气预警条数</span>
            <span class="kpi-hint">明细 ›</span>
          </label>
          <b :class="{ amber: overview.airAlertCount > 0 }">
            {{ fmtInt(overview.airAlertCount) }}
          </b>
          <em>条</em>
          <small>温湿度 / 氨气 / 硫化氢超标</small>
        </div>

        <div
          class="kpi clickable"
          title="点击查看排污预警明细"
          @click="openAlertModal({ category: 'sewage' })"
        >
          <label>
            <span>排污预警条数</span>
            <span class="kpi-hint">明细 ›</span>
          </label>
          <b :class="{ amber: overview.sewageAlertCount > 0 }">
            {{ fmtInt(overview.sewageAlertCount) }}
          </b>
          <em>条</em>
          <small>液位 / 容量 / 偷排 / 日排放超标</small>
        </div>

        <div
          class="kpi clickable"
          title="点击查看全部预警明细"
          @click="openAlertModal({ category: 'all' })"
        >
          <label>
            <span>预警总条数</span>
            <span class="kpi-hint">明细 ›</span>
          </label>
          <b :class="{ red: overview.unhandledAlertCount > 0 }">
            {{ fmtInt(overview.totalAlertCount) }}
          </b>
          <em>条</em>
          <small>
            未处理 {{ overview.unhandledAlertCount }} 条 · 高风险
            {{ overview.highAlertCount }} 条
          </small>
        </div>
      </section>

      <!-- 全域态势左列：生产规模分布 + 进出栏近期变化（各场买卖猪只记录） -->
      <aside class="col left overview-col">
        <section class="panel" style="flex: 0.92">
          <div class="ph">
            <h3>生产规模分布</h3>
            <small>
              {{ overview.stations.length }} 场合计
              <b>{{ fmtInt(overview.totalStock) }}</b> 头
            </small>
          </div>
          <div class="pb">
            <div v-if="overview.stations.length" class="stock-list">
              <div
                v-for="(s, idx) in overview.stations"
                :key="s.id"
                class="srow"
                :class="{ spot: hoveredSiteId === s.id }"
                @mouseenter="hoverSite(s.id)"
                @mouseleave="hoverSite(null)"
                @click="enterStation(s.id)"
              >
                <em>{{ String(idx + 1).padStart(2, "0") }}</em>
                <span :title="s.name">{{ s.name }}</span>
                <div class="bar">
                  <i
                    :style="{
                      width: `${Math.min(100, (s.stock / maxStock) * 100)}%`
                    }"
                  />
                </div>
                <strong>{{ fmtInt(s.stock) }}</strong>
              </div>
            </div>
            <div v-else class="empty-tip">
              {{
                loadingData ? "正在加载养殖场存栏数据..." : "暂无接入养殖场数据"
              }}
            </div>
            <p class="note">单位：头　｜　点击任意养殖场进入三维场站巡检</p>
          </div>
        </section>

        <section class="panel" style="flex: 1.08">
          <div class="ph">
            <h3>进出栏近期变化</h3>
            <small>{{ period30dLabel }}</small>
          </div>
          <div class="pb">
            <div class="trade-summary">
              <div>
                <small>买猪 · 进栏</small>
                <b class="teal">{{ fmtInt(overview.totalIn30d) }}</b>
                <em>头</em>
              </div>
              <div>
                <small>卖猪 · 出栏</small>
                <b class="amber">{{ fmtInt(overview.totalOut30d) }}</b>
                <em>头</em>
              </div>
              <div>
                <small>近期记录</small>
                <b>{{ fmtInt(overview.entryExitRecords.length) }}</b>
                <em>笔</em>
              </div>
            </div>

            <div
              v-if="overview.entryExitRecords.length"
              class="scroll-table-wrap"
            >
              <table class="hud-table">
                <thead>
                  <tr>
                    <th style="width: 34%">养殖场</th>
                    <th style="width: 24%">买卖方向</th>
                    <th style="width: 18%" class="ta-r">头数</th>
                    <th style="width: 24%" class="ta-r">记录时间</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="rec in overview.entryExitRecords.slice(0, 30)"
                    :key="rec.id"
                    class="clickable-row"
                    @click="enterStationByFarmId(rec.farmId)"
                  >
                    <td :title="farmNameById(rec.farmId)">
                      {{ farmNameById(rec.farmId) }}
                    </td>
                    <td>
                      <span
                        class="trade-badge"
                        :class="rec.recordType === 1 ? 'buy' : 'sell'"
                      >
                        {{ rec.recordType === 1 ? "买猪·进栏" : "卖猪·出栏" }}
                      </span>
                    </td>
                    <td
                      class="ta-r num"
                      style="font-size: 16px; font-weight: 600"
                    >
                      {{ fmtInt(rec.finalCount ?? rec.aiCount ?? 0) }}
                    </td>
                    <td class="ta-r num mu">
                      {{ shortDateTime(rec.recordTime) }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="empty-tip">近期暂无各场买卖猪只进出栏记录</div>
          </div>
        </section>
      </aside>

      <!-- 全域态势右列：环境指标超标养殖场与数值 + 各养殖场化粪池容量和昨日排污总量排序 -->
      <aside class="col right overview-col">
        <section class="panel" style="flex: 1.08">
          <div class="ph">
            <h3>环境指标超标监测</h3>
            <small>
              <button
                class="more-btn"
                @click="openAlertModal({ category: 'all' })"
              >
                全部 {{ overview.airAlertCount + overview.sewageAlertCount }} 条
                ›
              </button>
            </small>
          </div>
          <div class="pb">
            <div class="chips">
              <button
                title="点击查看空气超标预警明细"
                @click="openAlertModal({ category: 'air' })"
              >
                <b class="cy">{{ fmtInt(overview.airAlertCount) }}</b>
                <small>空气超标</small>
              </button>
              <button
                title="点击查看排污超标预警明细"
                @click="openAlertModal({ category: 'sewage' })"
              >
                <b class="amber">{{ fmtInt(overview.sewageAlertCount) }}</b>
                <small>排污超标</small>
              </button>
              <button
                title="点击查看未处理预警明细"
                @click="openAlertModal({ category: 'all', status: 0 })"
              >
                <b class="red">{{ fmtInt(overview.unhandledAlertCount) }}</b>
                <small>未处理</small>
              </button>
            </div>

            <div v-if="overview.exceedAlerts.length" class="exceed-list">
              <button
                v-for="item in overview.exceedAlerts.slice(0, 12)"
                :key="item.id"
                class="exceed-card"
                :style="{ '--c': alertColor(item) }"
                @mouseenter="hoverSite(`F${item.farmId}`)"
                @mouseleave="hoverSite(null)"
                @click="openAlertModal({ alert: item })"
              >
                <div class="ex-top">
                  <strong>
                    {{ item.farmName || farmNameById(item.farmId) }}
                    <template v-if="item.penName">
                      · {{ item.penName }}</template
                    >
                  </strong>
                  <span class="ex-tag">
                    {{ ALERT_STATUS_MAP[item.status] || "预警" }}
                  </span>
                </div>
                <div class="ex-mid">
                  <span class="ex-metric">
                    {{ alertTypeName(item.alertType) }}
                  </span>
                  <span class="ex-val">
                    {{
                      item.alertValue != null
                        ? `${fmtNum(item.alertValue, 2)}${item.unit || ""}`
                        : "超标"
                    }}
                    <small v-if="item.thresholdValue">
                      / 阈值 {{ item.thresholdValue }}
                    </small>
                  </span>
                </div>
                <div class="ex-foot">
                  <span>{{ ALERT_LEVEL_MAP[item.alertLevel] || "预警" }}</span>
                  <span class="num">{{ shortDateTime(item.alertTime) }}</span>
                </div>
              </button>
            </div>
            <div v-else class="empty-tip">当前无环境指标超标养殖场记录</div>
          </div>
        </section>

        <section class="panel" style="flex: 0.92">
          <div class="ph">
            <h3>化粪池容量与昨日排污</h3>
            <small>按昨日排污总量排序</small>
          </div>
          <div class="pb">
            <div class="srank-head">
              <span>#</span>
              <span>养殖场</span>
              <span style="text-align: right">化粪池容量</span>
              <span style="text-align: right">昨日排污总量</span>
            </div>

            <div v-if="overview.sewageRank.length" class="sewage-rank-list">
              <div
                v-for="(s, idx) in overview.sewageRank"
                :key="s.id"
                class="srank-row"
                :class="{ spot: hoveredSiteId === s.id }"
                @mouseenter="hoverSite(s.id)"
                @mouseleave="hoverSite(null)"
                @click="enterStation(s.id)"
              >
                <span class="rk" :class="{ top1: idx === 0 }">
                  {{ String(idx + 1).padStart(2, "0") }}
                </span>
                <span class="fn" :title="s.name">
                  {{ s.name }}
                  <small v-if="s.dungLevel != null">
                    当前液位 {{ fmtNum(s.dungLevel, 2) }} m
                  </small>
                  <small v-else-if="s.sewagePoolVolume != null">
                    集污池容 {{ fmtNum(s.sewagePoolVolume, 1) }} m³
                  </small>
                </span>
                <b class="vol">
                  {{ fmtNum(s.dungPoolVolume, 1) }}
                  <small v-if="s.dungPoolVolume != null">m³</small>
                </b>
                <b class="dis">
                  {{ fmtNum(s.yesterdayDischarge, 2) }}
                  <small>m³</small>
                </b>
              </div>
            </div>
            <div v-else class="empty-tip">暂无养殖场化粪池与排污统计数据</div>
          </div>
        </section>
      </aside>

      <!-- ==================== 页面 2：场站巡检（#station） ==================== -->
      <section v-if="view === 'station' && currentStation" class="sub-page">
        <div class="page-head station-head">
          <div class="ttl">
            <h2>{{ currentStation.name }}</h2>
            <span class="chip" :style="{ '--c': COLOR[currentStation.status] }">
              {{ STATUS_TEXT[currentStation.status] }}
            </span>
            <span class="mu">
              {{ currentStation.scaleLabel }} · {{ currentStation.address }} ·
              负责人 {{ currentStation.leader }}
            </span>
          </div>
          <nav class="switch">
            <button
              v-for="t in overview.stations"
              :key="t.id"
              :class="{ on: t.id === currentStation.id }"
              :style="{ '--c': COLOR[t.status] }"
              @click="
                activeStationId = t.id;
                syncQueryState('station', t.id);
              "
            >
              <i />{{ t.name }}
            </button>
          </nav>
        </div>

        <!-- 场站左列：全场生产概况（移除防疫待办） + 栋舍运行总览 + 分区设备状态 -->
        <aside class="col left">
          <section class="panel" style="flex: none">
            <div class="ph">
              <h3>全场生产概况</h3>
              <small>{{ currentStation.barns.length }} 栋栏舍汇总</small>
            </div>
            <div class="pb">
              <div class="d2">
                <div>
                  <small>当前存栏</small>
                  <b>{{ fmtInt(currentStation.stock) }}</b>
                  <em>头</em>
                </div>
                <div>
                  <small>近30日出栏</small>
                  <b>{{ fmtInt(currentStation.out30d) }}</b>
                  <em>头</em>
                </div>
              </div>
              <div class="kv" style="margin-top: 8px">
                <span>全场均温 / 湿度</span>
                <b>
                  {{
                    currentStation.avgTemp != null
                      ? `${fmtFixed(currentStation.avgTemp, 1)} ℃`
                      : "—"
                  }}
                  <small class="mu" style="font-size: 13px">/</small>
                  {{
                    currentStation.avgHumidity != null
                      ? `${fmtNum(currentStation.avgHumidity, 0)} %`
                      : "—"
                  }}
                </b>
              </div>
              <div class="kv">
                <span>氨气 / 硫化氢浓度</span>
                <b>
                  {{
                    currentStation.avgAmmonia != null
                      ? `${fmtNum(currentStation.avgAmmonia, 2)} ppm`
                      : "—"
                  }}
                  <small class="mu" style="font-size: 13px">/</small>
                  {{
                    currentStation.avgH2s != null
                      ? `${fmtNum(currentStation.avgH2s, 2)} ppm`
                      : "—"
                  }}
                </b>
              </div>
            </div>
          </section>

          <section class="panel" style="flex: none">
            <div class="ph">
              <h3>栋舍运行总览</h3>
              <small>点击行进入舍内查看</small>
            </div>
            <div class="pb">
              <table class="barns-table">
                <thead>
                  <tr>
                    <th>栋舍</th>
                    <th>存栏 / 核定</th>
                    <th>温度 ℃</th>
                    <th>湿度 %</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="b in currentStation.barns"
                    :key="b.id"
                    :class="{ sel: selectedFacilityId === `barn:${b.id}` }"
                    @click="selectInFarm3D(`barn:${b.id}`)"
                  >
                    <td>
                      {{ b.name }} <small>{{ b.stage }}</small>
                    </td>
                    <td>
                      {{ fmtInt(b.stock)
                      }}<small v-if="b.capacity">
                        / {{ fmtInt(b.capacity) }}</small
                      >
                    </td>
                    <td>
                      {{
                        (b.temp ?? currentStation.avgTemp) != null
                          ? fmtFixed(b.temp ?? currentStation.avgTemp, 1)
                          : "—"
                      }}
                    </td>
                    <td>
                      {{
                        (b.humidity ?? currentStation.avgHumidity) != null
                          ? fmtNum(b.humidity ?? currentStation.avgHumidity, 0)
                          : "—"
                      }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="panel" style="flex: 1; min-height: 0">
            <div class="ph">
              <h3>分区设备状态</h3>
              <small>
                登记 <b>{{ currentStation.deviceTotal }}</b> 台 · 在线
                <b class="teal">{{ currentStation.deviceOnline }}</b> 台
              </small>
            </div>
            <div class="pb">
              <div class="drows">
                <div class="drow">
                  <span>视频监控</span>
                  <div class="dbar">
                    <i
                      :style="{
                        width: `${currentStation.cameraTotal ? (currentStation.cameraOnline / currentStation.cameraTotal) * 100 : 0}%`
                      }"
                    />
                  </div>
                  <b>
                    {{ currentStation.cameraOnline
                    }}<small> / {{ currentStation.cameraTotal }}</small>
                  </b>
                  <em
                    :class="
                      currentStation.cameraTotal - currentStation.cameraOnline >
                      0
                        ? 'amber'
                        : 'mu'
                    "
                  >
                    {{
                      currentStation.cameraTotal === 0
                        ? "未登记"
                        : currentStation.cameraOnline ===
                            currentStation.cameraTotal
                          ? "全部在线"
                          : `离线 ${currentStation.cameraTotal - currentStation.cameraOnline}`
                    }}
                  </em>
                </div>

                <div class="drow">
                  <span>环境传感</span>
                  <div class="dbar">
                    <i
                      :style="{
                        width: `${currentStation.envDeviceTotal ? (currentStation.envDeviceOnline / currentStation.envDeviceTotal) * 100 : 0}%`
                      }"
                    />
                  </div>
                  <b>
                    {{ currentStation.envDeviceOnline
                    }}<small> / {{ currentStation.envDeviceTotal }}</small>
                  </b>
                  <em
                    :class="
                      currentStation.envDeviceTotal -
                        currentStation.envDeviceOnline >
                      0
                        ? 'amber'
                        : 'mu'
                    "
                  >
                    {{
                      currentStation.envDeviceTotal === 0
                        ? "未登记"
                        : currentStation.envDeviceOnline ===
                            currentStation.envDeviceTotal
                          ? "全部在线"
                          : `离线 ${currentStation.envDeviceTotal - currentStation.envDeviceOnline}`
                    }}
                  </em>
                </div>

                <div class="drow">
                  <span>排污计量</span>
                  <div class="dbar">
                    <i
                      :style="{
                        width: `${currentStation.sewageDeviceTotal ? (currentStation.sewageDeviceOnline / currentStation.sewageDeviceTotal) * 100 : 0}%`
                      }"
                    />
                  </div>
                  <b>
                    {{ currentStation.sewageDeviceOnline
                    }}<small> / {{ currentStation.sewageDeviceTotal }}</small>
                  </b>
                  <em
                    :class="
                      currentStation.sewageDeviceTotal -
                        currentStation.sewageDeviceOnline >
                      0
                        ? 'amber'
                        : 'mu'
                    "
                  >
                    {{
                      currentStation.sewageDeviceTotal === 0
                        ? "未登记"
                        : currentStation.sewageDeviceOnline ===
                            currentStation.sewageDeviceTotal
                          ? "全部在线"
                          : `离线 ${currentStation.sewageDeviceTotal - currentStation.sewageDeviceOnline}`
                    }}
                  </em>
                </div>
              </div>

              <div v-if="filteredZoneDevices.length" class="zone-dev-pills">
                <button
                  v-for="zd in filteredZoneDevices"
                  :key="zd.key"
                  :class="{
                    sel: selectedFacilityId === zd.key,
                    off: !zd.online
                  }"
                  :title="`${zd.zoneLabel} · ${zd.name}（点击定位并查看画面或数据）`"
                  @click="selectInFarm3D(zd.key)"
                >
                  <i />
                  <span>{{ zd.name }}</span>
                </button>
              </div>
              <div v-else class="empty-tip" style="font-size: 12px">
                当前分区暂无已登记设备
              </div>
            </div>
          </section>
        </aside>

        <!-- 场站右列：点位监测 + 化粪池当前容量与今日排放 + 预警明细滚动列表 -->
        <aside class="col right">
          <section class="panel" style="flex: none; min-height: 274px">
            <div class="ph">
              <h3>点位监测</h3>
              <small>
                <button
                  v-if="selectedZoneDevice"
                  class="more-btn"
                  @click="deviceModalVisible = true"
                >
                  {{
                    selectedZoneDevice.kind === "camera"
                      ? "放大画面 ›"
                      : "详细数据 ›"
                  }}
                </button>
                <span v-else>{{ pointMonitorView.rateHint }}</span>
              </small>
            </div>
            <div class="pb">
              <div class="pm-top">
                <h4 :title="pointMonitorView.title">
                  {{ pointMonitorView.title }}
                </h4>
                <span
                  class="chip"
                  :style="{ '--c': pointMonitorView.stateColor }"
                >
                  {{ pointMonitorView.state }}
                </span>
              </div>
              <p class="mu" style="font-size: 12.5px; margin-top: 3px">
                {{ pointMonitorView.desc }}
              </p>
              <div class="pm-val">
                <b>{{ pointMonitorView.value }}</b>
                <em>{{ pointMonitorView.unit }}</em>
              </div>
              <p style="font-size: 13px; color: #b8d4e3; line-height: 1.45">
                {{ pointMonitorView.detail }}
              </p>

              <div v-if="pointMonitorView.sparkPath" class="trend">
                <div class="kv mu" style="height: 20px; font-size: 12px">
                  <span>{{ pointMonitorView.trendTitle }}</span>
                  <span>{{ pointMonitorView.trendTime }}</span>
                </div>
                <svg viewBox="0 0 340 62" preserveAspectRatio="none">
                  <path
                    d="M0 5H340M0 31H340M0 57H340"
                    stroke="rgba(96,204,255,.12)"
                    stroke-dasharray="3 5"
                  />
                  <path
                    :d="pointMonitorView.sparkPath"
                    fill="none"
                    stroke="#3fe0ff"
                    stroke-width="2"
                  />
                </svg>
                <div class="kv mu" style="height: 18px; font-size: 11.5px">
                  <span>{{ pointMonitorView.trendScale }}</span>
                  <span>真实采样序列</span>
                </div>
              </div>
            </div>
          </section>

          <!-- 红框调整：化粪池当前容量，今日排放次数和量 -->
          <section class="panel" style="flex: none">
            <div class="ph">
              <h3>化粪池与今日排污</h3>
              <small>点击卡片定位三维设施</small>
            </div>
            <div class="pb">
              <div class="septic-metrics">
                <button
                  :class="{ sel: selectedFacilityId === 'treatment' }"
                  @click="selectInFarm3D('treatment')"
                >
                  <small>化粪池当前容量</small>
                  <b>
                    {{
                      currentStation.dungCurrentVolume != null
                        ? fmtNum(currentStation.dungCurrentVolume, 1)
                        : currentStation.dungPoolVolume != null
                          ? fmtNum(currentStation.dungPoolVolume, 1)
                          : currentStation.dungLevel != null
                            ? fmtNum(currentStation.dungLevel, 2)
                            : "—"
                    }}
                  </b>
                  <em>
                    {{
                      currentStation.dungCurrentVolume != null ||
                      currentStation.dungPoolVolume != null
                        ? "m³"
                        : currentStation.dungLevel != null
                          ? "m"
                          : ""
                    }}
                  </em>
                  <span>
                    池容 {{ fmtNum(currentStation.dungPoolVolume, 1) }} m³ ·
                    液位 {{ fmtNum(currentStation.dungLevel, 2) }} m
                  </span>
                </button>

                <button
                  :class="{ sel: selectedFacilityId === 'outlet' }"
                  @click="selectInFarm3D('outlet')"
                >
                  <small>今日排放次数</small>
                  <b class="cy">{{
                    fmtInt(currentStation.todayDischargeCount)
                  }}</b>
                  <em>次</em>
                  <span>排口实时计量统计</span>
                </button>

                <button
                  :class="{ sel: selectedFacilityId === 'outlet' }"
                  @click="selectInFarm3D('outlet')"
                >
                  <small>今日排放总量</small>
                  <b class="teal">{{
                    fmtNum(currentStation.todayDischarge, 2)
                  }}</b>
                  <em>m³</em>
                  <span>
                    昨日 {{ fmtNum(currentStation.yesterdayDischarge, 2) }} m³
                  </span>
                </button>
              </div>
            </div>
          </section>

          <!-- 红框调整：预警明细列表，滚动显示（点击数量和列表行均打开预警明细） -->
          <section class="panel" style="flex: 1; min-height: 0">
            <div class="ph">
              <h3>预警明细列表</h3>
              <small>
                <button
                  class="more-btn"
                  title="点击查看本场完整预警明细"
                  @click="openAlertModal({ farmId: currentStation.farmId })"
                >
                  共 <b>{{ currentStation.totalAlertCount }}</b> 条 · 未处理
                  <b class="amber">{{ currentStation.unhandledAlertCount }}</b>
                  条 ›
                </button>
              </small>
            </div>
            <div class="pb">
              <div
                v-if="stationTickerAlerts.length"
                class="alert-ticker-viewport"
              >
                <div
                  class="alert-ticker-track"
                  :class="{ 'auto-scroll': stationTickerShouldScroll }"
                  :style="{ '--ticker-dur': stationTickerDuration }"
                >
                  <button
                    v-for="(al, idx) in stationTickerAlerts"
                    :key="`${al.id}-${idx}`"
                    class="station-alert-item"
                    :style="{ '--c': alertColor(al) }"
                    @click="
                      openAlertModal({
                        farmId: currentStation.farmId,
                        alert: al
                      })
                    "
                  >
                    <div class="sa-top">
                      <b :title="al.alertContent">
                        {{ alertTypeName(al.alertType) }}
                        <template v-if="al.penName">
                          · {{ al.penName }}</template
                        >
                      </b>
                      <span>{{ ALERT_STATUS_MAP[al.status] || "预警" }}</span>
                    </div>
                    <div class="sa-bot">
                      <span>
                        监测值
                        <strong>
                          {{
                            al.alertValue != null
                              ? `${fmtNum(al.alertValue, 2)}${al.unit || ""}`
                              : "—"
                          }}
                        </strong>
                        <template v-if="al.thresholdValue">
                          / 阈值 {{ al.thresholdValue }}
                        </template>
                      </span>
                      <span class="num">{{ shortDateTime(al.alertTime) }}</span>
                    </div>
                  </button>
                </div>
              </div>
              <div v-else class="empty-tip">本养殖场当前暂无预警记录</div>
            </div>
          </section>
        </aside>

        <!-- 自动巡场进度浮框 -->
        <div v-if="patrolInfo.active" class="patrol">
          <div>
            <i />自动巡场
            <b>
              {{ String((patrolInfo.index ?? 0) + 1).padStart(2, "0") }} /
              {{ String(patrolInfo.total ?? 1).padStart(2, "0") }}
            </b>
            <button @click="farmScene?.tourStep(-1)">‹</button>
            <button @click="farmScene?.tourStep(1)">›</button>
          </div>
          <h4>{{ patrolInfo.name }}</h4>
          <p>{{ patrolInfo.note }}</p>
          <div class="pt-bar">
            <u
              :style="{
                transform: `scaleX(${patrolInfo.progress ?? 0})`
              }"
            />
          </div>
        </div>

        <!-- 点击摄像头设备后弹出的实时视频画面浮窗 -->
        <div v-if="showPipWindow && selectedZoneDevice" class="pip-video-box">
          <div class="pip-h">
            <i />
            <span class="pip-title">{{ selectedZoneDevice.name }}</span>
            <div class="pip-actions">
              <template
                v-if="
                  selectedZoneDevice.streamUrl &&
                  selectedZoneDevice.streamUrlRight
                "
              >
                <button
                  :class="{ on: pipChannel === 'main' }"
                  @click="pipChannel = 'main'"
                >
                  左路
                </button>
                <button
                  :class="{ on: pipChannel === 'right' }"
                  @click="pipChannel = 'right'"
                >
                  右路
                </button>
              </template>
              <button @click="deviceModalVisible = true">放大</button>
              <button title="关闭浮窗" @click="pipHiddenManually = true">
                ×
              </button>
            </div>
          </div>
          <div class="pip-body">
            <VideoFeed
              :stream="activePipStream"
              :status="selectedZoneDevice.status"
              :label="selectedZoneDevice.name"
            />
          </div>
          <div class="pip-f">
            <span>{{ selectedZoneDevice.zoneLabel }}</span>
            <span class="num">{{ selectedZoneDevice.deviceSn }}</span>
          </div>
        </div>

        <div v-if="farmEngineState.layer === 'heat'" class="heatkey">
          <span>舍温分布</span><i /><b>18</b><b>22</b><b>25</b><b>28℃</b>
        </div>

        <!-- 底部三维分区导航与控制工具栏 -->
        <div class="toolbar panel">
          <div class="tg">
            <label>分区</label>
            <button
              :class="{ on: farmEngineState.zoneFilter === 'all' }"
              @click="farmScene?.setZoneFilter('all')"
            >
              全部分区
            </button>
            <button
              :class="{ on: farmEngineState.zoneFilter === 'barn' }"
              @click="farmScene?.setZoneFilter('barn')"
            >
              猪舍区
            </button>
            <button
              :class="{ on: farmEngineState.zoneFilter === 'gate' }"
              @click="farmScene?.setZoneFilter('gate')"
            >
              出入栏
            </button>
            <button
              :class="{ on: farmEngineState.zoneFilter === 'tank' }"
              @click="farmScene?.setZoneFilter('tank')"
            >
              集污区
            </button>
            <button
              :class="{ on: farmEngineState.zoneFilter === 'treatment' }"
              @click="farmScene?.setZoneFilter('treatment')"
            >
              化粪区
            </button>
            <button
              :class="{ on: farmEngineState.zoneFilter === 'outlet' }"
              @click="farmScene?.setZoneFilter('outlet')"
            >
              排口区
            </button>
          </div>

          <div class="tg">
            <button
              :class="{ on: farmEngineState.showDevices }"
              @click="farmScene?.toggleDevices()"
            >
              设备点位
            </button>
            <button
              :class="{ on: farmEngineState.allOpen }"
              @click="farmScene?.toggleRoofs()"
            >
              {{ farmEngineState.allOpen ? "合上屋顶" : "掀开屋顶" }}
            </button>
            <button
              :class="{ on: farmEngineState.tour }"
              @click="farmScene?.toggleTour()"
            >
              {{ farmEngineState.tour ? "停止巡场" : "自动巡场" }}
            </button>
          </div>

          <div class="tg">
            <label>时段</label>
            <button
              :class="{ on: farmEngineState.preset === 'day' }"
              @click="farmScene?.setPreset('day')"
            >
              日间
            </button>
            <button
              :class="{ on: farmEngineState.preset === 'dusk' }"
              @click="farmScene?.setPreset('dusk')"
            >
              傍晚
            </button>
            <button
              :class="{ on: farmEngineState.preset === 'night' }"
              @click="farmScene?.setPreset('night')"
            >
              夜间
            </button>
          </div>

          <div class="tg">
            <label>图层</label>
            <button
              :class="{ on: farmEngineState.layer === 'real' }"
              @click="farmScene?.setLayer('real')"
            >
              实景
            </button>
            <button
              :class="{ on: farmEngineState.layer === 'heat' }"
              @click="farmScene?.setLayer('heat')"
            >
              舍温
            </button>
            <button
              :class="{ on: farmEngineState.flowOn }"
              @click="farmScene?.setFlow(!farmEngineState.flowOn)"
            >
              流向
            </button>
          </div>
        </div>
      </section>

      <!-- ==================== 页面 3：整改闭环（#cases，对接真实工单接口） ==================== -->
      <section v-if="view === 'cases'" class="sub-page">
        <div class="page-head">
          <div class="ttl">
            <h2>问题工单整改闭环</h2>
            <span class="mu">实时对接监管工单台账，全过程留痕可查</span>
          </div>
          <div class="sum-strip">
            <div>
              <b class="amber">{{ workOrderSummary.open }}</b>
              <small>待处置</small>
            </div>
            <div>
              <b class="red">{{ workOrderSummary.overdue }}</b>
              <small>已超期</small>
            </div>
            <div>
              <b class="teal">{{ workOrderSummary.done }}</b>
              <small>已办结</small>
            </div>
          </div>
        </div>

        <aside class="col left">
          <section class="panel" style="flex: 1">
            <div class="ph">
              <h3>整改工单列表</h3>
              <small>{{ filteredWorkOrders.length }} 项</small>
            </div>
            <div class="pb">
              <div class="filters">
                <button
                  :class="{ on: orderFilter === 'all' }"
                  @click="orderFilter = 'all'"
                >
                  全部
                </button>
                <button
                  :class="{ on: orderFilter === 'open' }"
                  @click="orderFilter = 'open'"
                >
                  待处置
                </button>
                <button
                  :class="{ on: orderFilter === 'overdue' }"
                  @click="orderFilter = 'overdue'"
                >
                  超期
                </button>
                <button
                  :class="{ on: orderFilter === 'done' }"
                  @click="orderFilter = 'done'"
                >
                  已办结
                </button>
              </div>

              <div v-if="filteredWorkOrders.length" class="clist">
                <button
                  v-for="wo in filteredWorkOrders"
                  :key="wo.id"
                  class="citem"
                  :class="{ sel: activeWorkOrder?.id === wo.id }"
                  :style="{ '--c': orderColor(wo) }"
                  @click="selectedOrderId = wo.id"
                >
                  <div>
                    <span class="num">{{ wo.orderNo }}</span>
                    <em>{{ orderStatusText(wo.status) }}</em>
                  </div>
                  <h4>{{ wo.problemDesc }}</h4>
                  <p>
                    {{ farmNameById(wo.farmId) }} · 期限
                    {{ shortDateTime(wo.deadline) }}
                  </p>
                </button>
              </div>
              <div v-else class="empty-tip">当前筛选条件下暂无整改工单</div>
            </div>
          </section>
        </aside>

        <div class="cmain">
          <template v-if="activeWorkOrder">
            <section
              class="panel chead"
              :style="{ '--c': orderColor(activeWorkOrder) }"
            >
              <div>
                <span class="num mu">
                  {{ activeWorkOrder.orderNo }} ·
                  {{
                    activeWorkOrder.workType === 2
                      ? "环保违规工单"
                      : "安全隐患工单"
                  }}
                </span>
                <h2>{{ activeWorkOrder.problemDesc }}</h2>
                <p class="mu" style="font-size: 13.5px">
                  关联场站：{{ farmNameById(activeWorkOrder.farmId) }}
                  <template v-if="activeWorkOrder.penName">
                    · {{ activeWorkOrder.penName }}
                  </template>
                </p>
              </div>
              <div>
                <span
                  class="chip"
                  :style="{ '--c': orderColor(activeWorkOrder) }"
                >
                  {{ orderStatusText(activeWorkOrder.status) }}
                </span>
              </div>
              <div class="meta">
                <div>
                  <small>整改责任人</small>
                  <b>{{ activeWorkOrder.handlerName || "—" }}</b>
                </div>
                <div>
                  <small>发起时间</small>
                  <b class="num">{{
                    shortDateTime(activeWorkOrder.startTime)
                  }}</b>
                </div>
                <div>
                  <small>整改期限</small>
                  <b class="num" :class="{ red: activeWorkOrder.status === 3 }">
                    {{ shortDateTime(activeWorkOrder.deadline) }}
                  </b>
                </div>
                <div>
                  <small>办结时间</small>
                  <b class="num">{{
                    shortDateTime(activeWorkOrder.endTime)
                  }}</b>
                </div>
              </div>
            </section>

            <div class="crow">
              <section class="panel">
                <div class="ph">
                  <h3>问题详情与现场凭证</h3>
                  <small>
                    <button
                      class="more-btn"
                      @click="enterStationByFarmId(activeWorkOrder.farmId)"
                    >
                      进入关联三维场站 ›
                    </button>
                  </small>
                </div>
                <div class="pb" style="overflow-y: auto">
                  <p style="font-size: 15px; line-height: 1.7; color: #d8eefb">
                    {{ activeWorkOrder.problemDesc }}
                  </p>
                  <p
                    v-if="activeWorkOrder.remark"
                    class="mu"
                    style="font-size: 13.5px; margin-top: 8px"
                  >
                    备注要求：{{ activeWorkOrder.remark }}
                  </p>
                  <div
                    v-if="mediaLink(activeWorkOrder.imageUrl)"
                    class="order-img-box"
                  >
                    <img
                      :src="mediaLink(activeWorkOrder.imageUrl)"
                      alt="工单问题凭证"
                    />
                  </div>
                </div>
              </section>

              <section class="panel">
                <div class="ph">
                  <h3>处置反馈结果</h3>
                </div>
                <div class="pb" style="overflow-y: auto">
                  <p style="font-size: 15px; line-height: 1.7; color: #d8eefb">
                    {{
                      activeWorkOrder.handleResult ||
                      "当前工单尚在办理中，暂未提交处置反馈说明。"
                    }}
                  </p>
                  <div
                    v-if="mediaLink(activeWorkOrder.handleImage)"
                    class="order-img-box"
                  >
                    <img
                      :src="mediaLink(activeWorkOrder.handleImage)"
                      alt="整改完成凭证"
                    />
                  </div>
                </div>
              </section>
            </div>
          </template>
          <section v-else class="panel" style="flex: 1">
            <div class="empty-tip">暂无整改工单记录</div>
          </section>
        </div>
      </section>

      <!-- 自动巡览字幕 -->
      <div v-if="demoCaption" class="caption">
        <i /><span>{{ demoCaption }}</span>
      </div>

      <!-- 预警明细全局弹窗（点击任意预警数量或列表项均可唤起） -->
      <AlertDetailModal
        v-model:visible="alertModal.visible"
        :initial-category="alertModal.category"
        :initial-farm-id="alertModal.farmId"
        :initial-status="alertModal.status"
        :initial-alert="alertModal.alert"
        :stations="overview.stations"
        :farm-name-map="overview.farmNameMap"
        @enter-farm="handleAlertModalEnterFarm"
      />

      <!-- 设备视频画面放大 / 传感器全因子详情弹窗 -->
      <DeviceInspectModal
        v-model:visible="deviceModalVisible"
        :device="selectedZoneDevice"
        :telemetry="deviceTelemetry"
        :station-name="currentStation?.name || ''"
      />
    </div>

    <div class="fade-mask" :class="{ on: fading }" />
  </div>
</template>

<style lang="scss">
@use "./v10Styles.scss";
</style>
