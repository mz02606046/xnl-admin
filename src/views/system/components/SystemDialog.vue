<script setup lang="ts">
import { ref, watch } from "vue";
import type { FormInstance } from "element-plus";
import { getApiErrorMessage } from "@/api/result";
import { message } from "@/utils/message";

const open = defineModel<boolean>({ required: true });
const props = defineProps<{
  title: string;
  form?: object;
  save: () => Promise<void>;
}>();
const emit = defineEmits<{ saved: [] }>();

const formRef = ref<FormInstance>();
const busy = ref(false);
const error = ref("");

watch(open, value => {
  if (value) error.value = "";
});

async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    if (formRef.value && !(await formRef.value.validate().catch(() => false)))
      return;
    await props.save();
    open.value = false;
    message("保存成功", { type: "success" });
    emit("saved");
  } catch (cause) {
    error.value = getApiErrorMessage(cause, "保存失败");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <el-dialog
    v-model="open"
    :title="title"
    width="min(640px, calc(100vw - 32px))"
    destroy-on-close
    :show-close="!busy"
    :close-on-click-modal="false"
    :close-on-press-escape="!busy"
  >
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      :closable="false"
      class="mb-4"
    />
    <el-form
      v-if="form"
      ref="formRef"
      :model="form"
      :disabled="busy"
      label-position="top"
      @submit.prevent="submit"
    >
      <slot />
    </el-form>
    <slot v-else />
    <template #footer>
      <el-button :disabled="busy" @click="open = false">取消</el-button>
      <el-button type="primary" :loading="busy" @click="submit">保存</el-button>
    </template>
  </el-dialog>
</template>
