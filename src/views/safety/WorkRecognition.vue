<script setup lang="ts">
import { ref } from "vue";
import { getWorkRecords } from "@/api/bigscreen";
import { auditWork, getWorkDetail } from "@/api/safety";
import { hasPerms } from "@/utils/auth";
import SystemDialog from "@/views/system/components/SystemDialog.vue";
import { dateTime } from "@/views/quantity/format";
import SafetyImage from "./SafetyImage.vue";
import {
  useSafetyDetail,
  useSafetyFarms,
  useSafetyPage,
  workTypes
} from "./useSafetyData";

defineOptions({ name: "WorkRecognition" });

const { farms, farmError, farmName, loadFarms } = useSafetyFarms();
const { draft, page, size, data, loading, error, load, search, reset } =
  useSafetyPage(getWorkRecords);
const detail = useSafetyDetail(getWorkDetail);
const {
  open,
  id,
  record,
  loading: detailLoading,
  error: detailError,
  view
} = detail;
const mode = ref<"table" | "cards">("table");
const auditOpen = ref(false);
const form = ref({ type: 1, remark: "" });
const label = (value?: number) =>
  workTypes.find(item => item.value === value)?.label ?? "—";

function changeType(type?: number) {
  draft.value.type = type;
  void search();
}

function startAudit() {
  if (!record.value) return;
  form.value = {
    type: record.value.auditType ?? record.value.workType,
    remark: ""
  };
  auditOpen.value = true;
}

async function saveAudit() {
  if (id.value == null) return;
  await auditWork(
    id.value,
    form.value.type,
    form.value.remark.trim() || undefined
  );
}

function afterAudit() {
  void load();
  if (open.value && id.value != null) void view(id.value);
}
</script>

<template>
  <main class="p-4 md:p-6">
    <el-card shadow="never">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="text-xl font-semibold">作业监管识别</h1>
          <el-radio-group v-model="mode" aria-label="展示方式">
            <el-radio-button value="table">列表</el-radio-button>
            <el-radio-button value="cards">图片卡片</el-radio-button>
          </el-radio-group>
        </div>
      </template>
      <el-form inline @submit.prevent="search">
        <el-form-item label="类型">
          <div class="flex flex-wrap gap-1.5">
            <el-button
              :type="draft.type == null ? 'primary' : 'default'"
              @click="changeType()"
              >全部</el-button
            >
            <el-button
              v-for="item in workTypes"
              :key="item.value"
              :type="draft.type === item.value ? 'primary' : 'default'"
              class="ml-0!"
              @click="changeType(item.value)"
              >{{ item.label }}</el-button
            >
          </div>
        </el-form-item>
        <el-form-item label="时间">
          <el-date-picker
            v-model="draft.dates"
            type="daterange"
            value-format="YYYY-MM-DD"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="max-w-[calc(100vw-95px)]!"
          />
        </el-form-item>
        <el-form-item v-if="farms.length" label="养殖场">
          <el-select
            v-model="draft.farmId"
            filterable
            clearable
            placeholder="全部"
            class="w-48!"
          >
            <el-option
              v-for="farm in farms"
              :key="farm.id"
              :label="farm.farmName"
              :value="farm.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select
            v-model="draft.status"
            clearable
            placeholder="全部"
            class="w-28!"
          >
            <el-option label="未审核" :value="0" />
            <el-option label="已审核" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary">查询</el-button>
          <el-button @click="reset">重置</el-button>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="farmError"
        :title="farmError"
        type="warning"
        :closable="false"
        class="mb-3"
      >
        <el-button link type="primary" @click="loadFarms"
          >重新加载养殖场</el-button
        >
      </el-alert>
      <el-alert
        v-if="error"
        :title="error"
        type="error"
        :closable="false"
        class="mb-3"
      >
        <el-button link type="primary" @click="load">重新加载记录</el-button>
      </el-alert>

      <el-table
        v-if="mode === 'table'"
        v-loading="loading"
        :data="data?.records ?? []"
        row-key="id"
        empty-text="暂无作业识别记录"
      >
        <el-table-column
          label="序号"
          type="index"
          :index="(index: number) => (page - 1) * size + index + 1"
          width="65"
        />
        <el-table-column label="养殖场" min-width="150">
          <template #default="{ row }">{{ farmName(row.farmId) }}</template>
        </el-table-column>
        <el-table-column label="点位" prop="penName" min-width="130">
          <template #default="{ row }">{{ row.penName || "—" }}</template>
        </el-table-column>
        <el-table-column label="作业类型" min-width="145">
          <template #default="{ row }">{{
            label(row.auditType ?? row.workType)
          }}</template>
        </el-table-column>
        <el-table-column label="图片" width="105">
          <template #default="{ row }"
            ><SafetyImage :url="row.imageUrl"
          /></template>
        </el-table-column>
        <el-table-column label="状态" min-width="100">
          <template #default="{ row }"
            ><el-tag :type="row.auditStatus === 1 ? 'success' : 'info'">{{
              row.auditStatus === 1 ? "已审核" : "未审核"
            }}</el-tag></template
          >
        </el-table-column>
        <el-table-column label="时间" min-width="175">
          <template #default="{ row }">{{ dateTime(row.recordTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }"
            ><el-button link type="primary" @click="view(row.id)"
              >详情</el-button
            ></template
          >
        </el-table-column>
      </el-table>

      <div
        v-else
        v-loading="loading"
        class="grid min-h-24 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <article
          v-for="row in data?.records ?? []"
          :key="row.id"
          class="grid gap-2 rounded-lg border border-[var(--el-border-color-lighter)] p-3"
        >
          <div
            class="grid min-h-24 place-items-center rounded bg-[var(--el-fill-color-light)]"
          >
            <SafetyImage :url="row.imageUrl" :compact="false" />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="text-sm font-semibold">
              {{ label(row.auditType ?? row.workType) }}
            </h2>
            <el-tag :type="row.auditStatus === 1 ? 'success' : 'info'">{{
              row.auditStatus === 1 ? "已审核" : "未审核"
            }}</el-tag>
          </div>
          <p class="text-xs text-[var(--el-text-color-secondary)]">
            {{ farmName(row.farmId) }} · {{ row.penName || "未标注点位" }}
          </p>
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs text-[var(--el-text-color-secondary)]">
              {{ dateTime(row.recordTime) }}
            </p>
            <el-button link type="primary" @click="view(row.id)"
              >详情</el-button
            >
          </div>
        </article>
        <p
          v-if="!loading && !data?.records.length"
          class="col-span-full py-10 text-center text-sm text-[var(--el-text-color-secondary)]"
        >
          暂无作业识别记录
        </p>
      </div>

      <div class="mt-4 overflow-x-auto">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :page-sizes="[10, 20, 50, 100]"
          :total="data?.total ?? 0"
          layout="total, sizes, prev, pager, next"
          @current-change="load"
          @size-change="
            page = 1;
            load();
          "
        />
      </div>
    </el-card>

    <el-drawer
      v-model="open"
      title="作业识别详情"
      size="min(660px, 100vw)"
      append-to-body
      destroy-on-close
    >
      <div v-loading="detailLoading" class="min-h-24">
        <el-alert
          v-if="detailError"
          :title="detailError"
          type="error"
          :closable="false"
        >
          <el-button link type="primary" @click="view(id)">重试</el-button>
        </el-alert>
        <el-descriptions v-if="record" :column="2" border>
          <el-descriptions-item label="养殖场">{{
            farmName(record.farmId)
          }}</el-descriptions-item>
          <el-descriptions-item label="点位">{{
            record.penName || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="AI 作业类型">{{
            label(record.workType)
          }}</el-descriptions-item>
          <el-descriptions-item label="审核后类型">{{
            label(record.auditType)
          }}</el-descriptions-item>
          <el-descriptions-item label="识别时间">{{
            dateTime(record.recordTime)
          }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{
            record.auditStatus === 1 ? "已审核" : "未审核"
          }}</el-descriptions-item>
          <el-descriptions-item label="审核人">{{
            record.auditUserName || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="审核时间">{{
            dateTime(record.auditTime)
          }}</el-descriptions-item>
          <el-descriptions-item
            v-if="record.auditRemark"
            label="审核意见"
            :span="2"
            >{{ record.auditRemark }}</el-descriptions-item
          >
          <el-descriptions-item label="现场图片" :span="2"
            ><SafetyImage :url="record.imageUrl" :compact="false"
          /></el-descriptions-item>
        </el-descriptions>
      </div>
      <template #footer>
        <el-button
          v-if="record?.auditStatus === 0 && hasPerms('monitor:work:audit')"
          type="primary"
          @click="startAudit"
          >审核作业</el-button
        >
      </template>
    </el-drawer>

    <SystemDialog
      v-model="auditOpen"
      append-to-body
      title="审核作业"
      :form="form"
      :save="saveAudit"
      @saved="afterAudit"
    >
      <el-form-item
        label="确认作业类型"
        prop="type"
        :rules="{ required: true, message: '请选择作业类型' }"
      >
        <el-select v-model="form.type"
          ><el-option v-for="item in workTypes" :key="item.value" v-bind="item"
        /></el-select>
      </el-form-item>
      <el-form-item label="审核意见"
        ><el-input v-model="form.remark" type="textarea" maxlength="300"
      /></el-form-item>
    </SystemDialog>
  </main>
</template>
