import { http } from "@/utils/http";
import { type ApiResult, readResult } from "./result";

export type PageResult<T> = {
  total: number;
  pageNum: number;
  pageSize: number;
  records: T[];
};

export type StockRankItem = {
  farmId: number;
  farmName: string;
  stock: number;
};

export type EntryExitTrendItem = {
  date: string;
  entry: number;
  exit: number;
};

export type EnvAverage = {
  temperature: number;
  humidity: number;
  ammonia: number;
  hydrogenSulfide: number;
};

export type DashboardOverview = {
  farmCount: number;
  totalStock: number;
  stockRank: StockRankItem[];
  todayEntry: number;
  todayExit: number;
  alertHigh: number;
  alertMid: number;
  alertLow: number;
  alertTotal: number;
  workOrderProcessing: number;
  workOrderDone: number;
  workOrderOverdue: number;
  workOrderOverdueDone: number;
  env: EnvAverage;
  todayDischarge: number;
  entryExitTrend: EntryExitTrendItem[];
};

export type BizMonitorPoint = {
  id: number;
  deviceId: number;
  pointName: string;
  pointType: number; // 1温湿度 2氨气 3硫化氢 4液位 5流量
  nodeId: number;
  metric?: string;
  unit?: string;
};

export type BizDevice = {
  id: number;
  deviceSn: string;
  deviceName: string;
  productId?: number;
  productType?: number; // 1鱼眼摄像头 2枪机摄像头 3环境监测器 4液位计 5其他 6流量计
  cameraType?: number; // 1正常计数 2出入栏
  farmId?: number;
  penId?: number;
  installLocation?: string;
  longitude?: number;
  latitude?: number;
  installDate?: string;
  status: number; // 1在线 0离线 2故障
  onlineTime?: string;
  lastHeartbeat?: string;
  model?: string;
  monitorEnabled?: number;
  protocol?: number;
  deviceAddr?: number;
  deviceType?: number; // 1流量计 2液位计 3温湿度 4室内气体 5数采仪
  poolType?: number; // 1化粪池 2集污池/污水池
  points?: BizMonitorPoint[];
};

export type BizFarm = {
  id: number;
  farmName: string;
  farmCode: string;
  orgId?: number;
  scaleType?: number;
  address?: string;
  buildDate?: string;
  leader?: string;
  leaderPhone?: string;
  breedVariety?: string;
  remark?: string;
  deviceRequireNum?: number;
  dungPoolArea?: number;
  sewagePoolArea?: number;
  dungPoolVolume?: number;
  sewagePoolVolume?: number;
  longitude?: number;
  latitude?: number;
  status: number;
  devices?: BizDevice[];
};

export type BizStockRecord = {
  id: number;
  recordNo: string;
  farmId: number;
  scopeType: number;
  scopeDesc?: string;
  totalAiCount: number;
  totalFinalCount?: number;
  lastCount?: number;
  ratio?: number;
  recordTime: string;
  checkStatus: number;
  checkUserName?: string;
  checkTime?: string;
  checkRemark?: string;
};

export type BizEntryExitRecord = {
  id: number;
  recordNo: string;
  farmId: number;
  penId?: number;
  penName?: string;
  recordType: number; // 1进栏 2出栏
  aiCount?: number;
  finalCount?: number;
  manualReview?: number;
  checkStatus: number;
  recordTime: string;
  imageUrl?: string;
  checkUserName?: string;
  checkTime?: string;
  checkRemark?: string;
};

export type BizWorkRecord = {
  id: number;
  farmId: number;
  penId?: number;
  penName?: string;
  workType: number; // 1防疫 2污粪池 3干湿分离
  auditType?: number;
  imageUrl?: string;
  recordTime: string;
  auditStatus: number; // 0未审核 1已审核
  auditUserName?: string;
  auditTime?: string;
  auditRemark?: string;
};

export type BizWorkOrder = {
  id: number;
  orderNo: string;
  workType: number; // 1安全隐患 2环保违规
  sourceType?: number; // 1预警 2作业识别 3人工创建
  sourceId?: number;
  farmId: number;
  penId?: number;
  penName?: string;
  problemDesc: string;
  imageUrl?: string;
  handlerId?: number;
  handlerName?: string;
  handleLimit?: number;
  startTime: string;
  deadline?: string;
  endTime?: string;
  status: number; // 1处置中 2已完成 3已超期 4超期完成
  handleResult?: string;
  handleImage?: string;
  remark?: string;
};

export type BizAlert = {
  id: number;
  alertNo: string;
  alertType: number;
  alertLevel: number; // 1高 2中 3低
  farmId: number;
  farmName?: string;
  penId?: number;
  penName?: string;
  alertContent: string;
  alertValue?: number;
  thresholdValue?: string;
  unit?: string;
  alertTime: string;
  status: number; // 0未处理 1已处理 2已确认
  responsibleName?: string;
  handleTime?: string;
  handleResult?: string;
  handleReply?: string;
  verifyStatus?: number; // 0待核实 1有效 2误报
  verifyUserName?: string;
  verifyTime?: string;
  verifyRemark?: string;
};

export type BizSewageData = {
  id: number;
  farmId: number;
  poolType?: number; // 1化粪池 2集污池/污水池
  flowDirection?: number; // 1进 2出 0池内液位
  collectTime: string;
  liquidLevel?: number;
  flowRate?: number;
  dischargeVolume?: number;
  dungIncrease?: number;
  dungDecrease?: number;
};

export type BizEnvData = {
  id: number;
  farmId: number;
  penId?: number;
  penName?: string;
  pointId?: number;
  pointName?: string;
  pointType?: number;
  nodeId?: number;
  collectTime: string;
  temperature?: number;
  humidity?: number;
  ammonia?: number;
  hydrogenSulfide?: number;
};

async function get<T>(url: string, params?: object): Promise<T> {
  const result = await http.request<ApiResult<T>>("get", url, { params });
  return readResult(result);
}

export const getDashboardOverview = (farmId?: number) =>
  get<DashboardOverview>("/api/dashboard", farmId ? { farmId } : undefined);

export const getFarmsPage = (params?: {
  pageNum?: number;
  pageSize?: number;
  status?: number;
}) =>
  get<PageResult<BizFarm>>("/api/farm/farms", {
    pageNum: 1,
    pageSize: 200,
    ...params
  });

export const getFarmOptions = () => get<BizFarm[]>("/api/farm/farms/options");

export const getStockRecords = (params?: {
  farmId?: number;
  type?: number;
  status?: number;
  keyword?: string;
  startTime?: string;
  endTime?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizStockRecord>>("/api/monitor/stock-records", {
    pageNum: 1,
    pageSize: 10,
    ...params
  });

export const getEntryExitRecords = (params?: {
  farmId?: number;
  keyword?: string;
  penId?: number;
  type?: number;
  status?: number;
  startTime?: string;
  endTime?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizEntryExitRecord>>("/api/monitor/entry-exits", {
    pageNum: 1,
    pageSize: 200,
    ...params
  });

export const getWorkRecords = (params?: {
  farmId?: number;
  type?: number;
  status?: number;
  startTime?: string;
  endTime?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizWorkRecord>>("/api/monitor/work-records", {
    pageNum: 1,
    pageSize: 200,
    ...params
  });

export const getWorkOrders = (params?: {
  farmId?: number;
  startTime?: string;
  endTime?: string;
  type?: number;
  status?: number;
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizWorkOrder>>("/api/monitor/work-orders", {
    pageNum: 1,
    pageSize: 200,
    ...params
  });

export const getAlerts = (params?: {
  farmId?: number;
  startTime?: string;
  endTime?: string;
  type?: number;
  level?: number;
  status?: number;
  verifyStatus?: number;
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizAlert>>("/api/monitor/alerts", {
    pageNum: 1,
    pageSize: 200,
    ...params
  });

export const getDevicesPage = (params?: {
  farmId?: number;
  status?: number;
  productType?: number;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizDevice>>("/api/device/devices", {
    pageNum: 1,
    pageSize: 2000,
    ...params
  });

export const getSewageDataPage = (params?: {
  farmId?: number;
  poolType?: number;
  startTime?: string;
  endTime?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizSewageData>>("/api/monitor/sewage-data", {
    pageNum: 1,
    pageSize: 50,
    ...params
  });

export const getSewageDischargePage = (params?: {
  farmId?: number;
  startTime?: string;
  endTime?: string;
  pageNum?: number;
  pageSize?: number;
}) =>
  get<PageResult<BizSewageData>>("/api/monitor/sewage-discharge", {
    pageNum: 1,
    pageSize: 50,
    ...params
  });

export const getSewageSummary = (params?: {
  farmId?: number;
  start?: string;
  end?: string;
}) => get<Record<string, number>>("/api/monitor/sewage-data/summary", params);

export const getSewageLatest = (farmId: number) =>
  get<BizSewageData[]>("/api/monitor/sewage-data/latest", { farmId });

export const getAirDataTrend = (params: {
  farmId: number;
  penId?: number;
  pointId?: number;
  hours?: number;
}) => get<BizEnvData[]>("/api/monitor/air-data/trend", params);

export const getAirDataPage = (params: {
  farmId?: number;
  keyword?: string;
  pageNum?: number;
  startTime: string;
  endTime: string;
  pageSize: number;
}) =>
  get<PageResult<BizEnvData>>("/api/monitor/air-data", {
    pageNum: 1,
    ...params
  });

export type BizPen = {
  id: number;
  farmId: number;
  penName: string;
  penCode?: string;
  penType?: number; // 1猪舍 2保育区 3赶猪台 4集污池 5化粪池 6其他
  capacity?: number;
  sort?: number;
  status?: number;
};

export type VideoPointVo = {
  farmId: number;
  farmName?: string;
  penId?: number;
  penName?: string;
  deviceId: number;
  deviceSn: string;
  deviceName?: string;
  status?: number; // 1在线 0离线 2故障
  cameraType?: number; // 1正常计数 2出入栏
  streamUrl?: string;
  streamUrlRight?: string;
  installLocation?: string;
  longitude?: number;
  latitude?: number;
};

export type MonitorFactorItem = {
  nodeId?: number;
  metric: string;
  metricName?: string;
  valueField?: string;
  dataType?: string;
  value?: number;
  rawValue?: string;
  unit?: string;
};

export type MonitorFactorVo = {
  deviceId: number;
  deviceName?: string;
  protocol?: number;
  deviceAddr?: number;
  farmId?: number;
  penId?: number;
  collectTime?: string;
  factors?: MonitorFactorItem[];
};

export type MonitorFactorTrendSeries = {
  metric: string;
  metricName?: string;
  unit?: string;
  points?: { collectTime: string; value?: number }[];
};

export type MonitorFactorTrendVo = {
  deviceId: number;
  deviceName?: string;
  startTime?: string;
  endTime?: string;
  series?: MonitorFactorTrendSeries[];
};

export const getFarmPens = (
  farmId: number,
  params?: { penType?: number; status?: number }
) => get<BizPen[]>("/api/farm/pens", { farmId, ...params });

export const getVideoPointsByFarm = (farmId?: number) =>
  get<VideoPointVo[]>(
    "/api/monitor/video-points",
    farmId ? { farmId } : undefined
  );

export const getAirDataLatest = (params: {
  farmId: number;
  penId?: number;
  pointId?: number;
}) => get<BizEnvData | null>("/api/monitor/air-data/latest", params);

export const getDeviceLatestFactors = (
  deviceId: number,
  collectTime?: string
) =>
  get<MonitorFactorVo | null>(
    `/api/monitor/monitor-devices/${deviceId}/factors/latest`,
    collectTime ? { collectTime } : undefined
  );

export const getDeviceFactorTrend = (
  deviceId: number,
  params?: {
    metrics?: string;
    startTime?: string;
    endTime?: string;
    limit?: number;
  }
) =>
  get<MonitorFactorTrendVo>(
    `/api/monitor/monitor-devices/${deviceId}/factors/trend`,
    params
  );

export const getAlertDetail = (id: number) =>
  get<BizAlert>(`/api/monitor/alerts/${id}`);

export const getWorkOrderDetailById = (id: number) =>
  get<BizWorkOrder>(`/api/monitor/work-orders/${id}`);
