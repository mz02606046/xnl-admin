<script setup lang="ts">
import { ref } from "vue";
import type { BizAlert } from "@/api/bigscreen";
import { getAlerts } from "@/api/bigscreen";
import {
  getEnvironmentAlert,
  handleEnvironmentAlert,
  verifyEnvironmentAlert
} from "@/api/environment";
import { hasPerms } from "@/utils/auth";
import { dateTime } from "@/views/quantity/format";
import {
  useSafetyDetail,
  useSafetyFarms,
  useSafetyPage
} from "@/views/safety/useSafetyData";
import SystemDialog from "@/views/system/components/SystemDialog.vue";
import { recentDates } from "./monitoring";

defineOptions({ name: "EnvironmentAlerts" });

const alertTypes = [
  "猪舍温度偏高",
  "猪舍温度偏低",
  "猪舍湿度偏高",
  "猪舍湿度偏低",
  "氨气浓度超标",
  "硫化氢浓度超标",
  "污水池液位预警",
  "集污池容量预警",
  "疑似偷排",
  "日排放量超标",
  "存栏数据未上报",
  "存栏异常波动",
  "进出栏数据不平衡"
].map((label, index) => ({ label, value: index + 1 }));
const levels = ["高", "中", "低"];
const statuses = ["未处理", "已处理", "已确认"];
const verification = ["待核实", "有效", "误报"];
const tags = ["warning", "success", "info"] as const;

const { farms, farmError, farmName, loadFarms } = useSafetyFarms();
const { draft, page, size, data, loading, error, load, search } = useSafetyPage(
  getAlerts,
  { dates: recentDates(30) }
);
const {
  open,
  record,
  id,
  loading: detailLoading,
  error: detailError,
  view
} = useSafetyDetail(getEnvironmentAlert);
const actionOpen = ref(false);
const actionTarget = ref<BizAlert>();
const action = ref<"handle" | "verify">("handle");
const form = ref({
  handleResult: "",
  handleReply: "",
  verifyStatus: 1,
  verifyRemark: ""
});
const typeName = (code: number) =>
  alertTypes.find(option => option.value === code)?.label ?? `类型 ${code}`;

function reset() {
  draft.value = { dates: recentDates(30) };
  return search();
}

function start(row: BizAlert, mode: "handle" | "verify") {
  actionTarget.value = row;
  action.value = mode;
  form.value = {
    handleResult: "",
    handleReply: "",
    verifyStatus: 1,
    verifyRemark: ""
  };
  actionOpen.value = true;
}

async function save() {
  const alert = actionTarget.value;
  if (!alert) return;
  if (action.value === "handle") {
    await handleEnvironmentAlert(alert.id, {
      handleResult: form.value.handleResult.trim(),
      handleReply: form.value.handleReply.trim() || undefined
    });
  } else {
    await verifyEnvironmentAlert(alert.id, {
      verifyStatus: form.value.verifyStatus,
      verifyRemark: form.value.verifyRemark.trim() || undefined
    });
  }
}

function afterSave() {
  void load();
  if (open.value && id.value != null) void view(id.value);
}
</script>

<template>
  <main class="grid min-w-0 gap-3 p-4 md:p-6">
    <el-card shadow="never">
      <template #header
        ><h1 class="text-xl font-semibold">环境预警</h1></template
      >
      <el-form inline @submit.prevent="search">
        <el-form-item label="预警类型">
          <el-select
            v-model="draft.type"
            filterable
            clearable
            placeholder="全部"
            class="w-44!"
          >
            <el-option
              v-for="item in alertTypes"
              :key="item.value"
              v-bind="item"
            />
          </el-select>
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
            class="w-40!"
          >
            <el-option
              v-for="farm in farms"
              :key="farm.id"
              :label="farm.farmName"
              :value="farm.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="等级">
          <el-select
            v-model="draft.level"
            clearable
            placeholder="全部"
            class="w-24!"
          >
            <el-option
              v-for="(item, index) in levels"
              :key="item"
              :label="item"
              :value="index + 1"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="处理状态">
          <el-select
            v-model="draft.status"
            clearable
            placeholder="全部"
            class="w-28!"
          >
            <el-option
              v-for="(item, index) in statuses"
              :key="item"
              :label="item"
              :value="index"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="有效状态">
          <el-select
            v-model="draft.verifyStatus"
            clearable
            placeholder="全部"
            class="w-28!"
          >
            <el-option
              v-for="(item, index) in verification"
              :key="item"
              :label="item"
              :value="index"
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
        :data="data?.records ?? []"
        stripe
        row-key="id"
        empty-text="暂无预警"
      >
        <el-table-column
          type="index"
          label="序号"
          width="62"
          :index="(n: number) => (page - 1) * size + n + 1"
        />
        <el-table-column label="养殖场" min-width="125"
          ><template #default="{ row }">{{
            row.farmName || farmName(row.farmId)
          }}</template></el-table-column
        >
        <el-table-column label="点位" min-width="110"
          ><template #default="{ row }">{{
            row.penName || "—"
          }}</template></el-table-column
        >
        <el-table-column label="预警类型" min-width="145"
          ><template #default="{ row }"
            ><span class="text-[var(--el-color-danger)]">{{
              typeName(row.alertType)
            }}</span></template
          ></el-table-column
        >
        <el-table-column
          label="预警内容"
          prop="alertContent"
          min-width="210"
          show-overflow-tooltip
        />
        <el-table-column label="等级" width="75"
          ><template #default="{ row }">{{
            levels[row.alertLevel - 1] ?? "—"
          }}</template></el-table-column
        >
        <el-table-column label="责任人" min-width="100"
          ><template #default="{ row }">{{
            row.responsibleName || "—"
          }}</template></el-table-column
        >
        <el-table-column label="预警时间" min-width="165"
          ><template #default="{ row }">{{
            dateTime(row.alertTime)
          }}</template></el-table-column
        >
        <el-table-column label="有效状态" width="100"
          ><template #default="{ row }">{{
            verification[row.verifyStatus] ?? "—"
          }}</template></el-table-column
        >
        <el-table-column label="处理状态" width="100"
          ><template #default="{ row }"
            ><el-tag :type="tags[row.status]">{{
              statuses[row.status] ?? "—"
            }}</el-tag></template
          ></el-table-column
        >
        <el-table-column label="操作" fixed="right" width="150">
          <template #default="{ row }">
            <el-button link type="primary" @click="view(row.id)"
              >详情</el-button
            >
            <el-button
              v-if="row.status === 0 && hasPerms('monitor:alert:handle')"
              link
              type="warning"
              @click="start(row, 'handle')"
              >确认处理</el-button
            >
          </template>
        </el-table-column>
      </el-table>
      <div class="mt-4 overflow-x-auto">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :total="data?.total ?? 0"
          :page-sizes="[10, 20, 50, 100]"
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
      title="环境预警详情"
      size="min(720px, 100vw)"
      append-to-body
      destroy-on-close
    >
      <div v-loading="detailLoading" class="min-h-24">
        <el-alert
          v-if="detailError"
          :title="detailError"
          type="error"
          :closable="false"
          ><el-button link type="primary" @click="view(id)"
            >重试</el-button
          ></el-alert
        >
        <el-descriptions v-if="record" border :column="2">
          <el-descriptions-item label="预警单号">{{
            record.alertNo
          }}</el-descriptions-item>
          <el-descriptions-item label="类型">{{
            typeName(record.alertType)
          }}</el-descriptions-item>
          <el-descriptions-item label="养殖场">{{
            record.farmName || farmName(record.farmId)
          }}</el-descriptions-item>
          <el-descriptions-item label="点位">{{
            record.penName || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="预警时间">{{
            dateTime(record.alertTime)
          }}</el-descriptions-item>
          <el-descriptions-item label="等级">{{
            levels[record.alertLevel - 1] ?? "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="监测值">{{
            record.alertValue == null
              ? "—"
              : `${record.alertValue} ${record.unit ?? ""}`
          }}</el-descriptions-item>
          <el-descriptions-item label="阈值">{{
            record.thresholdValue || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="预警内容" :span="2">{{
            record.alertContent
          }}</el-descriptions-item>
          <el-descriptions-item label="责任人">{{
            record.responsibleName || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理状态">{{
            statuses[record.status] ?? "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理时间">{{
            dateTime(record.handleTime)
          }}</el-descriptions-item>
          <el-descriptions-item label="有效状态">{{
            verification[record.verifyStatus] ?? "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理结果" :span="2">{{
            record.handleResult || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理回复" :span="2">{{
            record.handleReply || "—"
          }}</el-descriptions-item>
          <el-descriptions-item
            v-if="record.verifyRemark"
            label="核实意见"
            :span="2"
            >{{ record.verifyRemark }}</el-descriptions-item
          >
        </el-descriptions>
      </div>
      <template #footer>
        <el-button
          v-if="
            record?.verifyStatus === 0 && hasPerms('monitor:alertVerify:verify')
          "
          @click="start(record, 'verify')"
          >核实预警</el-button
        >
        <el-button
          v-if="record?.status === 0 && hasPerms('monitor:alert:handle')"
          type="primary"
          @click="start(record, 'handle')"
          >确认处理</el-button
        >
      </template>
    </el-drawer>
    <SystemDialog
      v-model="actionOpen"
      append-to-body
      :title="action === 'handle' ? '确认处理' : '核实预警'"
      :form="form"
      :save="save"
      @saved="afterSave"
    >
      <template v-if="action === 'handle'">
        <el-form-item
          label="处理结果"
          prop="handleResult"
          :rules="{
            required: true,
            whitespace: true,
            message: '请填写处理结果'
          }"
          ><el-input
            v-model="form.handleResult"
            type="textarea"
            maxlength="500"
        /></el-form-item>
        <el-form-item label="处理回复"
          ><el-input v-model="form.handleReply" type="textarea" maxlength="300"
        /></el-form-item>
      </template>
      <template v-else>
        <el-form-item label="核实结果"
          ><el-radio-group v-model="form.verifyStatus"
            ><el-radio :value="1">有效</el-radio
            ><el-radio :value="2">误报</el-radio></el-radio-group
          ></el-form-item
        >
        <el-form-item label="核实意见"
          ><el-input
            v-model="form.verifyRemark"
            type="textarea"
            maxlength="300"
        /></el-form-item>
      </template>
    </SystemDialog>
  </main>
</template>
