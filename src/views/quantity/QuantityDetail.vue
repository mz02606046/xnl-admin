<script setup lang="ts">
import { computed, defineAsyncComponent, ref, shallowRef, watch } from "vue";
import {
  type BizEntryExitRecord,
  type BizFarm,
  type BizStockRecord,
  getEntryExitRecords,
  getStockRecords
} from "@/api/bigscreen";
import {
  type StockDetail,
  auditQuantity,
  getEntryExitDetail,
  getQuantityFarmDetail,
  getStockDetail
} from "@/api/quantity";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";
import { message } from "@/utils/message";
import QuantityHistory from "./QuantityHistory.vue";
import {
  countText,
  dateTime,
  dateWindow,
  mediaLink,
  ratioText,
  scaleText
} from "./format";

const StockTrend = defineAsyncComponent(() => import("./StockTrend.vue"));
const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  kind: "entry" | "stock";
  recordId?: number;
  farms: ReadonlyMap<number, BizFarm>;
}>();
const emit = defineEmits<{ audited: [] }>();
const activeId = ref<number>();
const activeKind = ref<"entry" | "stock">(props.kind);
const tab = ref("overview");
const loading = ref(false);
const error = ref("");
const contextError = ref("");
const entry = shallowRef<BizEntryExitRecord>();
const stock = shallowRef<StockDetail>();
const farm = shallowRef<BizFarm>();
const latestStock = shallowRef<BizStockRecord>();
const latestEntry = shallowRef<BizEntryExitRecord>();
const latestExit = shallowRef<BizEntryExitRecord>();
const trend = shallowRef<{ date: string; count: number }[]>([]);
const auditOpen = ref(false);
const auditBusy = ref(false);
const auditError = ref("");
const confirmed = ref<number>();
const remark = ref("");
let requestId = 0;

const record = computed(() => entry.value ?? stock.value?.record);
const farmInfo = computed(
  () => farm.value ?? props.farms.get(record.value?.farmId)
);
const farmTitle = computed(
  () =>
    farmInfo.value?.farmName ??
    (record.value ? `养殖场 #${record.value.farmId}` : "记录详情")
);
const canViewStock = computed(() => hasPerms("monitor:stock:query"));
const canViewEntries = computed(() => hasPerms("monitor:entryExit:query"));
const canAudit = computed(
  () =>
    record.value?.checkStatus === 0 &&
    (activeKind.value === "stock"
      ? hasPerms("monitor:stockCheck:audit")
      : ["monitor:entryExit:audit", "monitor:entryExitCheck:audit"].some(
          hasPerms
        ))
);
const title = computed(() =>
  activeKind.value === "stock"
    ? "存栏详情"
    : entry.value?.recordType === 1
      ? "进栏详情"
      : entry.value?.recordType === 2
        ? "出栏详情"
        : "进出栏详情"
);
const auditCount = computed(
  () => entry.value?.aiCount ?? stock.value?.record.totalAiCount
);
const stockCount = computed(
  () => latestStock.value?.totalFinalCount ?? latestStock.value?.totalAiCount
);
const entryCount = (row?: BizEntryExitRecord) =>
  row?.finalCount ?? row?.aiCount;

async function loadDetail(refresh = false) {
  const current = ++requestId;
  if (!activeId.value) return;
  const id = activeId.value;
  const kind = activeKind.value;
  loading.value = true;
  error.value = "";
  if (!refresh) {
    entry.value = undefined;
    stock.value = undefined;
    farm.value = undefined;
    latestStock.value = undefined;
    latestEntry.value = undefined;
    latestExit.value = undefined;
    trend.value = [];
    contextError.value = "";
  }
  try {
    if (kind === "stock") {
      const result = await getStockDetail(id);
      if (current === requestId) stock.value = result;
    } else {
      const result = await getEntryExitDetail(id);
      if (current === requestId) entry.value = result;
    }
    if (current !== requestId || !record.value) return;
    void loadContext(record.value.farmId, current);
  } catch (cause) {
    if (current === requestId)
      error.value = getApiErrorMessage(cause, "详情加载失败");
  } finally {
    if (current === requestId) loading.value = false;
  }
}

async function loadContext(farmId: number, current: number) {
  const [farmResult, stockResult, trendResult, entryResult, exitResult] =
    await Promise.allSettled([
      hasPerms("farm:farm:query") && !props.farms.has(farmId)
        ? getQuantityFarmDetail(farmId)
        : undefined,
      canViewStock.value ? getStockRecords({ farmId, pageSize: 1 }) : undefined,
      canViewStock.value
        ? getStockRecords({ farmId, ...dateWindow(30), pageSize: 200 })
        : undefined,
      canViewEntries.value
        ? getEntryExitRecords({ farmId, type: 1, pageSize: 1 })
        : undefined,
      canViewEntries.value
        ? getEntryExitRecords({ farmId, type: 2, pageSize: 1 })
        : undefined
    ]);
  if (current !== requestId) return;
  if (farmResult.status === "fulfilled") farm.value = farmResult.value;
  if (stockResult.status === "fulfilled")
    latestStock.value = stockResult.value?.records[0];
  if (entryResult.status === "fulfilled")
    latestEntry.value = entryResult.value?.records[0];
  if (exitResult.status === "fulfilled")
    latestExit.value = exitResult.value?.records[0];
  if (trendResult.status === "fulfilled") {
    const byDate = new Map<string, number>();
    const records = trendResult.value?.records ?? [];
    const scope = latestStock.value ?? records[0];
    for (const row of records) {
      if (
        row.scopeType !== scope.scopeType ||
        (row.scopeType === 2 && row.scopeDesc !== scope.scopeDesc)
      )
        continue;
      const date = row.recordTime.slice(5, 10);
      const count = row.totalFinalCount ?? row.totalAiCount;
      if (count != null && !byDate.has(date)) byDate.set(date, count);
    }
    trend.value = [...byDate]
      .reverse()
      .map(([date, count]) => ({ date, count }));
  }
  contextError.value = [
    farmResult,
    stockResult,
    trendResult,
    entryResult,
    exitResult
  ].some(result => result.status === "rejected")
    ? "部分养殖场概况加载失败"
    : "";
}

function showRecord(kind: "entry" | "stock", id: number) {
  if (activeKind.value === kind && activeId.value === id && record.value) {
    tab.value = "overview";
    return;
  }
  activeKind.value = kind;
  activeId.value = id;
  tab.value = "overview";
  void loadDetail();
}

watch(
  () => [open.value, props.recordId] as const,
  ([visible, id]) => {
    if (visible && id != null) {
      activeId.value = undefined;
      showRecord(props.kind, id);
    } else {
      requestId++;
      auditOpen.value = false;
    }
  },
  { immediate: true }
);

function startAudit() {
  confirmed.value = auditCount.value;
  remark.value = "";
  auditError.value = "";
  auditOpen.value = true;
}

async function saveAudit() {
  if (auditBusy.value || !canAudit.value || !activeId.value) return;
  if (
    !Number.isInteger(confirmed.value) ||
    confirmed.value < 0 ||
    confirmed.value > 2147483647
  ) {
    auditError.value = "请输入有效的非负整数";
    return;
  }
  auditBusy.value = true;
  auditError.value = "";
  try {
    await auditQuantity(activeKind.value, activeId.value, {
      finalCount: confirmed.value,
      remark: remark.value.trim() || undefined
    });
    auditOpen.value = false;
    message("复核已保存", { type: "success" });
    emit("audited");
    if (open.value) await loadDetail(true);
  } catch (cause) {
    auditError.value = getApiErrorMessage(cause, "复核保存失败");
  } finally {
    auditBusy.value = false;
  }
}
</script>

<template>
  <el-drawer
    v-model="open"
    :title="title"
    size="min(880px, 100vw)"
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    :close-on-press-escape="!auditBusy"
    :show-close="!auditBusy"
  >
    <template v-if="record" #header>
      <div>
        <h2 class="text-lg font-semibold">{{ title }} · {{ farmTitle }}</h2>
        <p class="mt-1 text-sm text-[var(--el-text-color-secondary)]">
          {{ record.recordNo }}
        </p>
      </div>
    </template>
    <div v-loading="loading" class="min-h-32">
      <el-alert
        v-if="error"
        :title="error"
        type="error"
        :closable="false"
        class="mb-3"
      >
        <el-button link type="primary" @click="loadDetail()"
          >重新加载</el-button
        >
      </el-alert>

      <template v-if="record">
        <el-tabs v-model="tab">
          <el-tab-pane label="记录详情" name="overview">
            <div class="grid gap-4">
              <el-descriptions border :column="2" title="识别与复核">
                <template #extra>
                  <el-button v-if="canAudit" type="primary" @click="startAudit"
                    >人工复核</el-button
                  >
                </template>
                <el-descriptions-item label="记录时间">{{
                  dateTime(record.recordTime)
                }}</el-descriptions-item>
                <el-descriptions-item label="复核状态">{{
                  record.checkStatus === 1
                    ? "已复核"
                    : record.checkStatus === 0
                      ? "待复核"
                      : "—"
                }}</el-descriptions-item>
                <el-descriptions-item v-if="entry" label="进出栏类型">{{
                  entry.recordType === 1
                    ? "进栏"
                    : entry.recordType === 2
                      ? "出栏"
                      : "—"
                }}</el-descriptions-item>
                <el-descriptions-item
                  :label="entry ? '栏舍 / 赶猪台' : '盘点范围'"
                >
                  {{
                    entry
                      ? entry.penName || "—"
                      : stock.record.scopeDesc ||
                        (stock.record.scopeType === 1 ? "全场" : "栏舍")
                  }}
                </el-descriptions-item>
                <el-descriptions-item label="AI 识别（头）">{{
                  countText(auditCount)
                }}</el-descriptions-item>
                <el-descriptions-item label="最终确认（头）">{{
                  countText(entry?.finalCount ?? stock?.record.totalFinalCount)
                }}</el-descriptions-item>
                <el-descriptions-item v-if="stock" label="上次盘点（头）">{{
                  countText(stock.record.lastCount)
                }}</el-descriptions-item>
                <el-descriptions-item v-if="stock" label="环比变化">{{
                  ratioText(stock.record.ratio)
                }}</el-descriptions-item>
                <el-descriptions-item label="复核人">{{
                  record.checkUserName || "—"
                }}</el-descriptions-item>
                <el-descriptions-item label="复核时间">{{
                  dateTime(record.checkTime)
                }}</el-descriptions-item>
                <el-descriptions-item
                  v-if="record.checkRemark"
                  label="复核意见"
                  :span="2"
                  >{{ record.checkRemark }}</el-descriptions-item
                >
                <el-descriptions-item v-if="entry" label="影像资料">
                  <el-link
                    v-if="mediaLink(entry.imageUrl)"
                    :href="mediaLink(entry.imageUrl)"
                    target="_blank"
                    rel="noopener noreferrer"
                    type="primary"
                    >查看影像</el-link
                  >
                  <span v-else>—</span>
                </el-descriptions-item>
              </el-descriptions>

              <section v-if="stock" aria-label="栏舍盘点明细" class="min-w-0">
                <h3 class="mb-2 text-base font-semibold">栏舍盘点明细</h3>
                <el-table
                  :data="stock.details ?? []"
                  row-key="id"
                  empty-text="暂无栏舍盘点明细"
                >
                  <el-table-column
                    label="栏舍"
                    prop="penName"
                    min-width="105"
                  />
                  <el-table-column label="识别时间" min-width="165">
                    <template #default="{ row }">{{
                      dateTime(row.recordTime)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="AI 识别" min-width="85" align="right">
                    <template #default="{ row }">{{
                      countText(row.aiCount)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    label="最终确认"
                    min-width="90"
                    align="right"
                  >
                    <template #default="{ row }">{{
                      countText(row.finalCount)
                    }}</template>
                  </el-table-column>
                  <el-table-column
                    label="环比变化"
                    min-width="90"
                    align="right"
                  >
                    <template #default="{ row }">{{
                      ratioText(row.ratio)
                    }}</template>
                  </el-table-column>
                  <el-table-column label="影像资料" min-width="95">
                    <template #default="{ row }">
                      <el-link
                        v-if="mediaLink(row.videoUrl)"
                        :href="mediaLink(row.videoUrl)"
                        target="_blank"
                        rel="noopener noreferrer"
                        type="primary"
                        >查看影像</el-link
                      >
                      <span v-else>—</span>
                    </template>
                  </el-table-column>
                </el-table>
              </section>

              <el-descriptions
                v-if="farmInfo"
                title="养殖场信息"
                border
                :column="2"
              >
                <el-descriptions-item label="养殖场编号">{{
                  farmInfo.farmCode || "—"
                }}</el-descriptions-item>
                <el-descriptions-item label="规模">{{
                  scaleText(farmInfo.scaleType)
                }}</el-descriptions-item>
                <el-descriptions-item label="负责人">{{
                  farmInfo.leader || "—"
                }}</el-descriptions-item>
                <el-descriptions-item label="联系电话">{{
                  farmInfo.leaderPhone || "—"
                }}</el-descriptions-item>
                <el-descriptions-item label="养殖品种">{{
                  farmInfo.breedVariety || "—"
                }}</el-descriptions-item>
                <el-descriptions-item label="建设时间">{{
                  farmInfo.buildDate || "—"
                }}</el-descriptions-item>
                <el-descriptions-item label="养殖场地址" :span="2">{{
                  farmInfo.address || "—"
                }}</el-descriptions-item>
              </el-descriptions>
              <el-alert
                v-if="contextError"
                :title="contextError"
                :closable="false"
                type="warning"
              >
                <el-button
                  link
                  type="primary"
                  @click="loadContext(record.farmId, requestId)"
                  >重试养殖场概况</el-button
                >
              </el-alert>
              <div
                v-if="canViewStock || canViewEntries"
                class="grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                <div
                  v-if="canViewStock"
                  class="rounded-lg bg-[var(--el-fill-color-light)] p-3"
                >
                  <p class="text-sm">最新存栏</p>
                  <strong class="text-xl">{{ countText(stockCount) }}</strong>
                  <span v-if="stockCount != null">头</span>
                  <p class="mt-1 text-xs text-[var(--el-text-color-secondary)]">
                    {{ dateTime(latestStock?.recordTime) }} ·
                    {{ ratioText(latestStock?.ratio) }}
                  </p>
                </div>
                <div
                  v-if="canViewEntries"
                  class="rounded-lg bg-[var(--el-fill-color-light)] p-3"
                >
                  <p class="text-sm">最近一次出栏</p>
                  <strong class="text-xl">{{
                    countText(entryCount(latestExit))
                  }}</strong>
                  <span v-if="entryCount(latestExit) != null">头</span>
                  <p class="mt-1 text-xs text-[var(--el-text-color-secondary)]">
                    {{ dateTime(latestExit?.recordTime) }}
                  </p>
                </div>
                <div
                  v-if="canViewEntries"
                  class="rounded-lg bg-[var(--el-fill-color-light)] p-3"
                >
                  <p class="text-sm">最近一次进栏</p>
                  <strong class="text-xl">{{
                    countText(entryCount(latestEntry))
                  }}</strong>
                  <span v-if="entryCount(latestEntry) != null">头</span>
                  <p class="mt-1 text-xs text-[var(--el-text-color-secondary)]">
                    {{ dateTime(latestEntry?.recordTime) }}
                  </p>
                </div>
              </div>
              <section
                v-if="canViewStock && trend.length"
                aria-label="存栏变化"
              >
                <h3 class="mb-2 text-base font-semibold">近 30 天存栏变化</h3>
                <p class="text-xs text-[var(--el-text-color-secondary)]">
                  从近 30 天最新 200
                  条盘点单中，取同一盘点范围每日最后一次记录。
                </p>
                <StockTrend :points="trend" />
              </section>
            </div>
          </el-tab-pane>
          <el-tab-pane v-if="canViewStock" label="存栏盘点记录" name="stock">
            <QuantityHistory
              v-if="tab === 'stock'"
              kind="stock"
              :farm-id="record.farmId"
              @detail="showRecord('stock', $event)"
            />
          </el-tab-pane>
          <el-tab-pane v-if="canViewEntries" label="进出栏记录" name="entry">
            <QuantityHistory
              v-if="tab === 'entry'"
              kind="entry"
              :farm-id="record.farmId"
              @detail="showRecord('entry', $event)"
            />
          </el-tab-pane>
        </el-tabs>
      </template>
    </div>
  </el-drawer>

  <el-dialog
    v-model="auditOpen"
    title="人工复核"
    width="min(440px, calc(100vw - 32px))"
    append-to-body
    :close-on-click-modal="false"
    :close-on-press-escape="!auditBusy"
    :show-close="!auditBusy"
  >
    <el-alert
      v-if="auditError"
      :title="auditError"
      type="error"
      :closable="false"
      class="mb-3"
    />
    <el-form
      label-position="top"
      :disabled="auditBusy"
      @submit.prevent="saveAudit"
    >
      <el-form-item label="最终确认数量（头）" required>
        <el-input-number
          v-model="confirmed"
          :min="0"
          :max="2147483647"
          :precision="0"
        />
      </el-form-item>
      <el-form-item label="复核意见">
        <el-input
          v-model="remark"
          type="textarea"
          maxlength="300"
          show-word-limit
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button :disabled="auditBusy" @click="auditOpen = false"
        >取消</el-button
      >
      <el-button type="primary" :loading="auditBusy" @click="saveAudit"
        >提交复核</el-button
      >
    </template>
  </el-dialog>
</template>
