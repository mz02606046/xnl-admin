<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from "vue";
import ReportIcon from "~icons/ri/file-chart-line";
import { type EnvReport, getEnvReport, getEnvReports } from "@/api/environment";
import { getApiErrorMessage } from "@/api/result";
import { mediaLink } from "@/views/quantity/format";
import { useSafetyDetail } from "@/views/safety/useSafetyData";
import { fetchMonitoringPages, recentDates } from "./monitoring";

defineOptions({ name: "EnvironmentReports" });

const labels = ["周报", "月报", "季报"];
const type = ref<number>();
const dates = ref<[string, string] | null>(recentDates(90));
const keyword = ref("");
const data = shallowRef<EnvReport[]>([]);
const page = ref(1);
const size = 9;
const loading = ref(false);
const error = ref("");
const {
  open,
  record,
  id,
  loading: detailLoading,
  error: detailError,
  view
} = useSafetyDetail(getEnvReport);
let requestId = 0;

const visibleReports = computed(() =>
  data.value.slice((page.value - 1) * size, page.value * size)
);
const reportType = (type: number) => labels[type - 1] ?? "报告";

async function load() {
  const current = ++requestId;
  const range = dates.value;
  const query = {
    reportType: type.value,
    keyword: keyword.value.trim() || undefined
  };
  const active = () => current === requestId;
  loading.value = true;
  error.value = "";
  page.value = 1;
  try {
    const records = await fetchMonitoringPages(
      (pageNum, pageSize) => getEnvReports({ ...query, pageNum, pageSize }),
      active
    );
    if (active())
      data.value = range
        ? records.filter(
            item =>
              item.periodEnd &&
              item.periodEnd >= range[0] &&
              item.periodEnd <= range[1]
          )
        : records;
  } catch (cause) {
    if (!active()) return;
    data.value = [];
    error.value = getApiErrorMessage(cause, "台账加载失败");
  } finally {
    if (active()) loading.value = false;
  }
}

function changeType(value?: number) {
  type.value = value;
  void load();
}

function reset() {
  keyword.value = "";
  dates.value = recentDates(90);
  changeType();
}

onMounted(load);
onUnmounted(() => {
  requestId++;
});
</script>

<template>
  <main class="grid min-w-0 gap-3 p-4 md:p-6">
    <el-card shadow="never">
      <template #header
        ><h1 class="text-xl font-semibold">环保电子台账</h1></template
      >
      <el-form inline @submit.prevent="load">
        <el-form-item label="类型">
          <div class="flex flex-wrap gap-1.5">
            <el-button
              :type="type == null ? 'primary' : 'default'"
              @click="changeType()"
              >全部</el-button
            >
            <el-button
              v-for="(label, index) in labels"
              :key="label"
              :type="type === index + 1 ? 'primary' : 'default'"
              class="ml-0!"
              @click="changeType(index + 1)"
              >{{ label }}</el-button
            >
          </div>
        </el-form-item>
        <el-form-item label="期末日期">
          <el-date-picker
            v-model="dates"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="max-w-[calc(100vw-95px)]!"
          />
        </el-form-item>
        <el-form-item label="名称"
          ><el-input v-model="keyword" clearable placeholder="输入报告名称"
        /></el-form-item>
        <el-form-item
          ><el-button native-type="submit" type="primary">搜索</el-button
          ><el-button @click="reset">重置</el-button></el-form-item
        >
      </el-form>
      <el-alert
        v-if="error"
        :title="error"
        :closable="false"
        type="error"
        class="mb-3"
        ><el-button link type="primary" @click="load">重试</el-button></el-alert
      >
      <div
        v-loading="loading"
        class="grid min-h-28 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        <article
          v-for="item in visibleReports"
          :key="item.id"
          class="flex min-w-0 gap-4 rounded-lg border border-[var(--el-border-color-lighter)] p-4"
        >
          <div
            class="grid w-16 shrink-0 place-items-center rounded-lg bg-[var(--el-color-primary-light-9)] text-[var(--el-color-primary)] sm:w-20"
            aria-hidden="true"
          >
            <ReportIcon class="text-4xl" />
          </div>
          <div class="grid min-w-0 flex-1 content-between gap-3">
            <div>
              <el-tag type="success" size="small">{{
                reportType(item.reportType)
              }}</el-tag>
              <button type="button" class="report-title" @click="view(item.id)">
                {{ item.reportName }}
              </button>
              <p class="mt-1 text-xs text-[var(--el-text-color-secondary)]">
                {{ item.periodEnd || "期末日期未填写" }}
              </p>
            </div>
            <div class="flex justify-end">
              <el-link
                v-if="mediaLink(item.fileUrl)"
                :href="mediaLink(item.fileUrl)"
                target="_blank"
                rel="noopener noreferrer"
                download
                type="primary"
                >下载</el-link
              >
              <span v-else class="text-xs text-[var(--el-text-color-secondary)]"
                >无附件</span
              >
            </div>
          </div>
        </article>
        <p
          v-if="!loading && !error && !visibleReports.length"
          class="col-span-full py-12 text-center text-sm text-[var(--el-text-color-secondary)]"
        >
          暂无符合条件的台账
        </p>
      </div>
      <el-pagination
        v-if="data.length"
        v-model:current-page="page"
        :page-size="size"
        :total="data.length"
        layout="total, prev, pager, next"
        class="mt-4 overflow-x-auto"
      />
    </el-card>
    <el-drawer
      v-model="open"
      title="报告详情"
      size="min(660px, 100vw)"
      append-to-body
      destroy-on-close
    >
      <div v-loading="detailLoading" class="min-h-24">
        <el-alert
          v-if="detailError"
          :title="detailError"
          :closable="false"
          type="error"
          ><el-button link type="primary" @click="view(id)"
            >重试</el-button
          ></el-alert
        >
        <article v-if="record">
          <el-tag type="success">{{ reportType(record.reportType) }}</el-tag>
          <h2 class="mt-2 text-lg font-semibold">{{ record.reportName }}</h2>
          <p class="mt-1 text-sm text-[var(--el-text-color-secondary)]">
            {{ record.periodStart || "—" }} 至 {{ record.periodEnd || "—" }}
          </p>
          <p class="mt-4 text-sm whitespace-pre-wrap">
            {{ record.content || "暂无报告摘要" }}
          </p>
          <el-link
            v-if="mediaLink(record.fileUrl)"
            :href="mediaLink(record.fileUrl)"
            target="_blank"
            rel="noopener noreferrer"
            download
            type="primary"
            class="mt-4"
            >下载附件</el-link
          >
        </article>
      </div>
    </el-drawer>
  </main>
</template>

<style scoped>
.report-title {
  display: block;
  max-width: 100%;
  padding: 2px 0;
  margin-top: 4px;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--el-color-primary-dark-2);
  text-align: start;
  overflow-wrap: anywhere;
  appearance: none;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 2px;
}

.report-title:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.report-title:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 3px;
}
</style>
