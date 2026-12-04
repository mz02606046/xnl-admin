<script setup lang="ts">
import { useUserStoreHook } from "@/store/modules/user";

defineOptions({
  name: "PermissionPage"
});

const user = useUserStoreHook();
</script>

<template>
  <el-card shadow="never">
    <template #header>当前账号的角色</template>
    <el-tag v-for="role in user.roles" :key="role" class="mr-2">
      {{ role }}
    </el-tag>
    <p v-if="!user.roles.length">当前账号未分配角色</p>
  </el-card>
</template>
