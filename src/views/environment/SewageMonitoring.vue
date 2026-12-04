<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import {
  type BizSewageData,
  getDashboardOverview,
  getSewageDataPage
} from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";
import {
  countText,
  dateTime,
  dateWindow,
  scaleText
} from "@/views/quantity/format";
import { useSafetyFarms } from "@/views/safety/useSafetyData";
import { fetchMonitoringPages } from "./monitoring";

defineOptions({ name: "SewageMonitoring" });

type Totals = {
  intakeRecords: number;
  outletRecords: number;
  intake: number;
  outlet: number;
};
function emptyTotals(): Totals {
  return { intakeRecords: 0, outletRecords: 0, intake: 0, outlet: 0 };
}

const { farms, farmError, farmName, loadFarms } = useSafetyFarms();
const farmMap = computed(
  () => new Map(farms.value.map(farm => [farm.id, farm]))
);
const stock = shallowRef(new Map<number, number>());
const days = ref(1);
const draftFarm = ref<number>();
const appliedFarm = ref<number>();
const records = shallowRef<BizSewageData[]>([]);
const windowLabel = ref("");
const page = ref(1);
const pageSize = 12;
const loading = ref(false);
const error = ref("");
const drawer = ref(false);
const currentFarm = ref<number>();
const selectedFarm = computed(() => farmMap.value.get(currentFarm.value));
const farmSamples = computed(() =>
  records.value.filter(row => row.farmId === currentFarm.value)
);
const dungLevel = computed(() =>
  farmSamples.value.find(row => row.poolType === 1 && row.liquidLevel != null)
);
const waterLevel = computed(() =>
  farmSamples.value.find(row => row.poolType === 2 && row.liquidLevel != null)
);
const tab = ref("dung");
const detailPage = ref(1);
const detailDates = ref<[string, string] | null>(null);
const sampling = ref<number>();
let requestId = 0;

const rollup = computed(() => {
  const groups = new Map<number, Totals>();
  const total = emptyTotals();
  for (const row of records.value) {
    const group = groups.get(row.farmId) ?? emptyTotals();
    groups.set(row.farmId, group);
    const quantity = row.dischargeVolume ?? 0;
    if (row.flowDirection === 2) {
      group.outletRecords++;
      total.outletRecords++;
      group.outlet += quantity;
      total.outlet += quantity;
    } else if (row.flowDirection == null || row.flowDirection === 1) {
      if (row.flowDirection === 1) {
        group.intakeRecords++;
        total.intakeRecords++;
      }
      group.intake += quantity;
      total.intake += quantity;
    }
  }
  return { total, groups };
});
const stats = computed(() => [
  { label: "进水记录数", value: rollup.value.total.intakeRecords, unit: "条" },
  { label: "污水增量", value: rollup.value.total.intake, unit: "m³" },
  { label: "排放记录数", value: rollup.value.total.outletRecords, unit: "条" },
  { label: "排放量", value: rollup.value.total.outlet, unit: "m³" }
]);

const farmRows = computed(() => {
  const ids =
    appliedFarm.value != null
      ? [appliedFarm.value]
      : [...new Set([...farmMap.value.keys(), ...rollup.value.groups.keys()])];
  return ids.map(id => ({
    id,
    ...(rollup.value.groups.get(id) ?? emptyTotals())
  }));
});
const detail = computed(() =>
  farmSamples.value.filter(row => {
    if (
      tab.value === "outlet"
        ? row.flowDirection !== 2
        : row.poolType !== (tab.value === "dung" ? 1 : 2)
    )
      return false;
    const date = row.collectTime.slice(0, 10);
    if (
      detailDates.value &&
      (date < detailDates.value[0] || date > detailDates.value[1])
    )
      return false;
    return sampling.value == null || sampling.value === row.flowDirection;
  })
);
const detailRows = computed(() =>
  detail.value.slice((detailPage.value - 1) * 15, detailPage.value * 15)
);
const formatDirection = (value?: number) =>
  ({ 0: "池内液位", 1: "进口", 2: "排口" })[value] ?? "未标注";

async function load() {
  const current = ++requestId;
  const active = () => current === requestId;
  const range = dateWindow(days.value);
  windowLabel.value = `${range.startTime.slice(0, 10)} 至 ${range.endTime.slice(0, 10)}`;
  const scope = { ...range, farmId: appliedFarm.value };
  loading.value = true;
  error.value = "";
  page.value = 1;
  try {
    const rows = await fetchMonitoringPages(
      (pageNum, pageSize) => getSewageDataPage({ ...scope, pageNum, pageSize }),
      active
    );
    if (active()) records.value = rows;
  } catch (cause) {
    if (!active()) return;
    records.value = [];
    error.value = getApiErrorMessage(cause, "排污监测记录加载失败");
  } finally {
    if (active()) loading.value = false;
  }
}

function search() {
  appliedFarm.value = draftFarm.value;
  return load();
}

function reset() {
  draftFarm.value = undefined;
  if (days.value !== 1) {
    appliedFarm.value = undefined;
    days.value = 1;
  } else {
    void search();
  }
}

function view(id: number) {
  currentFarm.value = id;
  tab.value = "dung";
  sampling.value = undefined;
  detailDates.value = null;
  detailPage.value = 1;
  drawer.value = true;
}

watch(days, load);
watch(tab, () => {
  sampling.value = undefined;
});
watch([tab, sampling, detailDates], () => {
  detailPage.value = 1;
});

onMounted(() => {
  void load();
  if (hasPerms("dashboard:view"))
    void getDashboardOverview()
      .then(result => {
        stock.value = new Map(
          (result.stockRank ?? []).map(row => [row.farmId, row.stock])
        );
      })
      .catch(() => undefined);
});
onUnmounted(() => {
  requestId++;
});
</script>

<template>
  <main class="grid min-w-0 gap-4 p-4 md:p-6">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xl font-semibold">排污监测</h1>
      <el-radio-group v-model="days" aria-label="统计时段">
        <el-radio-button :value="1">今日</el-radio-button>
        <el-radio-button :value="7">近 7 天</el-radio-button>
        <el-radio-button :value="30">近 30 天</el-radio-button>
      </el-radio-group>
    </div>
    <section
      v-loading="loading"
      aria-label="排污统计"
      class="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <div
        v-for="item in stats"
        :key="item.label"
        class="rounded-lg border border-[var(--el-border-color-lighter)] bg-[var(--el-bg-color-overlay)] p-4"
      >
        <h2 class="text-sm text-[var(--el-text-color-secondary)]">
          {{ item.label }}
        </h2>
        <p class="mt-1 flex items-baseline gap-1">
          <strong class="text-2xl font-semibold">{{
            error ? "—" : countText(item.value)
          }}</strong
          ><span v-if="!error" class="text-xs">{{ item.unit }}</span>
        </p>
      </div>
    </section>
    <el-card shadow="never">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-base font-semibold">养殖场排污汇总</h2>
          <span class="text-xs text-[var(--el-text-color-secondary)]">{{
            windowLabel
          }}</span>
        </div>
      </template>
      <el-form inline @submit.prevent="search">
        <el-form-item v-if="farms.length" label="养殖场">
          <el-select
            v-model="draftFarm"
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
        :data="
          error ? [] : farmRows.slice((page - 1) * pageSize, page * pageSize)
        "
        row-key="id"
        empty-text="暂无养殖场排污记录"
      >
        <el-table-column label="养殖场" min-width="135"
          ><template #default="{ row }">{{
            farmName(row.id)
          }}</template></el-table-column
        >
        <el-table-column
          label="养殖场地址"
          min-width="155"
          show-overflow-tooltip
          ><template #default="{ row }">{{
            farmMap.get(row.id)?.address || "—"
          }}</template></el-table-column
        >
        <el-table-column label="规模" min-width="100"
          ><template #default="{ row }">{{
            scaleText(farmMap.get(row.id)?.scaleType)
          }}</template></el-table-column
        >
        <el-table-column label="负责人" min-width="100"
          ><template #default="{ row }">{{
            farmMap.get(row.id)?.leader || "—"
          }}</template></el-table-column
        >
        <el-table-column label="最新存栏（头）" min-width="115" align="right"
          ><template #default="{ row }">{{
            countText(stock.get(row.id))
          }}</template></el-table-column
        >
        <el-table-column label="污水增量（m³）" min-width="125" align="right"
          ><template #default="{ row }">{{
            countText(row.intake)
          }}</template></el-table-column
        >
        <el-table-column label="污水排放（m³）" min-width="125" align="right"
          ><template #default="{ row }">{{
            countText(row.outlet)
          }}</template></el-table-column
        >
        <el-table-column label="操作" width="75" fixed="right"
          ><template #default="{ row }"
            ><el-button link type="primary" @click="view(row.id)"
              >查看</el-button
            ></template
          ></el-table-column
        >
      </el-table>
      <el-pagination
        v-if="farmRows.length"
        v-model:current-page="page"
        :page-size="pageSize"
        :total="farmRows.length"
        layout="total, prev, pager, next"
        class="mt-4 overflow-x-auto"
      />
    </el-card>

    <el-drawer
      v-model="drawer"
      :title="`${farmName(currentFarm)} · 排污详情`"
      size="min(820px, 100vw)"
      append-to-body
      destroy-on-close
    >
      <p class="mb-3 text-sm text-[var(--el-text-color-secondary)]">
        统计范围 {{ windowLabel }}
      </p>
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
      <div class="mb-3 grid grid-cols-2 gap-3">
        <div
          v-for="item in [
            { label: '化粪池最新液位', row: dungLevel },
            { label: '污水池最新液位', row: waterLevel }
          ]"
          :key="item.label"
          class="rounded-lg bg-[var(--el-fill-color-light)] p-3"
        >
          <p class="text-sm text-[var(--el-text-color-secondary)]">
            {{ item.label }}
          </p>
          <p class="mt-1 text-lg font-semibold">
            {{ countText(item.row?.liquidLevel) }}
            <span v-if="item.row" class="text-xs">m</span>
          </p>
          <p
            v-if="item.row"
            class="text-xs text-[var(--el-text-color-secondary)]"
          >
            {{ dateTime(item.row.collectTime) }}
          </p>
        </div>
      </div>
      <el-tabs v-model="tab">
        <el-tab-pane name="dung" label="化粪池记录" />
        <el-tab-pane name="water" label="污水池记录" />
        <el-tab-pane name="outlet" label="排污口记录" />
      </el-tabs>
      <el-form inline>
        <el-form-item label="时间">
          <el-date-picker
            v-model="detailDates"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="max-w-[calc(100vw-95px)]!"
          />
        </el-form-item>
        <el-form-item v-if="tab !== 'outlet'" label="采样类型">
          <el-select
            v-model="sampling"
            clearable
            placeholder="全部"
            class="w-32!"
          >
            <el-option label="池内液位" :value="0" />
            <el-option label="进口" :value="1" />
            <el-option label="排口" :value="2" />
          </el-select>
        </el-form-item>
      </el-form>
      <el-table
        :data="detailRows"
        row-key="id"
        empty-text="所选范围暂无采样记录"
      >
        <el-table-column label="采集时间" min-width="168"
          ><template #default="{ row }">{{
            dateTime(row.collectTime)
          }}</template></el-table-column
        >
        <el-table-column label="采样类型" min-width="104"
          ><template #default="{ row }">{{
            formatDirection(row.flowDirection)
          }}</template></el-table-column
        >
        <el-table-column
          v-if="tab !== 'outlet'"
          label="液位（m）"
          min-width="100"
          align="right"
          ><template #default="{ row }">{{
            countText(row.liquidLevel)
          }}</template></el-table-column
        >
        <el-table-column label="流量（m³/h）" min-width="115" align="right"
          ><template #default="{ row }">{{
            countText(row.flowRate)
          }}</template></el-table-column
        >
        <el-table-column
          :label="tab === 'outlet' ? '排放量（m³）' : '本次体积（m³）'"
          min-width="125"
          align="right"
          ><template #default="{ row }">{{
            countText(row.dischargeVolume)
          }}</template></el-table-column
        >
      </el-table>
      <el-pagination
        v-if="detail.length"
        v-model:current-page="detailPage"
        :page-size="15"
        :total="detail.length"
        layout="total, prev, pager, next"
        class="mt-4 overflow-x-auto"
      />
    </el-drawer>
  </main>
</template>
