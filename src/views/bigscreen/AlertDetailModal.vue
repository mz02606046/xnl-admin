<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { type BizAlert, getAlertDetail, getAlerts } from "@/api/bigscreen";
import {
  AIR_ALERT_TYPES,
  ALERT_LEVEL_MAP,
  ALERT_STATUS_MAP,
  ALERT_TYPE_MAP,
  SEWAGE_ALERT_TYPES,
  VERIFY_STATUS_MAP,
  alertTypeName,
  fmtNum,
  isAirAlert,
  isSewageAlert,
  shortDateTime
} from "./v10Data";

export type AlertCategoryFilter = "all" | "air" | "sewage";

const props = defineProps<{
  visible: boolean;
  initialCategory?: AlertCategoryFilter;
  initialFarmId?: number;
  initialStatus?: number;
  initialAlert?: BizAlert | null;
  stations: { farmId: number; name: string }[];
  farmNameMap: Map<number, string>;
}>();

const emit = defineEmits<{
  (e: "update:visible", val: boolean): void;
  (e: "enter-farm", farmId: number): void;
}>();

const category = ref<AlertCategoryFilter>("all");
const selectedType = ref<number | undefined>(undefined);
const selectedFarmId = ref<number | undefined>(undefined);
const selectedLevel = ref<number | undefined>(undefined);
const selectedStatus = ref<number | undefined>(undefined);

const loading = ref(false);
const detailLoading = ref(false);
const records = ref<BizAlert[]>([]);
const total = ref(0);
const pageNum = ref(1);
const pageSize = 15;
const activeAlert = ref<BizAlert | null>(null);

const typeOptions = computed(() => {
  const entries = Object.entries(ALERT_TYPE_MAP).map(([k, label]) => ({
    value: Number(k),
    label
  }));
  if (category.value === "air") {
    return entries.filter(e =>
      (AIR_ALERT_TYPES as readonly number[]).includes(e.value)
    );
  }
  if (category.value === "sewage") {
    return entries.filter(e =>
      (SEWAGE_ALERT_TYPES as readonly number[]).includes(e.value)
    );
  }
  return entries;
});

function close() {
  emit("update:visible", false);
}

function farmLabel(alert: BizAlert): string {
  return (
    alert.farmName ||
    props.farmNameMap.get(alert.farmId) ||
    `养殖场 #${alert.farmId}`
  );
}

function levelColor(level?: number): string {
  if (level === 1) return "#ff6a4d";
  if (level === 2) return "#ffc44d";
  return "#3fe0ff";
}

async function selectRow(row: BizAlert) {
  activeAlert.value = row;
  detailLoading.value = true;
  try {
    const fresh = await getAlertDetail(row.id);
    if (fresh && activeAlert.value?.id === row.id) {
      activeAlert.value = {
        ...row,
        ...fresh,
        farmName: fresh.farmName || row.farmName
      };
    }
  } catch {
    // 保留列表项已有字段展示
  } finally {
    detailLoading.value = false;
  }
}

async function fetchList() {
  loading.value = true;
  try {
    // 若指定了单个具体 alertType 或分类为全部，直接走服务端分页
    if (selectedType.value != null || category.value === "all") {
      const res = await getAlerts({
        farmId: selectedFarmId.value,
        type: selectedType.value,
        level: selectedLevel.value,
        status: selectedStatus.value,
        pageNum: pageNum.value,
        pageSize
      });
      records.value = res.records ?? [];
      total.value = res.total ?? 0;
    } else {
      // 按“空气预警(1~6)”或“排污预警(7~10)”聚合查询真实记录并按时间倒序分页
      const types =
        category.value === "air"
          ? [...AIR_ALERT_TYPES]
          : [...SEWAGE_ALERT_TYPES];
      const results = await Promise.allSettled(
        types.map(t =>
          getAlerts({
            farmId: selectedFarmId.value,
            type: t,
            level: selectedLevel.value,
            status: selectedStatus.value,
            pageNum: 1,
            pageSize: 100
          })
        )
      );
      let sumTotal = 0;
      const merged: BizAlert[] = [];
      for (const r of results) {
        if (r.status === "fulfilled") {
          sumTotal += r.value.total ?? 0;
          merged.push(...(r.value.records ?? []));
        }
      }
      merged.sort((a, b) =>
        (b.alertTime || "").localeCompare(a.alertTime || "")
      );
      total.value = sumTotal;
      const start = (pageNum.value - 1) * pageSize;
      records.value = merged.slice(start, start + pageSize);
    }

    if (props.initialAlert && pageNum.value === 1 && !activeAlert.value) {
      void selectRow(props.initialAlert);
    } else if (records.value.length > 0) {
      const stillInList =
        activeAlert.value &&
        records.value.some(r => r.id === activeAlert.value?.id);
      if (!stillInList) {
        void selectRow(records.value[0]);
      }
    } else {
      activeAlert.value = props.initialAlert ?? null;
    }
  } finally {
    loading.value = false;
  }
}

function changeCategory(cat: AlertCategoryFilter) {
  category.value = cat;
  selectedType.value = undefined;
  pageNum.value = 1;
  void fetchList();
}

function applyFilter() {
  pageNum.value = 1;
  void fetchList();
}

function resetFilters() {
  category.value = "all";
  selectedType.value = undefined;
  selectedFarmId.value = undefined;
  selectedLevel.value = undefined;
  selectedStatus.value = undefined;
  pageNum.value = 1;
  void fetchList();
}

function goPage(delta: number) {
  const maxPage = Math.max(1, Math.ceil(total.value / pageSize));
  const next = Math.min(maxPage, Math.max(1, pageNum.value + delta));
  if (next !== pageNum.value) {
    pageNum.value = next;
    void fetchList();
  }
}

watch(
  () => props.visible,
  open => {
    if (!open) return;
    category.value = props.initialCategory ?? "all";
    selectedType.value = undefined;
    selectedFarmId.value = props.initialFarmId;
    selectedLevel.value = undefined;
    selectedStatus.value = props.initialStatus;
    pageNum.value = 1;
    activeAlert.value = props.initialAlert ?? null;
    if (props.initialAlert) {
      void selectRow(props.initialAlert);
    }
    void fetchList();
  }
);

const totalPages = computed(() =>
  Math.max(1, Math.ceil(total.value / pageSize))
);
</script>

<template>
  <div v-if="visible" class="v10-modal-backdrop" @click.self="close">
    <section class="v10-alert-modal panel">
      <header class="modal-head">
        <div class="mh-left">
          <span class="mh-bar" />
          <h3>预警明细台账</h3>
          <small>
            共 <b>{{ total }}</b> 条记录
          </small>
        </div>
        <div class="mh-cats">
          <button
            :class="{ on: category === 'all' }"
            @click="changeCategory('all')"
          >
            全部预警
          </button>
          <button
            :class="{ on: category === 'air' }"
            @click="changeCategory('air')"
          >
            空气预警
          </button>
          <button
            :class="{ on: category === 'sewage' }"
            @click="changeCategory('sewage')"
          >
            排污预警
          </button>
        </div>
        <button class="mh-close" title="关闭" @click="close">×</button>
      </header>

      <div class="modal-filters">
        <label>
          <span>养殖场</span>
          <select v-model="selectedFarmId" @change="applyFilter">
            <option :value="undefined">全部养殖场</option>
            <option v-for="s in stations" :key="s.farmId" :value="s.farmId">
              {{ s.name }}
            </option>
          </select>
        </label>
        <label>
          <span>具体类型</span>
          <select v-model="selectedType" @change="applyFilter">
            <option :value="undefined">全部类型</option>
            <option
              v-for="opt in typeOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </option>
          </select>
        </label>
        <label>
          <span>风险等级</span>
          <select v-model="selectedLevel" @change="applyFilter">
            <option :value="undefined">全部等级</option>
            <option :value="1">高风险</option>
            <option :value="2">中风险</option>
            <option :value="3">低风险</option>
          </select>
        </label>
        <label>
          <span>处理状态</span>
          <select v-model="selectedStatus" @change="applyFilter">
            <option :value="undefined">全部状态</option>
            <option :value="0">未处理</option>
            <option :value="1">已处理</option>
            <option :value="2">已确认</option>
          </select>
        </label>
        <button class="reset-btn" @click="resetFilters">重置筛选</button>
      </div>

      <div class="modal-body">
        <div class="modal-list-col">
          <div class="table-scroll">
            <table class="hud-modal-table">
              <thead>
                <tr>
                  <th style="width: 112px">养殖场 / 点位</th>
                  <th style="width: 122px">预警类型</th>
                  <th>预警内容</th>
                  <th style="width: 132px; text-align: right">监测值 / 阈值</th>
                  <th style="width: 74px">等级</th>
                  <th style="width: 74px">状态</th>
                  <th style="width: 108px; text-align: right">预警时间</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="loading">
                  <td colspan="7" class="empty-cell">
                    正在加载真实预警明细...
                  </td>
                </tr>
                <tr v-else-if="!records.length">
                  <td colspan="7" class="empty-cell">
                    当前筛选条件下暂无预警记录
                  </td>
                </tr>
                <tr
                  v-for="row in records"
                  v-else
                  :key="row.id"
                  :class="{ active: activeAlert?.id === row.id }"
                  @click="selectRow(row)"
                >
                  <td>
                    <b>{{ farmLabel(row) }}</b>
                    <small>{{ row.penName || "全场点位" }}</small>
                  </td>
                  <td>
                    <span
                      class="cat-pill"
                      :class="{
                        air: isAirAlert(row.alertType),
                        sewage: isSewageAlert(row.alertType)
                      }"
                    >
                      {{ alertTypeName(row.alertType) }}
                    </span>
                  </td>
                  <td class="ellipsis" :title="row.alertContent">
                    {{ row.alertContent }}
                  </td>
                  <td style="text-align: right" class="num-cell">
                    <b>
                      {{
                        row.alertValue != null
                          ? `${fmtNum(row.alertValue, 2)}${row.unit || ""}`
                          : "—"
                      }}
                    </b>
                    <small v-if="row.thresholdValue">
                      阈值 {{ row.thresholdValue }}
                    </small>
                  </td>
                  <td>
                    <span
                      class="lv-badge"
                      :style="{ '--c': levelColor(row.alertLevel) }"
                    >
                      {{ ALERT_LEVEL_MAP[row.alertLevel] || "—" }}
                    </span>
                  </td>
                  <td>
                    <span
                      :class="
                        row.status === 0
                          ? 'amber'
                          : row.status === 1
                            ? 'teal'
                            : 'mu'
                      "
                    >
                      {{ ALERT_STATUS_MAP[row.status] || "—" }}
                    </span>
                  </td>
                  <td style="text-align: right" class="time-cell">
                    {{ shortDateTime(row.alertTime) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <footer class="modal-pager">
            <span>
              第 <b>{{ pageNum }}</b> / {{ totalPages }} 页（共 {{ total }} 条）
            </span>
            <div>
              <button :disabled="pageNum <= 1" @click="goPage(-1)">
                ‹ 上一页
              </button>
              <button :disabled="pageNum >= totalPages" @click="goPage(1)">
                下一页 ›
              </button>
            </div>
          </footer>
        </div>

        <aside class="modal-detail-col">
          <template v-if="activeAlert">
            <div class="det-head">
              <div>
                <small class="num">{{ activeAlert.alertNo }}</small>
                <h4>{{ alertTypeName(activeAlert.alertType) }}</h4>
              </div>
              <span
                class="lv-badge"
                :style="{ '--c': levelColor(activeAlert.alertLevel) }"
              >
                {{ ALERT_LEVEL_MAP[activeAlert.alertLevel] || "预警" }}
              </span>
            </div>

            <div class="det-highlight">
              <div>
                <small>触发监测数值</small>
                <b :style="{ color: levelColor(activeAlert.alertLevel) }">
                  {{
                    activeAlert.alertValue != null
                      ? fmtNum(activeAlert.alertValue, 2)
                      : "—"
                  }}
                </b>
                <em>{{ activeAlert.unit || "" }}</em>
              </div>
              <div>
                <small>设定阈值范围</small>
                <b>{{ activeAlert.thresholdValue || "—" }}</b>
              </div>
            </div>

            <dl class="det-grid">
              <div>
                <dt>所属养殖场</dt>
                <dd>{{ farmLabel(activeAlert) }}</dd>
              </div>
              <div>
                <dt>栏舍 / 监测点</dt>
                <dd>{{ activeAlert.penName || "—" }}</dd>
              </div>
              <div>
                <dt>预警触发时间</dt>
                <dd class="num">
                  {{
                    activeAlert.alertTime?.replace("T", " ").slice(0, 19) || "—"
                  }}
                </dd>
              </div>
              <div>
                <dt>责任人</dt>
                <dd>{{ activeAlert.responsibleName || "—" }}</dd>
              </div>
              <div>
                <dt>处理状态</dt>
                <dd>
                  {{ ALERT_STATUS_MAP[activeAlert.status] || "—" }}
                </dd>
              </div>
              <div>
                <dt>核实状态</dt>
                <dd>
                  {{
                    activeAlert.verifyStatus != null
                      ? VERIFY_STATUS_MAP[activeAlert.verifyStatus] || "—"
                      : "—"
                  }}
                </dd>
              </div>
              <div class="span-2">
                <dt>预警内容描述</dt>
                <dd>{{ activeAlert.alertContent || "—" }}</dd>
              </div>
              <div class="span-2">
                <dt>处置结果 / 回复</dt>
                <dd>
                  {{
                    activeAlert.handleResult ||
                    activeAlert.handleReply ||
                    (detailLoading ? "读取中..." : "暂未登记处置结果")
                  }}
                </dd>
              </div>
              <div v-if="activeAlert.handleTime" class="span-2">
                <dt>处置完成时间</dt>
                <dd class="num">
                  {{ activeAlert.handleTime.replace("T", " ").slice(0, 19) }}
                </dd>
              </div>
              <div v-if="activeAlert.verifyRemark" class="span-2">
                <dt>核实备注</dt>
                <dd>{{ activeAlert.verifyRemark }}</dd>
              </div>
            </dl>

            <button
              class="jump-farm-btn"
              @click="emit('enter-farm', activeAlert.farmId)"
            >
              进入「{{ farmLabel(activeAlert) }}」三维场站巡检 ›
            </button>
          </template>
          <div v-else class="empty-detail">点击左侧任意预警行查看完整详情</div>
        </aside>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.v10-modal-backdrop {
  position: absolute;
  inset: 0;
  z-index: 80;
  background: rgba(2, 10, 18, 0.76);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}

.v10-alert-modal {
  width: 1360px;
  height: 790px;
  max-width: 94vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  background: linear-gradient(170deg, #082235 0%, #041320 100%);
  border: 1px solid rgba(63, 224, 255, 0.45);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
}

.modal-head {
  display: flex;
  align-items: center;
  gap: 16px;
  height: 54px;
  padding: 0 20px;
  border-bottom: 1px solid rgba(96, 204, 255, 0.18);
  background: linear-gradient(
    90deg,
    rgba(63, 224, 255, 0.14),
    rgba(63, 224, 255, 0) 65%
  );

  .mh-left {
    display: flex;
    align-items: baseline;
    gap: 10px;

    .mh-bar {
      width: 4px;
      height: 18px;
      background: var(--cy);
      align-self: center;
    }

    h3 {
      font-size: 21px;
      letter-spacing: 2px;
    }

    small {
      font-size: 13px;
      color: var(--mu);

      b {
        font: 600 18px var(--num);
        color: #fff;
      }
    }
  }

  .mh-cats {
    margin-left: auto;
    display: flex;
    gap: 6px;

    button {
      padding: 5px 14px;
      font-size: 13.5px;
      color: #b8dcf0;
      border: 1px solid rgba(96, 204, 255, 0.3);
      background: rgba(8, 36, 56, 0.65);

      &.on,
      &:hover {
        border-color: var(--cy);
        color: #fff;
        background: rgba(63, 224, 255, 0.22);
      }
    }
  }

  .mh-close {
    font-size: 26px;
    line-height: 1;
    color: var(--mu);
    padding: 0 6px;

    &:hover {
      color: #fff;
    }
  }
}

.modal-filters {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 20px;
  border-bottom: 1px solid rgba(96, 204, 255, 0.12);
  background: rgba(5, 22, 36, 0.7);
  flex-wrap: wrap;

  label {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 13px;
    color: var(--mu);

    select {
      height: 30px;
      padding: 0 10px;
      color: #e4f5ff;
      background: #072033;
      border: 1px solid rgba(96, 204, 255, 0.32);
      font-size: 13px;
      outline: none;

      &:focus {
        border-color: var(--cy);
      }
    }
  }

  .reset-btn {
    margin-left: auto;
    height: 30px;
    padding: 0 12px;
    font-size: 12.5px;
    color: var(--cy);
    border: 1px solid rgba(96, 204, 255, 0.32);

    &:hover {
      background: rgba(63, 224, 255, 0.16);
      color: #fff;
    }
  }
}

.modal-body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 390px;
}

.modal-list-col {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid rgba(96, 204, 255, 0.14);
}

.table-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-top: 0;
}

.hud-modal-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 13px;

  th {
    position: sticky;
    top: 0;
    z-index: 2;
    height: 34px;
    padding: 0 10px;
    text-align: left;
    font-size: 12px;
    font-weight: 500;
    color: #82a7bf;
    background: #071e30;
    border-bottom: 1px solid rgba(96, 204, 255, 0.2);
  }

  td {
    height: 44px;
    padding: 4px 10px;
    border-bottom: 1px solid rgba(96, 204, 255, 0.08);
    vertical-align: middle;

    b {
      display: block;
      font-weight: 600;
      color: #e8f6ff;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    small {
      display: block;
      font-size: 11px;
      color: var(--mu);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  tbody tr {
    cursor: pointer;
    transition: background 0.15s;

    &:hover td {
      background: rgba(63, 224, 255, 0.09);
    }

    &.active td {
      background: rgba(63, 224, 255, 0.18);
    }
  }

  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #cfe6f5;
  }

  .num-cell b {
    font: 600 17px/1.1 var(--num);
    color: #fff;
  }

  .time-cell {
    font: 500 14px var(--num);
    color: var(--cy);
  }

  .empty-cell {
    height: 180px;
    text-align: center;
    color: var(--mu);
  }
}

.cat-pill {
  display: inline-block;
  padding: 2px 7px;
  font-size: 12px;
  border: 1px solid rgba(96, 204, 255, 0.35);
  color: #bfe8ff;

  &.air {
    border-color: rgba(63, 224, 255, 0.5);
    color: var(--cy);
  }

  &.sewage {
    border-color: rgba(255, 196, 77, 0.5);
    color: var(--amber);
  }
}

.lv-badge {
  display: inline-block;
  padding: 1px 7px;
  font-size: 12px;
  color: var(--c);
  border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
  background: color-mix(in srgb, var(--c) 12%, transparent);
}

.modal-pager {
  height: 44px;
  padding: 0 16px;
  border-top: 1px solid rgba(96, 204, 255, 0.14);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--mu);

  div {
    display: flex;
    gap: 8px;
  }

  button {
    padding: 4px 12px;
    border: 1px solid rgba(96, 204, 255, 0.32);
    color: #cdeeff;

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    &:hover:not(:disabled) {
      border-color: var(--cy);
      background: rgba(63, 224, 255, 0.16);
    }
  }
}

.modal-detail-col {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  background: rgba(3, 15, 26, 0.55);

  .det-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;

    small {
      font-size: 13px;
      color: var(--mu);
    }

    h4 {
      font-size: 20px;
      margin-top: 2px;
    }
  }

  .det-highlight {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding: 10px 12px;
    background: rgba(96, 204, 255, 0.06);
    border: 1px solid rgba(96, 204, 255, 0.16);

    small {
      display: block;
      font-size: 12px;
      color: var(--mu);
    }

    b {
      font: 600 30px/1.15 var(--num);
      color: #fff;
    }

    em {
      font-style: normal;
      font-size: 13px;
      color: var(--mu);
      margin-left: 4px;
    }
  }

  .det-grid {
    margin: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px 12px;
    font-size: 13px;

    > div {
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(96, 204, 255, 0.08);
    }

    .span-2 {
      grid-column: 1 / -1;
    }

    dt {
      font-size: 11.5px;
      color: var(--mu);
      margin-bottom: 3px;
    }

    dd {
      margin: 0;
      color: #e4f5ff;
      line-height: 1.5;
      word-break: break-word;
    }
  }

  .jump-farm-btn {
    margin-top: auto;
    padding: 10px 14px;
    text-align: center;
    font-size: 14px;
    letter-spacing: 1px;
    color: #fff;
    border: 1px solid var(--cy);
    background: linear-gradient(
      180deg,
      rgba(63, 224, 255, 0.28),
      rgba(63, 224, 255, 0.1)
    );

    &:hover {
      background: rgba(63, 224, 255, 0.36);
    }
  }

  .empty-detail {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--mu);
    font-size: 13.5px;
  }
}
</style>
