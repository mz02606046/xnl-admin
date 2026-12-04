<script setup lang="ts">
import { ref, shallowRef, watch } from "vue";
import {
  type BizEntryExitRecord,
  type BizStockRecord,
  type PageResult,
  getEntryExitRecords,
  getStockRecords
} from "@/api/bigscreen";
import { getApiErrorMessage } from "@/api/result";
import QuantityTable from "./QuantityTable.vue";

const props = defineProps<{ kind: "entry" | "stock"; farmId: number }>();
defineEmits<{ detail: [id: number] }>();
const page = ref(1);
const result = shallowRef<PageResult<BizEntryExitRecord | BizStockRecord>>();
const loading = ref(false);
const error = ref("");
let requestId = 0;
async function load() {
  const current = ++requestId;
  const params = { farmId: props.farmId, pageNum: page.value, pageSize: 10 };
  loading.value = true;
  error.value = "";
  try {
    const data = await (props.kind === "stock"
      ? getStockRecords(params)
      : getEntryExitRecords(params));
    if (current === requestId) result.value = data;
  } catch (cause) {
    if (current !== requestId) return;
    result.value = undefined;
    error.value = getApiErrorMessage(cause, "历史记录加载失败");
  } finally {
    if (current === requestId) loading.value = false;
  }
}
watch(
  () => [props.kind, props.farmId],
  () => {
    page.value = 1;
    void load();
  },
  { immediate: true }
);
</script>

<template>
  <el-alert
    v-if="error"
    :title="error"
    type="error"
    :closable="false"
    class="mb-3"
  >
    <el-button link type="primary" @click="load">重试</el-button>
  </el-alert>
  <QuantityTable
    :kind="kind"
    :rows="result?.records ?? []"
    :loading="loading"
    @detail="$emit('detail', $event)"
  />
  <el-pagination
    v-model:current-page="page"
    :total="result?.total ?? 0"
    :page-size="10"
    layout="prev, pager, next, total"
    class="mt-3 overflow-x-auto"
    @current-change="load"
  />
</template>
