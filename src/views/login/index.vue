<script setup lang="ts">
import Motion from "./utils/motion";
import { useRouter } from "vue-router";
import { message } from "@/utils/message";
import { getAuthErrorMessage } from "@/api/user";
import { getToken } from "@/utils/auth";
import { loginRules } from "./utils/rule";
import { computed, nextTick, ref, reactive, toRaw } from "vue";
import { useNav } from "@/layout/hooks/useNav";
import type { FormInstance, InputInstance } from "element-plus";
import { useLayout } from "@/layout/hooks/useLayout";
import { useUserStoreHook } from "@/store/modules/user";
import { initRouter, getTopMenu } from "@/router/utils";
import { bg, avatar, illustration } from "./utils/static";
import { useRenderIcon } from "@/components/ReIcon/src/hooks";
import { useDataThemeChange } from "@/layout/hooks/useDataThemeChange";

import dayIcon from "@/assets/svg/day.svg?component";
import darkIcon from "@/assets/svg/dark.svg?component";
import Lock from "~icons/ri/lock-fill";
import User from "~icons/ri/user-3-fill";

defineOptions({
  name: "Login"
});

const router = useRouter();
const loading = ref(false);
const user = useUserStoreHook();
const mustChangePassword = computed(
  () => user.mustChangePassword && !!getToken()
);
const ruleFormRef = ref<FormInstance>();
const oldPasswordInput = ref<InputInstance>();
const newPasswordInput = ref<InputInstance>();

const { initStorage } = useLayout();
initStorage();

const { dataTheme, overallStyle, dataThemeChange } = useDataThemeChange();
dataThemeChange(overallStyle.value);
const { title } = useNav();

const ruleForm = reactive({
  username: "",
  password: "",
  oldPassword: "",
  newPassword: ""
});

const onSubmit = async () => {
  if (!ruleFormRef.value || loading.value) return;
  loading.value = true;
  const changingPassword = mustChangePassword.value;
  try {
    const valid = await ruleFormRef.value.validate().catch(fields => {
      if (changingPassword) {
        const input = fields?.oldPassword
          ? oldPasswordInput.value
          : newPasswordInput.value;
        input?.focus();
        message("请检查原密码和新密码后再提交", { type: "warning" });
      }
      return false;
    });
    if (!valid) return;

    if (changingPassword) {
      await user.changeInitialPassword({
        oldPassword: ruleForm.oldPassword,
        newPassword: ruleForm.newPassword
      });
      ruleForm.oldPassword = "";
      ruleForm.newPassword = "";
    } else {
      const password = ruleForm.password;
      await user.loginByUsername({
        loginName: ruleForm.username.trim(),
        password
      });
      ruleForm.password = "";
      if (mustChangePassword.value) {
        ruleForm.oldPassword = password;
        await nextTick();
        newPasswordInput.value?.focus();
        return;
      }
    }

    if (mustChangePassword.value) {
      message("密码已提交，请用新密码重新登录", { type: "warning" });
      await user.logOut();
      return;
    }
    await initRouter();
    await router.replace(getTopMenu(true)?.path || "/");
    message(changingPassword ? "密码修改成功" : "登录成功", {
      type: "success"
    });
  } catch (error) {
    message(
      getAuthErrorMessage(
        error,
        changingPassword ? "修改密码失败，请重试" : "登录请求失败，请重试"
      ),
      { type: "error" }
    );
  } finally {
    loading.value = false;
  }
};

async function restartLogin() {
  if (loading.value) return;
  loading.value = true;
  ruleForm.oldPassword = "";
  ruleForm.newPassword = "";
  try {
    await user.logOut();
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="select-none">
    <img :src="bg" class="wave" />
    <div class="flex-c absolute right-5 top-3">
      <!-- 主题 -->
      <el-switch
        v-model="dataTheme"
        inline-prompt
        :active-icon="dayIcon"
        :inactive-icon="darkIcon"
        @change="dataThemeChange"
      />
    </div>
    <div class="login-container">
      <div class="img">
        <component :is="toRaw(illustration)" />
      </div>
      <div class="login-box">
        <div class="login-form">
          <avatar class="avatar" />
          <Motion>
            <h2 class="outline-hidden">
              {{ mustChangePassword ? "修改密码" : title }}
            </h2>
            <p v-if="mustChangePassword" class="mb-4 text-sm">
              首次登录或密码已过期，请修改密码后继续。
            </p>
          </Motion>

          <el-form
            ref="ruleFormRef"
            :model="ruleForm"
            :rules="loginRules"
            size="large"
            label-position="top"
            @submit.prevent="onSubmit"
          >
            <template v-if="mustChangePassword">
              <el-form-item key="oldPassword" label="原密码" prop="oldPassword">
                <el-input
                  ref="oldPasswordInput"
                  v-model="ruleForm.oldPassword"
                  autocomplete="current-password"
                  type="password"
                  placeholder="请输入当前密码"
                  show-password
                />
              </el-form-item>
              <el-form-item key="newPassword" label="新密码" prop="newPassword">
                <el-input
                  ref="newPasswordInput"
                  v-model="ruleForm.newPassword"
                  autocomplete="new-password"
                  type="password"
                  placeholder="请输入新密码"
                  show-password
                />
              </el-form-item>
              <p class="mb-4 text-sm">
                8–20
                位，不能含空格，须包含大写字母、小写字母、数字和特殊字符中的至少三类。
              </p>
            </template>
            <template v-else>
              <Motion :delay="100">
                <el-form-item label="账号" prop="username">
                  <el-input
                    v-model="ruleForm.username"
                    autocomplete="username"
                    clearable
                    :prefix-icon="useRenderIcon(User)"
                  />
                </el-form-item>
              </Motion>
              <Motion :delay="150">
                <el-form-item label="密码" prop="password">
                  <el-input
                    v-model="ruleForm.password"
                    autocomplete="current-password"
                    type="password"
                    clearable
                    show-password
                    :prefix-icon="useRenderIcon(Lock)"
                  />
                </el-form-item>
              </Motion>
            </template>

            <Motion :delay="250">
              <el-button
                class="w-full mt-4!"
                size="default"
                type="primary"
                native-type="submit"
                :loading="loading"
              >
                {{ mustChangePassword ? "修改密码并继续" : "登录" }}
              </el-button>
              <el-button
                v-if="mustChangePassword"
                class="w-full mt-2! ml-0!"
                text
                :disabled="loading"
                @click="restartLogin"
              >
                重新登录
              </el-button>
            </Motion>
          </el-form>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@import url("@/style/login.css");
</style>

<style lang="scss" scoped>
:deep(.el-input-group__append, .el-input-group__prepend) {
  padding: 0;
}
</style>
