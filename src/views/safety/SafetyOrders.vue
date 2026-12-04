<script setup lang="ts">
import { onMounted, ref, shallowRef, watch } from "vue";
import { getWorkOrders } from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import {
  createSafetyOrder,
  deleteSafetyOrder,
  getFarmPens,
  getWorkOrderDetail,
  handleSafetyOrder,
  uploadSafetyImage
} from "@/api/safety";
import { type SystemUser, getUserPage } from "@/api/system";
import { hasPerms } from "@/utils/auth";
import { countText, dateTime, dateWindow } from "@/views/quantity/format";
import SystemDialog from "@/views/system/components/SystemDialog.vue";
import { confirmSystemChange } from "@/views/system/useSystemList";
import SafetyImage from "./SafetyImage.vue";
import SafetyImageField from "./SafetyImageField.vue";
import {
  orderStatuses,
  useSafetyDetail,
  useSafetyFarms,
  useSafetyPage
} from "./useSafetyData";

defineOptions({ name: "SafetyOrders" });

const { farms, farmError, farmName, loadFarms } = useSafetyFarms();
const {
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
} = useSafetyPage(query => getWorkOrders({ ...query, type: 1 }));
const detail = useSafetyDetail(getWorkOrderDetail);
const {
  open,
  id,
  record,
  loading: detailLoading,
  error: detailError,
  view
} = detail;
const createOpen = ref(false);
const handleOpen = ref(false);
const createForm = ref(emptyForm());
const handleForm = ref({ handleResult: "" });
const createImage = shallowRef<File>();
const resultImage = shallowRef<File>();
const uploaded = new WeakMap<File, string>();
const pens = shallowRef<{ id: number; penName: string }[]>([]);
const pensLoading = ref(false);
const pensError = ref("");
const handlers = shallowRef<SystemUser[]>([]);
const handlersLoading = ref(false);
const handlersError = ref("");
const stats = shallowRef<(number | undefined)[]>([]);
const statsLoading = ref(false);
const statsError = ref("");
const status = (value: number) =>
  orderStatuses.find(item => item.value === value);
const statTitles = ["今日创建", ...orderStatuses.map(item => item.label)];
let statsRequest = 0;
let pensRequest = 0;
let handlersRequest = 0;

function emptyForm(farmId?: number) {
  return {
    farmId,
    penId: undefined as number | undefined,
    handlerId: undefined as number | undefined,
    problemDesc: "",
    handleLimit: 10,
    remark: ""
  };
}

async function loadStats() {
  const current = ++statsRequest;
  const farmId = filters.value.farmId;
  const base = { farmId, type: 1, pageSize: 1 };
  statsLoading.value = true;
  statsError.value = "";
  stats.value = [];
  const results = await Promise.allSettled([
    getWorkOrders({ ...base, ...dateWindow(1) }),
    ...orderStatuses.map(item => getWorkOrders({ ...base, status: item.value }))
  ]);
  if (current !== statsRequest) return;
  stats.value = results.map(result =>
    result.status === "fulfilled" ? result.value.total : undefined
  );
  if (results.some(result => result.status === "rejected"))
    statsError.value = "部分工单统计加载失败";
  statsLoading.value = false;
}

function filterStatus(value?: number) {
  draft.value.status = value;
  void search();
}

function startCreate() {
  createForm.value = emptyForm(filters.value.farmId);
  createImage.value = undefined;
  handlers.value = [];
  createOpen.value = true;
  if (hasPerms("system:user:query")) void loadHandlers("");
}

function startHandle() {
  handleForm.value = { handleResult: "" };
  resultImage.value = undefined;
  handleOpen.value = true;
}

async function loadPens() {
  const current = ++pensRequest;
  pens.value = [];
  pensError.value = "";
  pensLoading.value = false;
  const farmId = createForm.value.farmId;
  if (!createOpen.value || !farmId || !hasPerms("farm:farm:query")) return;
  pensLoading.value = true;
  try {
    const result = await getFarmPens(farmId);
    if (current === pensRequest) pens.value = result;
  } catch (cause) {
    if (current === pensRequest)
      pensError.value = getApiErrorMessage(cause, "栏舍加载失败");
  } finally {
    if (current === pensRequest) pensLoading.value = false;
  }
}

async function loadHandlers(keyword: string) {
  const current = ++handlersRequest;
  handlersLoading.value = true;
  handlersError.value = "";
  try {
    const response = await getUserPage({
      pageNum: 1,
      pageSize: 20,
      status: 1,
      keyword: keyword.trim() || undefined
    });
    if (current !== handlersRequest) return;
    const selected = handlers.value.find(
      item => item.id === createForm.value.handlerId
    );
    handlers.value =
      selected && !response.records.some(item => item.id === selected.id)
        ? [selected, ...response.records]
        : response.records;
  } catch (cause) {
    if (current === handlersRequest)
      handlersError.value = getApiErrorMessage(cause, "处理人员查询失败");
  } finally {
    if (current === handlersRequest) handlersLoading.value = false;
  }
}

async function upload(file?: File) {
  if (!file) return undefined;
  const existing = uploaded.get(file);
  if (existing) return existing;
  const url = await uploadSafetyImage(file);
  uploaded.set(file, url);
  return url;
}

async function saveCreate() {
  const form = { ...createForm.value };
  if (!form.farmId || !Number.isInteger(form.farmId))
    throw new Error("请选择有效养殖场");
  if (
    !form.handleLimit ||
    !Number.isInteger(form.handleLimit) ||
    form.handleLimit > 1440
  ) {
    throw new Error("处理时限须为 1–1440 分钟");
  }
  await createSafetyOrder({
    farmId: form.farmId,
    penId: form.penId,
    handlerId: form.handlerId,
    problemDesc: form.problemDesc.trim(),
    handleLimit: form.handleLimit,
    remark: form.remark.trim() || undefined,
    imageUrl: await upload(createImage.value)
  });
}

async function saveHandle() {
  const orderId = id.value;
  if (orderId == null) return;
  const handleResult = handleForm.value.handleResult.trim();
  await handleSafetyOrder(orderId, {
    handleResult,
    handleImage: await upload(resultImage.value)
  });
}

function reload() {
  void loadStats();
  return load();
}

function afterHandle() {
  void reload();
  if (open.value && id.value != null) void view(id.value);
}

function removeOrder() {
  if (!record.value) return;
  const target = record.value;
  return confirmSystemChange(
    `确定删除工单「${target.orderNo}」？`,
    () => deleteSafetyOrder(target.id),
    () => {
      open.value = false;
      if (data.value?.records.length === 1 && page.value > 1) page.value--;
      return reload();
    }
  );
}

watch(
  () => createForm.value.farmId,
  () => {
    createForm.value.penId = undefined;
    void loadPens();
  }
);
watch(createOpen, () => {
  void loadPens();
});
watch(() => filters.value.farmId, loadStats);
onMounted(loadStats);
</script>

<template>
  <main class="grid min-w-0 gap-4 p-4 md:p-6">
    <h1 class="text-xl font-semibold">安全隐患工单</h1>
    <section
      v-loading="statsLoading"
      aria-label="安全隐患工单统计"
      class="grid grid-cols-2 gap-3 lg:grid-cols-5"
    >
      <article
        v-for="(title, index) in statTitles"
        :key="title"
        class="rounded-lg border border-[var(--el-border-color-lighter)] bg-[var(--el-bg-color-overlay)] px-4 py-3"
      >
        <h2 class="text-sm text-[var(--el-text-color-secondary)]">
          {{ title }}
        </h2>
        <p class="mt-1 flex items-baseline gap-1">
          <strong class="text-2xl font-semibold tabular-nums">{{
            countText(stats[index])
          }}</strong
          ><span v-if="stats[index] != null" class="text-sm">单</span>
        </p>
      </article>
    </section>
    <el-alert
      v-if="statsError"
      :title="statsError"
      type="warning"
      :closable="false"
    >
      <el-button link type="primary" @click="loadStats">重新加载统计</el-button>
    </el-alert>

    <el-card shadow="never">
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-base font-semibold">安全隐患工单列表</h2>
          <el-button
            v-if="hasPerms('monitor:workOrder:add')"
            type="primary"
            @click="startCreate"
            >创建工单</el-button
          >
        </div>
      </template>
      <el-form inline @submit.prevent="search">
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
            clearable
            filterable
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
        <el-form-item label="关键词">
          <el-input
            v-model="draft.keyword"
            clearable
            maxlength="64"
            placeholder="工单号、点位或问题描述"
          />
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary">查询</el-button>
          <el-button @click="reset">重置</el-button>
        </el-form-item>
      </el-form>
      <div
        class="mb-3 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="工单状态筛选"
      >
        <span class="mr-2 text-sm">状态</span>
        <el-button
          :type="draft.status == null ? 'primary' : 'default'"
          @click="filterStatus()"
          >全部</el-button
        >
        <el-button
          v-for="item in orderStatuses"
          :key="item.value"
          :type="draft.status === item.value ? 'primary' : 'default'"
          class="ml-0!"
          @click="filterStatus(item.value)"
          >{{ item.label }}</el-button
        >
      </div>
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
        v-loading="loading"
        :data="data?.records ?? []"
        row-key="id"
        empty-text="暂无安全隐患工单"
      >
        <el-table-column
          label="序号"
          type="index"
          :index="(index: number) => (page - 1) * size + index + 1"
          width="65"
        />
        <el-table-column label="隐患类型" min-width="100"
          ><template #default>安全隐患</template></el-table-column
        >
        <el-table-column label="养殖场" min-width="130"
          ><template #default="{ row }">{{
            farmName(row.farmId)
          }}</template></el-table-column
        >
        <el-table-column label="图片" width="90"
          ><template #default="{ row }"
            ><SafetyImage :url="row.imageUrl" /></template
        ></el-table-column>
        <el-table-column
          label="问题描述"
          prop="problemDesc"
          min-width="180"
          show-overflow-tooltip
        />
        <el-table-column label="开始时间" min-width="165"
          ><template #default="{ row }">{{
            dateTime(row.startTime)
          }}</template></el-table-column
        >
        <el-table-column label="处理人员" min-width="100"
          ><template #default="{ row }">{{
            row.handlerName || "—"
          }}</template></el-table-column
        >
        <el-table-column label="完成时限" min-width="165"
          ><template #default="{ row }">{{
            dateTime(row.deadline)
          }}</template></el-table-column
        >
        <el-table-column label="结束时间" min-width="165"
          ><template #default="{ row }">{{
            dateTime(row.endTime)
          }}</template></el-table-column
        >
        <el-table-column label="状态" min-width="100">
          <template #default="{ row }"
            ><el-tag :type="status(row.status)?.tag">{{
              status(row.status)?.label ?? "—"
            }}</el-tag></template
          >
        </el-table-column>
        <el-table-column label="处理图片" width="90"
          ><template #default="{ row }"
            ><SafetyImage :url="row.handleImage" label="处理图片" /></template
        ></el-table-column>
        <el-table-column label="处理回复" min-width="150" show-overflow-tooltip
          ><template #default="{ row }">{{
            row.handleResult || "—"
          }}</template></el-table-column
        >
        <el-table-column label="操作" width="75" fixed="right"
          ><template #default="{ row }"
            ><el-button link type="primary" @click="view(row.id)"
              >详情</el-button
            ></template
          ></el-table-column
        >
      </el-table>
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
      title="安全隐患工单详情"
      size="min(760px, 100vw)"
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
        <el-descriptions v-if="record" :column="2" border>
          <el-descriptions-item label="工单号">{{
            record.orderNo
          }}</el-descriptions-item>
          <el-descriptions-item label="状态"
            ><el-tag :type="status(record.status)?.tag">{{
              status(record.status)?.label ?? "—"
            }}</el-tag></el-descriptions-item
          >
          <el-descriptions-item label="养殖场">{{
            farmName(record.farmId)
          }}</el-descriptions-item>
          <el-descriptions-item label="点位">{{
            record.penName || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理人员">{{
            record.handlerName || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理时限">{{
            record.handleLimit == null ? "—" : `${record.handleLimit} 分钟`
          }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{
            dateTime(record.startTime)
          }}</el-descriptions-item>
          <el-descriptions-item label="完成时限">{{
            dateTime(record.deadline)
          }}</el-descriptions-item>
          <el-descriptions-item label="结束时间">{{
            dateTime(record.endTime)
          }}</el-descriptions-item>
          <el-descriptions-item label="问题描述" :span="2">{{
            record.problemDesc
          }}</el-descriptions-item>
          <el-descriptions-item label="现场图片" :span="2"
            ><SafetyImage :url="record.imageUrl" :compact="false"
          /></el-descriptions-item>
          <el-descriptions-item label="处理回复" :span="2">{{
            record.handleResult || "—"
          }}</el-descriptions-item>
          <el-descriptions-item label="处理图片" :span="2"
            ><SafetyImage
              :url="record.handleImage"
              label="处理图片"
              :compact="false"
          /></el-descriptions-item>
          <el-descriptions-item v-if="record.remark" label="备注" :span="2">{{
            record.remark
          }}</el-descriptions-item>
        </el-descriptions>
      </div>
      <template #footer>
        <el-button
          v-if="record && hasPerms('monitor:workOrder:delete')"
          type="danger"
          plain
          @click="removeOrder"
          >删除工单</el-button
        >
        <el-button
          v-if="
            record &&
            [1, 3].includes(record.status) &&
            hasPerms('monitor:workOrder:handle')
          "
          type="primary"
          @click="startHandle"
          >处置工单</el-button
        >
      </template>
    </el-drawer>

    <SystemDialog
      v-model="createOpen"
      append-to-body
      title="创建安全隐患工单"
      :form="createForm"
      :save="saveCreate"
      @saved="reload"
    >
      <div class="grid gap-x-4 sm:grid-cols-2">
        <el-form-item
          label="养殖场"
          prop="farmId"
          :rules="{ required: true, message: '请选择养殖场' }"
        >
          <el-select v-if="farms.length" v-model="createForm.farmId" filterable>
            <el-option
              v-for="farm in farms"
              :key="farm.id"
              :label="farm.farmName"
              :value="farm.id"
            />
          </el-select>
          <el-input-number
            v-else
            v-model="createForm.farmId"
            :min="1"
            :precision="0"
            placeholder="输入养殖场 ID"
          />
        </el-form-item>
        <el-form-item
          v-if="hasPerms('farm:farm:query')"
          label="栏舍 / 点位"
          :error="pensError"
        >
          <el-select
            v-model="createForm.penId"
            clearable
            filterable
            :loading="pensLoading"
            :disabled="!createForm.farmId"
            placeholder="选填"
          >
            <el-option
              v-for="pen in pens"
              :key="pen.id"
              :label="pen.penName"
              :value="pen.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item
          v-if="hasPerms('system:user:query')"
          label="处理人员"
          :error="handlersError"
        >
          <el-select
            v-model="createForm.handlerId"
            filterable
            remote
            clearable
            :remote-method="loadHandlers"
            :loading="handlersLoading"
            placeholder="默认当前账号"
          >
            <el-option
              v-for="handler in handlers"
              :key="handler.id"
              :value="handler.id"
              :label="`${handler.userName}（${handler.loginName}）`"
            />
          </el-select>
        </el-form-item>
        <el-form-item
          label="处理时限（分钟）"
          prop="handleLimit"
          :rules="{ required: true, message: '请输入处理时限' }"
        >
          <el-input-number
            v-model="createForm.handleLimit"
            :min="1"
            :max="1440"
            :precision="0"
          />
        </el-form-item>
      </div>
      <el-form-item
        label="问题描述"
        prop="problemDesc"
        :rules="{ required: true, whitespace: true, message: '请输入问题描述' }"
      >
        <el-input
          v-model="createForm.problemDesc"
          type="textarea"
          maxlength="300"
          show-word-limit
        />
      </el-form-item>
      <el-form-item label="现场图片"
        ><SafetyImageField v-if="createOpen" v-model="createImage"
      /></el-form-item>
      <el-form-item label="备注"
        ><el-input v-model="createForm.remark" type="textarea" maxlength="500"
      /></el-form-item>
    </SystemDialog>

    <SystemDialog
      v-model="handleOpen"
      append-to-body
      title="处置安全隐患工单"
      :form="handleForm"
      :save="saveHandle"
      @saved="afterHandle"
    >
      <el-form-item
        label="处理回复"
        prop="handleResult"
        :rules="{ required: true, whitespace: true, message: '请输入处理结果' }"
      >
        <el-input
          v-model="handleForm.handleResult"
          type="textarea"
          maxlength="500"
          show-word-limit
        />
      </el-form-item>
      <el-form-item label="处理图片"
        ><SafetyImageField v-if="handleOpen" v-model="resultImage"
      /></el-form-item>
    </SystemDialog>
  </main>
</template>
