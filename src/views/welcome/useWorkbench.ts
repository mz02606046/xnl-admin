import { computed, onMounted, onUnmounted, shallowRef, watch } from "vue";
import {
  type BizAlert,
  type BizEnvData,
  type BizFarm,
  type BizSewageData,
  type DashboardOverview,
  getAirDataPage,
  getAlerts,
  getDashboardOverview,
  getEntryExitRecords,
  getFarmOptions,
  getSewageDataPage,
  getSewageSummary
} from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";

const chinaTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export const environmentMetrics = [
  { key: "temperature", label: "温度", unit: "℃" },
  { key: "humidity", label: "湿度", unit: "%" },
  { key: "ammonia", label: "氨气浓度", unit: "ppm" },
  { key: "hydrogenSulfide", label: "硫化氢浓度", unit: "ppm" }
] as const;

type Metric = (typeof environmentMetrics)[number]["key"];

type PenReading = {
  key: string;
  farmId: number;
  label: string;
  collectedAt: string;
  values: Partial<Record<Metric, { value: number; time: string }>>;
};

function latestPenReadings(records: BizEnvData[]) {
  const pens = new Map<string, PenReading>();
  for (const row of records) {
    const key = `${row.farmId}/${row.penId ?? row.penName ?? row.pointId ?? "farm"}`;
    const reading = pens.get(key) ?? {
      key,
      farmId: row.farmId,
      label:
        row.penName ||
        (row.penId ? `栏舍 #${row.penId}` : row.pointName || "场区监测点"),
      collectedAt: row.collectTime,
      values: {}
    };
    for (const { key: metric } of environmentMetrics) {
      const value = row[metric];
      const previous = reading.values[metric];
      if (value != null && (!previous || previous.time < row.collectTime)) {
        reading.values[metric] = { value, time: row.collectTime };
      }
    }
    if (reading.collectedAt < row.collectTime)
      reading.collectedAt = row.collectTime;
    if (Object.keys(reading.values).length) pens.set(key, reading);
  }
  return [...pens.values()].sort((a, b) =>
    b.collectedAt.localeCompare(a.collectedAt)
  );
}

function useReading<T>() {
  return shallowRef<{ data?: T; error?: string }>({});
}

async function getExitQuantity(
  params: { farmId?: number; startTime: string; endTime: string },
  isCurrent: () => boolean
) {
  const pageSize = 200;
  const query = { ...params, type: 2, pageSize };
  const first = await getEntryExitRecords({ ...query, pageNum: 1 });
  const sum = (records: typeof first.records) =>
    records.reduce(
      (total, row) => total + (row.finalCount ?? row.aiCount ?? 0),
      0
    );
  let quantity = sum(first.records);
  for (
    let pageNum = 2;
    isCurrent() && pageNum <= Math.ceil(first.total / pageSize);
    pageNum++
  ) {
    const page = await getEntryExitRecords({ ...query, pageNum });
    quantity += sum(page.records);
  }
  return quantity;
}

export function useWorkbench() {
  const farmId = shallowRef<number>();
  const farms = shallowRef<BizFarm[]>([]);
  const farmsError = shallowRef("");
  const overview = useReading<DashboardOverview>();
  const exitQuantity = useReading<number>();
  const environment = useReading<PenReading[]>();
  const alerts = useReading<BizAlert[]>();
  const sewage = useReading<Record<string, number>>();
  const dungPool = useReading<BizSewageData | null>();
  const wastewaterPool = useReading<BizSewageData | null>();
  const readingGroups = [
    overview,
    exitQuantity,
    environment,
    alerts,
    sewage,
    dungPool,
    wastewaterPool
  ];
  const loading = shallowRef(false);
  const updatedAt = shallowRef("");
  let requestId = 0;
  let mounted = false;
  let timer: number | undefined;

  const access = computed(() => ({
    overview: hasPerms("dashboard:view"),
    entries: hasPerms("monitor:entryExit:query"),
    environment: hasPerms("monitor:air:query"),
    sewage: hasPerms("monitor:sewage:query"),
    alerts: hasPerms("monitor:alert:query"),
    farms: ["farm:farm:query", "monitor:stock:query", "dashboard:view"].some(
      hasPerms
    )
  }));

  const farmNames = computed(
    () =>
      new Map([
        ...(overview.value.data?.stockRank ?? []).map(
          farm => [farm.farmId, farm.farmName] as const
        ),
        ...farms.value.map(farm => [farm.id, farm.farmName] as const)
      ])
  );

  async function loadFarms() {
    if (!access.value.farms) return;
    try {
      const result = await getFarmOptions();
      if (!mounted) return;
      farms.value = result;
      farmsError.value = "";
    } catch (error) {
      if (mounted)
        farmsError.value = getApiErrorMessage(error, "养殖场列表加载失败");
    }
  }

  async function refresh() {
    const current = ++requestId;
    const active = () => current === requestId;
    const now = new Date();
    const endTime = chinaTime.format(now);
    const startOfDay = `${endTime.slice(0, 10)} 00:00:00`;
    const lastDay = chinaTime.format(
      new Date(now.getTime() - 24 * 60 * 60 * 1000)
    );
    const scope = { farmId: farmId.value };
    const jobs: Promise<void>[] = [];
    let received = false;
    loading.value = true;

    function load<T>(
      reading: ReturnType<typeof useReading<T>>,
      request: Promise<T>
    ) {
      jobs.push(
        request
          .then(data => {
            if (!active()) return;
            reading.value = { data };
            received = true;
          })
          .catch(error => {
            if (!active()) return;
            reading.value = {
              ...reading.value,
              error: getApiErrorMessage(error, "数据加载失败")
            };
          })
      );
    }

    if (access.value.overview)
      load(overview, getDashboardOverview(scope.farmId));
    if (access.value.entries) {
      load(
        exitQuantity,
        getExitQuantity({ ...scope, startTime: startOfDay, endTime }, active)
      );
    }
    if (access.value.environment) {
      load(
        environment,
        getAirDataPage({
          ...scope,
          startTime: lastDay,
          endTime,
          pageSize: 200
        }).then(result => latestPenReadings(result.records))
      );
    }
    if (access.value.alerts) {
      load(
        alerts,
        getAlerts({ ...scope, pageSize: 5 }).then(result => result.records)
      );
    }
    if (access.value.sewage) {
      load(
        sewage,
        getSewageSummary({ ...scope, start: startOfDay, end: endTime })
      );
      const recentRows = {
        ...scope,
        startTime: lastDay,
        endTime,
        pageSize: 200
      };
      load(
        dungPool,
        getSewageDataPage({ ...recentRows, poolType: 1 }).then(
          result => result.records.find(row => row.liquidLevel != null) ?? null
        )
      );
      load(
        wastewaterPool,
        getSewageDataPage({ ...recentRows, poolType: 2 }).then(
          result => result.records.find(row => row.liquidLevel != null) ?? null
        )
      );
    }

    await Promise.all(jobs);
    if (!active()) return;
    if (received) updatedAt.value = chinaTime.format(new Date()).slice(5, 16);
    loading.value = false;
  }

  watch(farmId, () => {
    readingGroups.forEach(group => (group.value = {}));
    updatedAt.value = "";
    void refresh();
  });

  onMounted(() => {
    mounted = true;
    void loadFarms();
    void refresh();
    timer = window.setInterval(() => {
      if (!document.hidden && !loading.value) void refresh();
    }, 60000);
  });

  onUnmounted(() => {
    mounted = false;
    requestId++;
    window.clearInterval(timer);
  });

  return {
    access,
    farmId,
    farms,
    farmsError,
    farmNames,
    loadFarms,
    overview,
    exitQuantity,
    environment,
    alerts,
    sewage,
    dungPool,
    wastewaterPool,
    loading,
    updatedAt,
    refresh
  };
}
