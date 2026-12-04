<script setup lang="ts">
import { computed, ref, watch } from "vue";
import StockIcon from "~icons/ri/bar-chart-box-line";
import ExitIcon from "~icons/ri/logout-box-r-line";
import QuantityIcon from "~icons/ri/stack-line";
import EntryIcon from "~icons/ri/login-box-line";
import { useUserStoreHook } from "@/store/modules/user";
import { environmentMetrics, useWorkbench } from "./useWorkbench";

defineOptions({ name: "Welcome" });

const user = useUserStoreHook();
const {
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
} = useWorkbench();

const integer = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const display = (value?: number | null, whole = false) =>
  value == null ? "—" : (whole ? integer : decimal).format(value);
const timeLabel = (time: string) => time.replace("T", " ").slice(5, 16);
const farmName = (id: number) => farmNames.value.get(id) ?? `养殖场 #${id}`;
const selectedFarm = computed(() =>
  farmId.value == null ? "辖区全部养殖场" : farmName(farmId.value)
);

const previousDay = computed(() => overview.value.data?.entryExitTrend?.at(-2));
const headline = computed(() => [
  {
    label: "最新生猪存栏数",
    value: overview.value.data?.totalStock,
    unit: "头",
    note: overview.value.data
      ? `汇总 ${display(overview.value.data.farmCount, true)} 家养殖场最新盘点`
      : "各养殖场最近一次盘点汇总",
    icon: StockIcon,
    color: "blue",
    allowed: access.value.overview,
    error: overview.value.error
  },
  {
    label: "今日出栏次数",
    value: overview.value.data?.todayExit,
    unit: "次",
    note: previousDay.value
      ? `昨日出栏 ${display(previousDay.value.exit, true)} 次`
      : "今日出栏单据数",
    icon: ExitIcon,
    color: "orange",
    allowed: access.value.overview,
    error: overview.value.error
  },
  {
    label: "今日出栏数量",
    value: exitQuantity.value.data,
    unit: "头",
    note: "优先采用复核数量",
    icon: QuantityIcon,
    color: "violet",
    allowed: access.value.entries,
    error: exitQuantity.value.error
  },
  {
    label: "今日入栏次数",
    value: overview.value.data?.todayEntry,
    unit: "次",
    note: previousDay.value
      ? `昨日入栏 ${display(previousDay.value.entry, true)} 次`
      : "今日入栏单据数",
    icon: EntryIcon,
    color: "green",
    allowed: access.value.overview,
    error: overview.value.error
  }
]);

const envPage = ref(1);
const envPageSize = 4;
const envCount = computed(() => environment.value.data?.length ?? 0);
const visiblePens = computed(() => {
  const start = (envPage.value - 1) * envPageSize;
  return environment.value.data?.slice(start, start + envPageSize) ?? [];
});
watch(farmId, () => {
  envPage.value = 1;
});
watch(envCount, count => {
  envPage.value = Math.min(
    envPage.value,
    Math.max(1, Math.ceil(count / envPageSize))
  );
});

const sewageCards = computed(() => [
  {
    label: "化粪池最新液位",
    value: dungPool.value.data?.liquidLevel,
    unit: "m",
    error: dungPool.value.error,
    note: dungPool.value.data
      ? `${farmName(dungPool.value.data.farmId)} · ${timeLabel(dungPool.value.data.collectTime)}`
      : "暂无近期液位"
  },
  {
    label: "污水池最新液位",
    value: wastewaterPool.value.data?.liquidLevel,
    unit: "m",
    error: wastewaterPool.value.error,
    note: wastewaterPool.value.data
      ? `${farmName(wastewaterPool.value.data.farmId)} · ${timeLabel(wastewaterPool.value.data.collectTime)}`
      : "暂无近期液位"
  },
  {
    label: "今日进口累计量",
    value: sewage.value.data?.dungIncrease,
    unit: "m³",
    note: "当日进口流量汇总",
    error: sewage.value.error
  },
  {
    label: "今日排放量",
    value: sewage.value.data?.dischargeVolume,
    unit: "m³",
    note: "当日排口流量汇总",
    error: sewage.value.error
  }
]);

const levels = [
  { code: 1, label: "高级", variable: "var(--level-high)", tone: "high" },
  { code: 2, label: "中级", variable: "var(--level-mid)", tone: "mid" },
  { code: 3, label: "低级", variable: "var(--level-low)", tone: "low" }
];
const distribution = computed(() => {
  const data = overview.value.data;
  const counts = [data?.alertHigh, data?.alertMid, data?.alertLow];
  return levels.map((level, index) => ({ ...level, count: counts[index] }));
});
const chartTotal = computed(() =>
  distribution.value.reduce((total, level) => total + (level.count ?? 0), 0)
);
const ringBackground = computed(() => {
  if (!chartTotal.value) return "var(--el-fill-color)";
  let start = 0;
  const stops = distribution.value.map(level => {
    const end = start + ((level.count ?? 0) / chartTotal.value) * 100;
    const segment = `${level.variable} ${start}% ${end}%`;
    start = end;
    return segment;
  });
  return `conic-gradient(${stops.join(", ")})`;
});

function metricNote(card: (typeof headline.value)[number]) {
  if (!card.allowed) return "暂无查看权限";
  if (card.error)
    return card.value == null ? "加载失败" : "刷新失败 · 显示上次结果";
  return card.note;
}

function sewageNote(card: (typeof sewageCards.value)[number]) {
  if (card.error)
    return card.value == null ? "加载失败" : "刷新失败 · 显示上次结果";
  if (loading.value && card.value == null) return "正在加载";
  return card.note;
}
</script>

<template>
  <main class="workbench" aria-labelledby="workbench-title">
    <header class="workbench-header surface">
      <div>
        <h1 id="workbench-title">工作台</h1>
        <p>
          {{ user.nickname || user.username }}<span class="separator">/</span
          >{{ selectedFarm }}
        </p>
      </div>
      <div class="toolbar">
        <span v-if="updatedAt" class="updated">更新于 {{ updatedAt }}</span>
        <el-select
          v-if="access.farms && farms.length"
          v-model="farmId"
          filterable
          clearable
          aria-label="养殖场范围"
          placeholder="辖区全部养殖场"
          class="farm-select"
        >
          <el-option
            v-for="farm in farms"
            :key="farm.id"
            :label="farm.farmName"
            :value="farm.id"
          />
        </el-select>
        <el-button :loading="loading" @click="refresh">刷新</el-button>
        <el-button
          v-if="access.overview"
          type="primary"
          @click="$router.push('/bigscreen')"
          >进入驾驶舱</el-button
        >
      </div>
    </header>

    <el-alert
      v-if="farmsError"
      :title="farmsError"
      type="warning"
      :closable="false"
    >
      <el-button link type="primary" @click="loadFarms"
        >重新加载养殖场</el-button
      >
    </el-alert>

    <section class="headline-grid" aria-label="养殖生产概览">
      <article
        v-for="card in headline"
        :key="card.label"
        class="surface headline-card"
        :class="`headline-${card.color}`"
      >
        <div>
          <h2>{{ card.label }}</h2>
          <div class="headline-value">
            <strong>{{ display(card.value, true) }}</strong>
            <span v-if="card.value != null">{{ card.unit }}</span>
          </div>
          <p :class="{ 'error-note': card.error }" :title="card.error">
            {{ metricNote(card) }}
          </p>
        </div>
        <span class="headline-icon" aria-hidden="true">
          <component :is="card.icon" />
        </span>
      </article>
    </section>

    <section class="surface panel" aria-labelledby="environment-title">
      <header class="panel-header">
        <h2 id="environment-title">猪舍环境监测</h2>
        <span v-if="envCount"
          >最近 24 小时 · {{ envCount }} 个栏舍或监测点</span
        >
      </header>
      <div class="panel-body" :aria-busy="loading">
        <p v-if="!access.environment" class="empty-state">
          暂无环境监测查看权限
        </p>
        <template v-else>
          <el-alert
            v-if="environment.error"
            :title="environment.error"
            type="warning"
            :closable="false"
            class="panel-alert"
          />
          <div v-if="visiblePens.length" class="four-grid">
            <article
              v-for="pen in visiblePens"
              :key="pen.key"
              class="reading-card"
            >
              <h3>{{ pen.label }}</h3>
              <p class="reading-meta">
                {{ farmName(pen.farmId) }} · {{ timeLabel(pen.collectedAt) }}
              </p>
              <dl>
                <div v-for="metric in environmentMetrics" :key="metric.key">
                  <dt>{{ metric.label }}</dt>
                  <dd
                    :title="
                      pen.values[metric.key]
                        ? timeLabel(pen.values[metric.key].time)
                        : undefined
                    "
                  >
                    {{ display(pen.values[metric.key]?.value) }}
                    <span v-if="pen.values[metric.key]">{{ metric.unit }}</span>
                  </dd>
                </div>
              </dl>
            </article>
          </div>
          <p v-else-if="!environment.error" class="empty-state">
            {{
              loading ? "正在加载环境监测数据" : "最近 24 小时暂无环境监测数据"
            }}
          </p>
          <el-pagination
            v-if="envCount > envPageSize"
            v-model:current-page="envPage"
            :page-size="envPageSize"
            :total="envCount"
            layout="prev, pager, next"
            class="environment-pagination"
            aria-label="环境监测卡片分页"
          />
        </template>
      </div>
    </section>

    <section class="surface panel" aria-labelledby="sewage-title">
      <header class="panel-header">
        <h2 id="sewage-title">排污监测</h2>
        <span v-if="access.sewage">液位取近期最新记录</span>
      </header>
      <div class="panel-body" :aria-busy="loading">
        <p v-if="!access.sewage" class="empty-state">暂无排污监测查看权限</p>
        <div v-else class="four-grid">
          <article
            v-for="card in sewageCards"
            :key="card.label"
            class="reading-card sewage-card"
          >
            <h3>{{ card.label }}</h3>
            <p class="sewage-value">
              {{ display(card.value) }}
              <span v-if="card.value != null">{{ card.unit }}</span>
            </p>
            <p
              class="reading-meta"
              :class="{ 'error-note': card.error }"
              :title="card.error"
            >
              {{ sewageNote(card) }}
            </p>
          </article>
        </div>
      </div>
    </section>

    <div class="warning-grid">
      <section class="surface panel" aria-labelledby="distribution-title">
        <header class="panel-header">
          <h2 id="distribution-title">预警等级分布</h2>
          <span>未处理</span>
        </header>
        <div class="panel-body" :aria-busy="loading">
          <p v-if="!access.overview" class="empty-state">
            暂无预警统计查看权限
          </p>
          <template v-else>
            <p
              v-if="overview.error"
              class="error-note chart-note"
              :title="overview.error"
            >
              {{
                overview.data ? "刷新失败 · 显示上次结果" : "预警统计加载失败"
              }}
            </p>
            <div class="ring-wrap">
              <div
                class="ring"
                :style="{ background: ringBackground }"
                aria-hidden="true"
              >
                <div class="ring-center">
                  <strong>{{
                    display(overview.data?.alertTotal, true)
                  }}</strong>
                  <span>待处理</span>
                </div>
              </div>
              <ul class="legend">
                <li v-for="level in distribution" :key="level.code">
                  <i
                    :style="{ backgroundColor: level.variable }"
                    aria-hidden="true"
                  />
                  <span>{{ level.label }}</span
                  ><strong>{{ display(level.count, true) }}</strong>
                </li>
              </ul>
            </div>
          </template>
        </div>
      </section>

      <section class="surface panel" aria-labelledby="alerts-title">
        <header class="panel-header">
          <h2 id="alerts-title">最近预警</h2>
          <span v-if="access.alerts">最近 5 条</span>
        </header>
        <div class="panel-body" :aria-busy="loading">
          <p v-if="!access.alerts" class="empty-state">暂无预警查看权限</p>
          <template v-else>
            <el-alert
              v-if="alerts.error"
              :title="alerts.error"
              type="warning"
              :closable="false"
              class="panel-alert"
            />
            <ul v-if="alerts.data?.length" class="alert-list">
              <li
                v-for="alert in alerts.data"
                :key="alert.id"
                :class="`alert-${levels.find(level => level.code === alert.alertLevel)?.tone ?? 'unknown'}`"
              >
                <div>
                  <p>{{ alert.alertContent }}</p>
                  <small
                    >{{ alert.farmName || farmName(alert.farmId)
                    }}<template v-if="alert.penName">
                      · {{ alert.penName }}</template
                    >
                    · {{ timeLabel(alert.alertTime) }}</small
                  >
                </div>
                <span class="alert-level">{{
                  levels.find(level => level.code === alert.alertLevel)
                    ?.label ?? "未分级"
                }}</span>
              </li>
            </ul>
            <p v-else-if="!alerts.error" class="empty-state">
              {{ loading ? "正在加载预警" : "暂无预警记录" }}
            </p>
          </template>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.workbench {
  --level-high: #db4b59;
  --level-mid: #d0872b;
  --level-low: #4383db;

  display: grid;
  gap: 16px;
  min-width: 0;
  padding: clamp(12px, 2vw, 24px);
  color: var(--el-text-color-primary);
}

.surface {
  min-width: 0;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.workbench-header,
.toolbar,
.panel-header,
.headline-card,
.ring-wrap {
  display: flex;
  align-items: center;
}

.workbench-header,
.panel-header,
.headline-card {
  justify-content: space-between;
}

.workbench-header {
  flex-wrap: wrap;
  gap: 16px;
  padding: 16px 20px;
}

.workbench h1,
.workbench h2,
.workbench h3,
.workbench p {
  margin: 0;
}

.workbench h1 {
  font-size: 22px;
  font-weight: 700;
}

.workbench-header p,
.updated,
.panel-header > span,
.reading-meta,
.headline-card p {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.workbench-header p {
  margin-top: 3px;
}

.separator {
  margin: 0 8px;
  color: var(--el-text-color-placeholder);
}

.toolbar {
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.toolbar .el-button {
  margin: 0;
}

.farm-select {
  width: min(190px, 100%);
}

.headline-grid,
.four-grid,
.warning-grid {
  display: grid;
  gap: 12px;
}

.headline-grid {
  grid-template-columns: 1.45fr repeat(3, minmax(0, 1fr));
}

.four-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.warning-grid {
  grid-template-columns: minmax(240px, 1fr) minmax(0, 2.1fr);
}

.headline-card {
  gap: 10px;
  padding: 16px 18px;
}

.headline-card h2 {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.headline-value {
  display: flex;
  gap: 5px;
  align-items: baseline;
  margin: 4px 0 3px;
}

.headline-value strong {
  font-size: clamp(24px, 3vw, 35px);
  line-height: 1.2;
}

.headline-value span {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.headline-value,
.sewage-value {
  font-variant-numeric: tabular-nums;
}

.headline-icon {
  display: grid;
  flex: 0 0 38px;
  place-items: center;
  height: 38px;
  font-size: 21px;
  color: var(--card-accent);
  background: color-mix(in srgb, var(--card-accent) 12%, transparent);
  border-radius: 10px;
}

.headline-blue {
  --card-accent: #3479dc;
}

.headline-orange {
  --card-accent: #cc7425;
}

.headline-violet {
  --card-accent: #8461ce;
}

.headline-green {
  --card-accent: #258365;
}

.panel-header {
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 13px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.panel-header h2 {
  font-size: 15px;
  font-weight: 650;
}

.panel-body {
  padding: 12px 16px 16px;
}

.reading-card {
  min-width: 0;
  padding: 11px 12px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.reading-card h3 {
  font-size: 13px;
  font-weight: 650;
}

.reading-card .reading-meta {
  margin-top: 3px;
  overflow-wrap: anywhere;
}

.reading-card dl {
  display: grid;
  gap: 5px;
  padding-top: 8px;
  margin: 9px 0 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.reading-card dl > div {
  display: flex;
  gap: 8px;
  justify-content: space-between;
  font-size: 12px;
}

.reading-card dt {
  color: var(--el-text-color-secondary);
}

.reading-card dd {
  margin: 0;
  font-weight: 600;
  text-align: right;
}

.reading-card dd span {
  font-weight: 400;
}

.sewage-card h3 {
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.sewage-card .sewage-value {
  margin: 4px 0 2px;
  font-size: 23px;
  font-weight: 700;
}

.sewage-value span {
  font-size: 12px;
  font-weight: 500;
}

.empty-state {
  display: grid;
  place-items: center;
  min-height: 82px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.panel-alert {
  margin-bottom: 10px;
}

.headline-card .error-note,
.reading-card .error-note,
.panel-body .error-note {
  color: var(--el-color-danger);
}

.chart-note {
  font-size: 12px;
}

.environment-pagination {
  justify-content: flex-end;
  margin-top: 12px;
}

.ring-wrap {
  flex-wrap: wrap;
  gap: 16px;
  justify-content: center;
  padding: 12px 0;
}

.ring {
  display: grid;
  flex: 0 0 112px;
  place-items: center;
  height: 112px;
  border-radius: 50%;
}

.ring-center {
  display: grid;
  place-content: center;
  align-content: center;
  justify-items: center;
  width: 85px;
  height: 85px;
  background: var(--el-bg-color-overlay);
  border-radius: 50%;
}

.ring-center strong {
  font-size: 22px;
  line-height: 1.2;
}

.ring-center span {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.legend,
.alert-list {
  display: grid;
  gap: 7px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.legend li {
  display: grid;
  grid-template-columns: 8px auto minmax(16px, 1fr);
  gap: 6px;
  align-items: center;
  font-size: 12px;
}

.legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend strong {
  text-align: right;
}

.alert-list li {
  display: flex;
  gap: 10px;
  align-items: start;
  justify-content: space-between;
  padding: 8px 10px;
  background: var(--el-fill-color-light);
  border-inline-start: 3px solid var(--alert-color, var(--el-border-color));
  border-radius: 5px;
}

.alert-list p {
  font-size: 13px;
  font-weight: 550;
  overflow-wrap: anywhere;
}

.alert-list small {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.alert-high {
  --alert-color: var(--level-high);
}

.alert-mid {
  --alert-color: var(--level-mid);
}

.alert-low {
  --alert-color: var(--level-low);
}

.alert-level {
  flex-shrink: 0;
  padding: 1px 5px;
  font-size: 11px;
  background: var(--el-bg-color-overlay);
  border-radius: 4px;
}

@media (width <= 1080px) {
  .headline-grid,
  .four-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 680px) {
  .warning-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .headline-card {
    padding: 12px;
  }

  .headline-icon {
    display: none;
  }

  .headline-grid,
  .four-grid {
    gap: 8px;
  }

  .panel-body {
    padding: 10px;
  }
}

@media (width <= 360px) {
  .four-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
