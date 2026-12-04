<script setup lang="ts">
defineProps<{ title: string; error: string }>();
defineEmits<{ retry: [] }>();
</script>

<template>
  <section class="p-4 md:p-6">
    <el-card shadow="never">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="text-lg font-semibold">{{ title }}</h1>
          <slot name="actions" />
        </div>
      </template>
      <slot name="filters" />
      <el-alert v-if="error" type="error" :closable="false" class="mb-4">
        <div class="flex flex-wrap items-center gap-2">
          {{ error }}
          <el-button link type="primary" @click="$emit('retry')"
            >重试</el-button
          >
        </div>
      </el-alert>
      <slot />
    </el-card>
  </section>
</template>
