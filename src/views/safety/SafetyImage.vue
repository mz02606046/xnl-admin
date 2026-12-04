<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { mediaLink } from "@/views/quantity/format";

const props = withDefaults(
  defineProps<{ url?: string; label?: string; compact?: boolean }>(),
  {
    label: "现场图片",
    compact: true
  }
);
const url = computed(() => mediaLink(props.url));
const failed = ref(false);
watch(url, () => {
  failed.value = false;
});
</script>

<template>
  <el-image
    v-if="url && !failed"
    :src="url"
    :alt="label"
    :preview-src-list="[url]"
    :class="compact ? 'h-11 w-16' : 'max-h-56 max-w-full'"
    class="align-middle rounded border border-[var(--el-border-color-lighter)]"
    fit="cover"
    preview-teleported
    @error="failed = true"
  />
  <span v-else-if="failed" class="text-xs text-[var(--el-text-color-secondary)]"
    >图片不可用</span
  >
  <span v-else>—</span>
</template>
