<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onMounted,
  ref,
  shallowRef
} from "vue";
import {
  type BizEnvData,
  getAirDataPage,
  getAirDataTrend
} from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import { countText, dateTime, scaleText } from "@/views/quantity/format";
import { useSafetyFarms } from "@/views/safety/useSafetyData";
import { chinaDateTime } from "./monitoring";

defineOptions({ name: "AirMonitoring" });

const AirTrend = defineAsyncComponent(() => import("./AirTrend.vue"));
const metrics = [
  { key: "temperature", label: "温度", unit: "℃" },
  { key: "humidity", label: "湿度", unit: "%" },
  { key: "ammonia", label: "氨气", unit: "ppm" },
  { key: "hydrogenSulfide", label: "硫化氢", unit: "ppm" }
] as const;
type MetricKey = (typeof metrics)[number]["key"];
type SummaryRow = {
  source: BizEnvData;
  values: Partial<Record<MetricKey, number>>;
};

const { farms, farmError, farmName, loadFarms } = useSafetyFarms();
const farmMap = computed(
  () => new Map(farms.value.map(farm => [farm.id, farm]))
);
const farmId = ref<number>();
const keyword = ref("");
const page = ref(1);
const pageSize = 15;
const sample = shallowRef<BizEnvData[]>([]);
const sampleTotal = ref(0);
const loading = ref(false);
const error = ref("");
const drawer = ref(false);
const selected = shallowRef<BizEnvData>();
const selectedFarm = computed(() =>
  selected.value ? farmMap.value.get(selected.value.farmId) : undefined
);
const trendRows = shallowRef<BizEnvData[]>([]);
const trendLoading = ref(false);
const trendError = ref("");
const detailPage = ref(1);
const metric = ref<MetricKey>("temperature");
let requestId = 0;
let detailRequest = 0;

function pointKey(row: BizEnvData) {
  const point =
    row.penId != null
      ? `pen:${row.penId}`
      : row.pointId != null
        ? `point:${row.pointId}`
        : row.penName || row.pointName || "farm";
  return `${row.farmId}/${point}`;
}
const pointName = (row: BizEnvData) =>
  row.penName || row.pointName || "场区监测点";

const summaries = computed(() => {
  const groups = new Map<string, SummaryRow>();
  for (const row of sample.value) {
    const key = pointKey(row);
    const summary = groups.get(key) ?? { source: row, values: {} };
    for (const item of metrics) {
      if (summary.values[item.key] == null && row[item.key] != null)
        summary.values[item.key] = row[item.key];
    }
    if (Object.keys(summary.values).length) groups.set(key, summary);
  }
  return [...groups.values()];
});
const stats = computed(() =>
  metrics.map(item => {
    const values = sample.value
      .map(row => row[item.key])
      .filter((value): value is number => value != null);
    return {
      ...item,
      average: values.length
        ? values.reduce((total, value) => total + value, 0) / values.length
        : undefined,
      max: values.length ? Math.max(...values) : undefined,
      min: values.length ? Math.min(...values) : undefined
    };
  })
);
const currentMetric = computed(
  () => metrics.find(item => item.key === metric.value)!
);
const trend = computed(() =>
  trendRows.value
    .filter(row => row[metric.value] != null)
    .map(row => ({
      time: dateTime(row.collectTime),
      value: row[metric.value]!
    }))
);
const detailRows = computed(() =>
  [...trendRows.value]
    .reverse()
    .slice((detailPage.value - 1) * 10, detailPage.value * 10)
);

async function load() {
  const current = ++requestId;
  const now = new Date();
  loading.value = true;
  error.value = "";
  page.value = 1;
  try {
    const result = await getAirDataPage({
      farmId: farmId.value,
      keyword: keyword.value.trim() || undefined,
      startTime: chinaDateTime(new Date(now.getTime() - 12 * 3600000)),
      endTime: chinaDateTime(now),
      pageSize: 2000
    });
    if (current !== requestId) return;
    sample.value = result.records;
    sampleTotal.value = result.total;
  } catch (cause) {
    if (current !== requestId) return;
    sample.value = [];
    sampleTotal.value = 0;
    error.value = getApiErrorMessage(cause, "空气监测数据加载失败");
  } finally {
    if (current === requestId) loading.value = false;
  }
}

function reset() {
  farmId.value = undefined;
  keyword.value = "";
  return load();
}

async function view(row: BizEnvData) {
  const current = ++detailRequest;
  selected.value = row;
  metric.value =
    metrics.find(
      item =>
        summaries.value.find(
          summary => pointKey(summary.source) === pointKey(row)
        )?.values[item.key] != null
    )?.key ?? "temperature";
  drawer.value = true;
  detailPage.value = 1;
  trendError.value = "";
  trendRows.value = [];
  trendLoading.value = true;
  try {
    const result = await getAirDataTrend({
      farmId: row.farmId,
      penId: row.penId ?? undefined,
      pointId: row.penId != null ? undefined : (row.pointId ?? undefined),
      hours: 24
    });
    if (current !== detailRequest) return;
    trendRows.value = result.filter(item => pointKey(item) === pointKey(row));
  } catch (cause) {
    if (current === detailRequest)
      trendError.value = getApiErrorMessage(cause, "环境趋势加载失败");
  } finally {
    if (current === detailRequest) trendLoading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <main class="grid min-w-0 gap-4 p-4 md:p-6">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xl font-semibold">空气污染监测</h1>
      <span class="text-xs text-[var(--el-text-color-secondary)]"
        >最近 12 小时{{
          sampleTotal > sample.length ? ` · 最新 ${sample.length} 条采样` : ""
        }}</span
      >
    </div>
    <section
      v-loading="loading"
      aria-label="环境指标统计"
      class="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <article
        v-for="item in stats"
        :key="item.key"
        class="rounded-lg border border-[var(--el-border-color-lighter)] bg-[var(--el-bg-color-overlay)] p-4"
      >
        <h2 class="text-sm text-[var(--el-text-color-secondary)]">
          平均{{ item.label }}
        </h2>
        <p class="my-1 flex items-baseline gap-1">
          <strong class="text-2xl font-semibold">{{
            countText(item.average)
          }}</strong
          ><span v-if="item.average != null" class="text-xs">{{
            item.unit
          }}</span>
        </p>
        <p class="text-xs text-[var(--el-text-color-secondary)]">
          最高 {{ countText(item.max) }} · 最低 {{ countText(item.min) }}
        </p>
      </article>
    </section>
    <el-card shadow="never">
      <template #header
        ><h2 class="text-base font-semibold">栏舍与点位监测</h2></template
      >
      <el-form inline @submit.prevent="load">
        <el-form-item v-if="farms.length" label="养殖场">
          <el-select
            v-model="farmId"
            filterable
            clearable
            placeholder="按养殖场名称或负责人查找"
            class="w-56!"
          >
            <el-option
              v-for="farm in farms"
              :key="farm.id"
              :value="farm.id"
              :label="[farm.farmName, farm.leader].filter(Boolean).join(' · ')"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="栏舍"
          ><el-input v-model="keyword" clearable placeholder="输入栏舍名称"
        /></el-form-item>
        <el-form-item
          ><el-button native-type="submit" type="primary">查询</el-button
          ><el-button @click="reset">重置</el-button></el-form-item
        >
      </el-form>
      <el-alert
        v-if="farmError"
        :title="farmError"
        type="warning"
        :closable="false"
        class="mb-3"
        ><el-button link type="primary" @click="loadFarms"
          >重新加载养殖场</el-button
        ></el-alert
      >
      <el-alert
        v-if="error"
        :title="error"
        type="error"
        :closable="false"
        class="mb-3"
        ><el-button link type="primary" @click="load">重试</el-button></el-alert
      >
      <el-table
        v-loading="loading"
        :data="summaries.slice((page - 1) * pageSize, page * pageSize)"
        :row-key="row => pointKey(row.source)"
        empty-text="最近 12 小时暂无监测数据"
      >
        <el-table-column label="养殖场" min-width="130"
          ><template #default="{ row }">{{
            farmName(row.source.farmId)
          }}</template></el-table-column
        >
        <el-table-column
          label="养殖场地址"
          min-width="150"
          show-overflow-tooltip
          ><template #default="{ row }">{{
            farmMap.get(row.source.farmId)?.address || "—"
          }}</template></el-table-column
        >
        <el-table-column label="规模" min-width="100"
          ><template #default="{ row }">{{
            scaleText(farmMap.get(row.source.farmId)?.scaleType)
          }}</template></el-table-column
        >
        <el-table-column label="栏舍 / 点位" min-width="130"
          ><template #default="{ row }">{{
            pointName(row.source)
          }}</template></el-table-column
        >
        <el-table-column
          v-for="item in metrics"
          :key="item.key"
          :label="`${item.label}（${item.unit}）`"
          min-width="112"
          align="right"
        >
          <template #default="{ row }">{{
            countText(row.values[item.key])
          }}</template>
        </el-table-column>
        <el-table-column label="最新采集时间" min-width="165"
          ><template #default="{ row }">{{
            dateTime(row.source.collectTime)
          }}</template></el-table-column
        >
        <el-table-column label="操作" width="70" fixed="right"
          ><template #default="{ row }"
            ><el-button link type="primary" @click="view(row.source)"
              >查看</el-button
            ></template
          ></el-table-column
        >
      </el-table>
      <el-pagination
        v-if="summaries.length"
        v-model:current-page="page"
        :page-size="pageSize"
        :total="summaries.length"
        layout="total, prev, pager, next"
        class="mt-4 overflow-x-auto"
      />
    </el-card>

    <el-drawer
      v-model="drawer"
      :title="
        selected
          ? `${farmName(selected.farmId)} · ${pointName(selected)}`
          : '环境详情'
      "
      size="min(820px, 100vw)"
      append-to-body
      destroy-on-close
    >
      <div v-loading="trendLoading" class="min-h-24">
        <el-alert
          v-if="trendError"
          :title="trendError"
          type="error"
          :closable="false"
          ><el-button link type="primary" @click="view(selected)"
            >重试</el-button
          ></el-alert
        >
        <el-descriptions
          v-if="selectedFarm"
          title="养殖场信息"
          border
          :column="2"
          class="mb-4"
        >
          <el-descriptions-item label="编号">{{
            selectedFarm.farmCode || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="规模">{{
            scaleText(selectedFarm.scaleType)
          }}</el-descriptions-item>
          <el-descriptions-item label="负责人">{{
            selectedFarm.leader || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="联系方式">{{
            selectedFarm.leaderPhone || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="地址" :span="2">{{
            selectedFarm.address || "—"
          }}</el-descriptions-item>
        </el-descriptions>
        <h2 class="mb-3 text-base font-semibold">近 24 小时环境变化</h2>
        <el-radio-group v-model="metric" aria-label="监测指标" class="mb-3">
          <el-radio-button
            v-for="item in metrics"
            :key="item.key"
            :value="item.key"
            >{{ item.label }}</el-radio-button
          >
        </el-radio-group>
        <AirTrend
          v-if="trend.length"
          :points="trend"
          :label="currentMetric.label"
          :unit="currentMetric.unit"
        />
        <p
          v-else-if="!trendLoading && !trendError"
          class="py-5 text-sm text-[var(--el-text-color-secondary)]"
        >
          该指标暂无采样
        </p>
        <el-table :data="detailRows" row-key="id" empty-text="暂无采样记录">
          <el-table-column label="采集时间" min-width="164"
            ><template #default="{ row }">{{
              dateTime(row.collectTime)
            }}</template></el-table-column
          >
          <el-table-column
            v-for="item in metrics"
            :key="item.key"
            :label="`${item.label}（${item.unit}）`"
            min-width="110"
            align="right"
          >
            <template #default="{ row }">{{
              countText(row[item.key])
            }}</template>
          </el-table-column>
        </el-table>
        <el-pagination
          v-if="trendRows.length"
          v-model:current-page="detailPage"
          :page-size="10"
          :total="trendRows.length"
          layout="total, prev, pager, next"
          class="mt-4 overflow-x-auto"
        />
      </div>
    </el-drawer>
  </main>
</template>
