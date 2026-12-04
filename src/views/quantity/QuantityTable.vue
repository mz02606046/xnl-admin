<script setup lang="ts">
import type {
  BizEntryExitRecord,
  BizFarm,
  BizStockRecord
} from "@/api/bigscreen";
import { countText, dateTime, ratioText, scaleText } from "./format";

defineProps<{
  kind: "entry" | "stock";
  rows: (BizEntryExitRecord | BizStockRecord)[];
  loading: boolean;
  farms?: ReadonlyMap<number, BizFarm>;
}>();
defineEmits<{ detail: [id: number] }>();
</script>

<template>
  <el-table v-loading="loading" :data="rows" row-key="id" empty-text="暂无记录">
    <el-table-column
      label="单号"
      prop="recordNo"
      min-width="155"
      show-overflow-tooltip
    />
    <el-table-column
      v-if="farms"
      label="养殖场"
      min-width="160"
      show-overflow-tooltip
    >
      <template #default="{ row }">
        {{ farms.get(row.farmId)?.farmName ?? `养殖场 #${row.farmId}` }}
      </template>
    </el-table-column>
    <el-table-column
      v-if="farms"
      label="养殖场地址"
      min-width="160"
      show-overflow-tooltip
    >
      <template #default="{ row }">{{
        farms.get(row.farmId)?.address || "—"
      }}</template>
    </el-table-column>
    <el-table-column v-if="farms" label="规模" min-width="100">
      <template #default="{ row }">{{
        scaleText(farms.get(row.farmId)?.scaleType)
      }}</template>
    </el-table-column>
    <el-table-column
      :label="kind === 'stock' ? '盘点时间' : '识别时间'"
      min-width="165"
    >
      <template #default="{ row }">{{ dateTime(row.recordTime) }}</template>
    </el-table-column>
    <el-table-column
      v-if="kind === 'entry'"
      label="栏舍 / 赶猪台"
      min-width="125"
    >
      <template #default="{ row }">{{ row.penName || "—" }}</template>
    </el-table-column>
    <el-table-column v-if="kind === 'entry'" label="类型" min-width="85">
      <template #default="{ row }">
        <el-tag
          v-if="row.recordType === 1 || row.recordType === 2"
          :type="row.recordType === 1 ? 'success' : 'warning'"
        >
          {{ row.recordType === 1 ? "进栏" : "出栏" }}
        </el-tag>
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column
      v-else
      label="盘点范围"
      min-width="120"
      show-overflow-tooltip
    >
      <template #default="{ row }">{{
        row.scopeDesc ||
        (row.scopeType === 1 ? "全场" : row.scopeType === 2 ? "栏舍" : "—")
      }}</template>
    </el-table-column>
    <el-table-column label="AI 识别（头）" min-width="115" align="right">
      <template #default="{ row }">{{
        countText(kind === "entry" ? row.aiCount : row.totalAiCount)
      }}</template>
    </el-table-column>
    <el-table-column label="最终确认（头）" min-width="125" align="right">
      <template #default="{ row }">{{
        countText(kind === "entry" ? row.finalCount : row.totalFinalCount)
      }}</template>
    </el-table-column>
    <el-table-column
      v-if="kind === 'stock'"
      label="环比"
      min-width="95"
      align="right"
    >
      <template #default="{ row }">{{ ratioText(row.ratio) }}</template>
    </el-table-column>
    <el-table-column label="复核状态" min-width="100">
      <template #default="{ row }">
        <el-tag :type="row.checkStatus === 1 ? 'success' : 'info'">
          {{
            row.checkStatus === 1
              ? "已复核"
              : row.checkStatus === 0
                ? "待复核"
                : "—"
          }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column label="操作" width="85" fixed="right">
      <template #default="{ row }">
        <el-button link type="primary" @click="$emit('detail', row.id)"
          >查看</el-button
        >
      </template>
    </el-table-column>
  </el-table>
</template>
