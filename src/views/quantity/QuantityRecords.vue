<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import {
  type BizFarm,
  type BizEntryExitRecord,
  type BizStockRecord,
  type PageResult,
  getDashboardOverview,
  getEntryExitRecords,
  getFarmOptions,
  getStockRecords
} from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";
import { countText, dateWindow, ratioText, scaleText } from "./format";
import QuantityTable from "./QuantityTable.vue";
import QuantityDetail from "./QuantityDetail.vue";

const props = defineProps<{ kind: "entry" | "stock" }>();
const title = computed(() =>
  props.kind === "entry" ? "进出栏监管" : "存栏监管"
);
const farms = shallowRef<BizFarm[]>([]);
const farmsError = ref("");
const farmMap = computed(
  () => new Map(farms.value.map(farm => [farm.id, farm]))
);
const emptyFilters = () => ({
  farmId: undefined as number | undefined,
  keyword: "",
  type: undefined as number | undefined,
  status: undefined as number | undefined,
  dates: null as [string, string] | null
});
const draft = ref(emptyFilters());
const applied = shallowRef(emptyFilters());
const page = ref(1);
const size = ref(20);
const data = shallowRef<PageResult<BizEntryExitRecord | BizStockRecord>>();
const listError = ref("");
const listLoading = ref(false);
const summaryError = ref("");
const summaryLoading = ref(false);
const period = ref(1);
const stats = shallowRef<
  { label: string; value?: number | string; unit: string }[]
>([]);
const detailId = ref<number>();
const detailOpen = ref(false);
let listRequest = 0;
let summaryRequest = 0;

const canFilterFarm = computed(() =>
  ["farm:farm:query", "monitor:stock:query", "dashboard:view"].some(hasPerms)
);
const farmOptions = computed(() =>
  farms.value.map(farm => ({
    id: farm.id,
    label: [farm.farmName, farm.leader, scaleText(farm.scaleType)]
      .filter(value => value && value !== "—")
      .join(" · ")
  }))
);

async function loadFarms() {
  if (!canFilterFarm.value) return;
  farmsError.value = "";
  try {
    farms.value = await getFarmOptions();
  } catch (cause) {
    farmsError.value = getApiErrorMessage(cause, "养殖场列表加载失败");
  }
}

async function loadRecords() {
  const current = ++listRequest;
  const filters = applied.value;
  listLoading.value = true;
  listError.value = "";
  try {
    const query = {
      farmId: filters.farmId,
      keyword: filters.keyword.trim() || undefined,
      type: filters.type,
      status: filters.status,
      startTime: filters.dates ? `${filters.dates[0]} 00:00:00` : undefined,
      endTime: filters.dates ? `${filters.dates[1]} 23:59:59` : undefined,
      pageNum: page.value,
      pageSize: size.value
    };
    const result = await (props.kind === "entry"
      ? getEntryExitRecords(query)
      : getStockRecords(query));
    if (current === listRequest) data.value = result;
  } catch (cause) {
    if (current !== listRequest) return;
    data.value = undefined;
    listError.value = getApiErrorMessage(cause, "记录加载失败");
  } finally {
    if (current === listRequest) listLoading.value = false;
  }
}

async function loadSummary() {
  const current = ++summaryRequest;
  const farmId = applied.value.farmId;
  summaryLoading.value = true;
  summaryError.value = "";
  stats.value = [];
  try {
    if (props.kind === "stock") {
      const [overview, latest] = await Promise.all([
        hasPerms("dashboard:view") ? getDashboardOverview(farmId) : undefined,
        farmId ? getStockRecords({ farmId, pageSize: 1 }) : undefined
      ]);
      if (current !== summaryRequest) return;
      stats.value = [
        {
          label: "可监管养殖场",
          value:
            overview?.farmCount ??
            (farmId
              ? 1
              : canFilterFarm.value && !farmsError.value
                ? farms.value.length
                : undefined),
          unit: "家"
        },
        {
          label: "最新存栏",
          value:
            overview?.totalStock ??
            latest?.records[0]?.totalFinalCount ??
            latest?.records[0]?.totalAiCount,
          unit: "头"
        },
        ...(farmId
          ? [
              {
                label: "最新盘点环比",
                value: ratioText(latest?.records[0]?.ratio),
                unit: ""
              }
            ]
          : [])
      ];
      return;
    }

    const query = { farmId, ...dateWindow(period.value), pageSize: 200 };
    const first = await getEntryExitRecords({ ...query, pageNum: 1 });
    const totals = {
      entryEvents: 0,
      entryCount: 0,
      exitEvents: 0,
      exitCount: 0
    };
    function addToTotals(rows: BizEntryExitRecord[]) {
      for (const row of rows) {
        const count = row.finalCount ?? row.aiCount ?? 0;
        if (row.recordType === 1) {
          totals.entryEvents++;
          totals.entryCount += count;
        } else if (row.recordType === 2) {
          totals.exitEvents++;
          totals.exitCount += count;
        }
      }
    }
    addToTotals(first.records);
    for (
      let index = 2;
      current === summaryRequest &&
      index <= Math.ceil(first.total / query.pageSize);
      index++
    ) {
      const next = await getEntryExitRecords({ ...query, pageNum: index });
      addToTotals(next.records);
    }
    if (current !== summaryRequest) return;
    stats.value = [
      { label: "出栏次数", value: totals.exitEvents, unit: "次" },
      { label: "出栏数量", value: totals.exitCount, unit: "头" },
      { label: "进栏次数", value: totals.entryEvents, unit: "次" },
      { label: "进栏数量", value: totals.entryCount, unit: "头" }
    ];
  } catch (cause) {
    if (current === summaryRequest)
      summaryError.value = getApiErrorMessage(cause, "统计加载失败");
  } finally {
    if (current === summaryRequest) summaryLoading.value = false;
  }
}

function search() {
  applied.value = { ...draft.value };
  page.value = 1;
  void loadRecords();
  void loadSummary();
}

function reset() {
  draft.value = emptyFilters();
  search();
}

function showDetail(id: number) {
  detailId.value = id;
  detailOpen.value = true;
}

function refreshAfterAudit() {
  void loadRecords();
  void loadSummary();
}

watch(period, loadSummary);
onMounted(() => {
  void loadRecords();
  void loadFarms().then(loadSummary);
});
</script>

<template>
  <main class="quantity-page grid min-w-0 gap-4 p-4 md:p-6">
    <el-card shadow="never">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-xl font-semibold">{{ title }}</h1>
            <p class="mt-1 text-sm text-[var(--el-text-color-secondary)]">
              {{ farmMap.get(applied.farmId)?.farmName ?? "辖区全部养殖场" }}
            </p>
          </div>
          <el-radio-group
            v-if="kind === 'entry'"
            v-model="period"
            aria-label="统计时段"
          >
            <el-radio-button :value="1">今日</el-radio-button>
            <el-radio-button :value="7">近 7 天</el-radio-button>
            <el-radio-button :value="30">近 30 天</el-radio-button>
          </el-radio-group>
        </div>
      </template>
      <el-alert
        v-if="summaryError"
        :title="summaryError"
        type="warning"
        :closable="false"
      >
        <el-button link type="primary" @click="loadSummary"
          >重新加载统计</el-button
        >
      </el-alert>
      <div
        v-else
        v-loading="summaryLoading"
        class="grid min-h-20 grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <div
          v-for="item in stats"
          :key="item.label"
          class="rounded-lg border border-[var(--el-border-color-lighter)] bg-[var(--el-fill-color-light)] px-4 py-3"
        >
          <p class="text-sm text-[var(--el-text-color-secondary)]">
            {{ item.label }}
          </p>
          <p class="mt-1 flex items-baseline gap-1">
            <strong class="text-2xl font-semibold tabular-nums">{{
              typeof item.value === "string"
                ? item.value
                : countText(item.value)
            }}</strong>
            <span
              v-if="item.value != null && item.unit"
              class="text-sm text-[var(--el-text-color-secondary)]"
              >{{ item.unit }}</span
            >
          </p>
        </div>
      </div>
      <p
        v-if="kind === 'entry'"
        class="mt-3 text-xs text-[var(--el-text-color-secondary)]"
      >
        统计按所选养殖场和时段计算，数量优先取复核结果。
      </p>
    </el-card>

    <el-card shadow="never">
      <template #header
        ><h2 class="text-base font-semibold">
          {{ kind === "entry" ? "进出栏记录" : "存栏盘点记录" }}
        </h2></template
      >
      <el-form inline :model="draft" @submit.prevent="search">
        <el-form-item v-if="canFilterFarm && farmOptions.length" label="养殖场">
          <el-select
            v-model="draft.farmId"
            filterable
            clearable
            class="w-56!"
            placeholder="按场名、负责人或规模查找"
          >
            <el-option
              v-for="farm in farmOptions"
              :key="farm.id"
              :label="farm.label"
              :value="farm.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input
            v-model="draft.keyword"
            clearable
            maxlength="64"
            :placeholder="kind === 'entry' ? '单号或栏舍' : '单号或盘点范围'"
          />
        </el-form-item>
        <el-form-item :label="kind === 'entry' ? '类型' : '盘点范围'">
          <el-select
            v-model="draft.type"
            clearable
            placeholder="全部"
            class="w-28!"
          >
            <el-option :label="kind === 'entry' ? '进栏' : '全场'" :value="1" />
            <el-option :label="kind === 'entry' ? '出栏' : '栏舍'" :value="2" />
          </el-select>
        </el-form-item>
        <el-form-item label="复核状态">
          <el-select
            v-model="draft.status"
            clearable
            placeholder="全部"
            class="w-28!"
          >
            <el-option label="待复核" :value="0" />
            <el-option label="已复核" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item label="记录日期">
          <el-date-picker
            v-model="draft.dates"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="max-w-[calc(100vw-95px)]!"
          />
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary">查询</el-button>
          <el-button @click="reset">重置</el-button>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="farmsError"
        :title="farmsError"
        type="warning"
        :closable="false"
        class="mb-3"
      >
        <el-button link type="primary" @click="loadFarms"
          >重新加载养殖场</el-button
        >
      </el-alert>
      <el-alert
        v-if="listError"
        :title="listError"
        type="error"
        :closable="false"
        class="mb-3"
      >
        <el-button link type="primary" @click="loadRecords"
          >重新加载记录</el-button
        >
      </el-alert>
      <QuantityTable
        :kind="kind"
        :rows="data?.records ?? []"
        :loading="listLoading"
        :farms="farmMap"
        @detail="showDetail"
      />
      <div class="mt-4 overflow-x-auto">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :page-sizes="[10, 20, 50, 100]"
          :total="data?.total ?? 0"
          layout="total, sizes, prev, pager, next"
          @current-change="loadRecords"
          @size-change="
            page = 1;
            loadRecords();
          "
        />
      </div>
    </el-card>
    <QuantityDetail
      v-model="detailOpen"
      :kind="kind"
      :record-id="detailId"
      :farms="farmMap"
      @audited="refreshAfterAudit"
    />
  </main>
</template>
