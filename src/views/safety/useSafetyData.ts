import { computed, onMounted, ref, shallowRef } from "vue";
import { type BizFarm, type PageResult, getFarmOptions } from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";

export const workTypes = [
  { label: "防疫作业", value: 1 },
  { label: "粪污池作业", value: 2 },
  { label: "干湿分离作业", value: 3 }
];

export const orderStatuses = [
  { label: "处置中", value: 1, tag: "primary" },
  { label: "已超期", value: 3, tag: "warning" },
  { label: "已完成", value: 2, tag: "success" },
  { label: "超期完成", value: 4, tag: "info" }
] as const;

export type SafetyFilters = {
  type?: number;
  status?: number;
  level?: number;
  verifyStatus?: number;
  farmId?: number;
  keyword?: string;
  dates?: [string, string] | null;
};

export function useSafetyFarms() {
  const farms = shallowRef<BizFarm[]>([]);
  const farmError = ref("");
  const canList = [
    "farm:farm:query",
    "monitor:stock:query",
    "dashboard:view"
  ].some(hasPerms);
  const farmMap = computed(
    () => new Map(farms.value.map(item => [item.id, item.farmName]))
  );
  const farmName = (id: number) =>
    farmMap.value.get(id) ?? (id ? `养殖场 #${id}` : "—");

  async function loadFarms() {
    if (!canList) return;
    farmError.value = "";
    try {
      farms.value = await getFarmOptions();
    } catch (error) {
      farmError.value = getApiErrorMessage(error, "养殖场列表加载失败");
    }
  }

  onMounted(loadFarms);
  return { farms, farmError, farmName, loadFarms };
}

type PageParams = Omit<SafetyFilters, "dates"> & {
  startTime?: string;
  endTime?: string;
  pageNum: number;
  pageSize: number;
};

export function useSafetyPage<T>(
  fetch: (params: PageParams) => Promise<PageResult<T>>,
  initial: SafetyFilters = {}
) {
  const draft = ref<SafetyFilters>({ ...initial });
  const filters = shallowRef<SafetyFilters>({ ...initial });
  const page = ref(1);
  const size = ref(20);
  const data = shallowRef<PageResult<T>>();
  const loading = ref(false);
  const error = ref("");
  let requestId = 0;

  async function load() {
    const current = ++requestId;
    const { dates, keyword, ...scope } = filters.value;
    loading.value = true;
    error.value = "";
    try {
      const result = await fetch({
        ...scope,
        keyword: keyword?.trim() || undefined,
        startTime: dates?.[0] ? `${dates[0]} 00:00:00` : undefined,
        endTime: dates?.[1] ? `${dates[1]} 23:59:59` : undefined,
        pageNum: page.value,
        pageSize: size.value
      });
      if (current === requestId) data.value = result;
    } catch (cause) {
      if (current !== requestId) return;
      data.value = undefined;
      error.value = getApiErrorMessage(cause, "列表加载失败");
    } finally {
      if (current === requestId) loading.value = false;
    }
  }

  function search() {
    filters.value = { ...draft.value };
    page.value = 1;
    return load();
  }

  function reset() {
    draft.value = {};
    return search();
  }

  onMounted(load);
  return {
    draft,
    filters,
    page,
    size,
    data,
    loading,
    error,
    load,
    search,
    reset
  };
}

export function useSafetyDetail<T>(fetch: (id: number) => Promise<T>) {
  const open = ref(false);
  const id = ref<number>();
  const record = shallowRef<T>();
  const loading = ref(false);
  const error = ref("");
  let requestId = 0;

  async function view(value: number) {
    const current = ++requestId;
    id.value = value;
    record.value = undefined;
    error.value = "";
    open.value = true;
    loading.value = true;
    try {
      const result = await fetch(value);
      if (current === requestId) record.value = result;
    } catch (cause) {
      if (current === requestId)
        error.value = getApiErrorMessage(cause, "详情加载失败");
    } finally {
      if (current === requestId) loading.value = false;
    }
  }

  return { open, id, record, loading, error, view };
}
