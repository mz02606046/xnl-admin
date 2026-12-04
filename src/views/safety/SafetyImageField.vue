<script setup lang="ts">
import { ref } from "vue";
import type { UploadFile, UploadUserFile } from "element-plus";

const selected = defineModel<File>();
const files = ref<UploadUserFile[]>([]);
const error = ref("");

function choose(file: UploadFile) {
  if (!file.raw) return;
  if (
    !/\.(jpe?g|png|webp|gif)$/i.test(file.name) ||
    file.raw.size > 10 * 1024 * 1024
  ) {
    files.value = [];
    selected.value = undefined;
    error.value = "请选择 JPG、PNG、WebP 或 GIF 图片，大小不超过 10 MB。";
    return;
  }
  error.value = "";
  selected.value = file.raw;
}

function remove() {
  selected.value = undefined;
  error.value = "";
}
</script>

<template>
  <div>
    <el-upload
      v-model:file-list="files"
      :auto-upload="false"
      :limit="1"
      accept=".jpg,.jpeg,.png,.webp,.gif"
      :on-change="choose"
      :on-remove="remove"
    >
      <el-button :disabled="files.length > 0">选择图片</el-button>
    </el-upload>
    <p v-if="error" role="alert" class="text-sm text-[var(--el-color-danger)]">
      {{ error }}
    </p>
  </div>
</template>
