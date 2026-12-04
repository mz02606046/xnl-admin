<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  type Org,
  type Role,
  type SystemUser,
  type UserForm,
  deleteUser,
  getOrgOptions,
  getRoleOptions,
  getUserDetail,
  getUserPage,
  resetUserPassword,
  saveUser,
  setUserStatus
} from "@/api/system";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";
import { useUserStoreHook } from "@/store/modules/user";
import { message } from "@/utils/message";
import SystemDialog from "../components/SystemDialog.vue";
import SystemList from "../components/SystemList.vue";
import {
  confirmSystemChange,
  statusOptions,
  useSystemList
} from "../useSystemList";

defineOptions({ name: "SystemUser" });

const currentUser = useUserStoreHook();
const keyword = ref("");
const orgId = ref<number>();
const status = ref<number>();
const pageNum = ref(1);
const pageSize = ref(10);
const orgOptions = ref<Org[]>([]);
const orgError = ref("");
const roles = ref<Role[]>([]);
const editing = ref<SystemUser>();
const inactiveRoles = computed(() =>
  (editing.value?.roleIds ?? [])
    .map((id, index) => ({
      id,
      name: editing.value?.roleNames?.[index] || String(id)
    }))
    .filter(role => !roles.value.some(option => option.id === role.id))
);
const editor = ref(false);
const preparing = ref(false);
const form = ref<UserForm>(emptyForm());
const passwordDialog = ref(false);
const passwordTarget = ref<SystemUser>();
const passwordForm = ref({ password: "" });

const {
  data: page,
  loading,
  error,
  load: fetchPage
} = useSystemList({ records: [] as SystemUser[], total: 0 }, () =>
  getUserPage({
    keyword: keyword.value.trim() || undefined,
    orgId: orgId.value,
    status: status.value,
    pageNum: pageNum.value,
    pageSize: pageSize.value
  })
);

function search() {
  pageNum.value = 1;
  return fetchPage();
}

function clearFilters() {
  keyword.value = "";
  orgId.value = undefined;
  status.value = undefined;
  return search();
}

function emptyForm(): UserForm {
  return {
    loginName: "",
    userName: "",
    phone: "",
    email: "",
    gender: 0,
    userType: 1,
    status: 1,
    password: "",
    roleIds: [],
    remark: ""
  };
}

async function loadOrgOptions() {
  if (!hasPerms("system:org:query")) return;
  try {
    orgOptions.value = await getOrgOptions();
    orgError.value = "";
  } catch (cause) {
    orgError.value = getApiErrorMessage(cause, "机构选项加载失败");
  }
}

async function edit(row?: SystemUser) {
  if (preparing.value) return;
  preparing.value = true;
  try {
    const [detail, options] = await Promise.all([
      row ? getUserDetail(row.id) : Promise.resolve(undefined),
      getRoleOptions()
    ]);
    editing.value = detail;
    roles.value = options;
    form.value = detail
      ? {
          loginName: detail.loginName,
          userName: detail.userName,
          orgId: detail.orgId ?? undefined,
          email: detail.email ?? "",
          phone: "",
          gender: detail.gender ?? 0,
          userType: detail.userType ?? 1,
          status: detail.status,
          roleIds: detail.roleIds ?? [],
          remark: detail.remark ?? ""
        }
      : emptyForm();
    editor.value = true;
  } catch (cause) {
    message(getApiErrorMessage(cause, "用户资料或角色选项加载失败"), {
      type: "error"
    });
  } finally {
    preparing.value = false;
  }
}

async function save() {
  const data = form.value;
  await saveUser(editing.value?.id, {
    ...data,
    loginName: data.loginName.trim(),
    userName: data.userName.trim(),
    phone: data.phone?.trim() || undefined
  });
}

function openPassword(row: SystemUser) {
  passwordTarget.value = row;
  passwordForm.value = { password: "" };
  passwordDialog.value = true;
}

async function savePassword() {
  await resetUserPassword(
    passwordTarget.value!.id,
    passwordForm.value.password
  );
  passwordForm.value.password = "";
}

async function deleteRow(row: SystemUser) {
  await confirmSystemChange(
    `确定删除用户「${row.loginName}」？`,
    () => deleteUser(row.id),
    () => {
      if (page.value.records.length === 1 && pageNum.value > 1) pageNum.value--;
      return fetchPage();
    }
  );
}

function toggleStatus(row: SystemUser) {
  const nextStatus = row.status === 1 ? 0 : 1;
  const action = nextStatus === 1 ? "启用" : "禁用";
  return confirmSystemChange(
    `确定${action}用户「${row.loginName}」？`,
    () => setUserStatus(row.id, nextStatus),
    fetchPage
  );
}

onMounted(() => {
  void fetchPage();
  void loadOrgOptions();
});
</script>

<template>
  <SystemList title="用户管理" :error="error" @retry="fetchPage">
    <template #actions>
      <el-button
        v-if="hasPerms('system:user:add')"
        type="primary"
        :loading="preparing"
        @click="edit()"
        >新增用户</el-button
      >
    </template>
    <template #filters>
      <el-form inline @submit.prevent="search">
        <el-form-item label="账号或姓名"
          ><el-input v-model="keyword" clearable
        /></el-form-item>
        <el-form-item v-if="hasPerms('system:org:query')" label="所属机构">
          <el-select
            v-model="orgId"
            clearable
            filterable
            class="w-48!"
            placeholder="全部"
          >
            <el-option
              v-for="org in orgOptions"
              :key="org.id"
              :label="org.orgName"
              :value="org.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select
            v-model="status"
            clearable
            class="w-32!"
            placeholder="全部"
          >
            <el-option
              v-for="option in statusOptions"
              :key="option.value"
              v-bind="option"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary">查询</el-button>
          <el-button @click="clearFilters">重置</el-button>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="orgError"
        :title="orgError"
        type="warning"
        :closable="false"
        class="mb-4"
      >
        <el-button link type="primary" @click="loadOrgOptions"
          >重试加载机构</el-button
        >
      </el-alert>
    </template>
    <el-table
      v-loading="loading"
      :data="page.records"
      row-key="id"
      empty-text="暂无用户"
    >
      <el-table-column label="登录账号" prop="loginName" min-width="130" />
      <el-table-column label="姓名" prop="userName" min-width="110" />
      <el-table-column label="所属机构" prop="orgName" min-width="160" />
      <el-table-column label="手机号" prop="phone" min-width="135" />
      <el-table-column label="状态" width="85">
        <template #default="{ row }"
          ><el-tag :type="row.status === 1 ? 'success' : 'info'">{{
            row.status === 1 ? "启用" : "禁用"
          }}</el-tag></template
        >
      </el-table-column>
      <el-table-column label="最近登录" min-width="175">
        <template #default="{ row }">{{
          row.lastLoginTime?.replace("T", " ").slice(0, 19) || "—"
        }}</template>
      </el-table-column>
      <el-table-column
        v-if="
          hasPerms('system:user:edit') ||
          hasPerms('system:user:resetPwd') ||
          hasPerms('system:user:delete')
        "
        label="操作"
        min-width="240"
      >
        <template #default="{ row }">
          <el-button
            v-if="hasPerms('system:user:edit')"
            link
            type="primary"
            :disabled="preparing"
            @click="edit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="
              hasPerms('system:user:edit') &&
              row.loginName !== currentUser.username
            "
            link
            type="primary"
            @click="toggleStatus(row)"
            >{{ row.status === 1 ? "禁用" : "启用" }}</el-button
          >
          <el-button
            v-if="hasPerms('system:user:resetPwd')"
            link
            type="primary"
            @click="openPassword(row)"
            >重置密码</el-button
          >
          <el-button
            v-if="
              hasPerms('system:user:delete') &&
              row.loginName !== currentUser.username
            "
            link
            type="danger"
            @click="deleteRow(row)"
            >删除</el-button
          >
        </template>
      </el-table-column>
    </el-table>
    <div class="mt-4 overflow-x-auto">
      <el-pagination
        v-model:current-page="pageNum"
        v-model:page-size="pageSize"
        :total="page.total"
        :page-sizes="[10, 20, 50, 100]"
        layout="total, sizes, prev, pager, next"
        @size-change="search"
        @current-change="fetchPage"
      />
    </div>

    <SystemDialog
      v-model="editor"
      :title="editing ? '编辑用户' : '新增用户'"
      :form="form"
      :save="save"
      @saved="fetchPage"
    >
      <div class="grid gap-x-4 sm:grid-cols-2">
        <el-form-item
          label="登录账号"
          prop="loginName"
          :rules="{
            required: true,
            pattern: /^[A-Za-z0-9_]{3,64}$/,
            message: '请输入 3–64 位字母、数字或下划线'
          }"
        >
          <el-input v-model="form.loginName" maxlength="64" />
        </el-form-item>
        <el-form-item
          label="姓名"
          prop="userName"
          :rules="{ required: true, whitespace: true, message: '请输入姓名' }"
        >
          <el-input v-model="form.userName" maxlength="50" />
        </el-form-item>
        <el-form-item label="所属机构">
          <el-select
            v-model="form.orgId"
            filterable
            :disabled="!hasPerms('system:org:query') || !!orgError"
          >
            <el-option
              v-if="
                editing?.orgId &&
                !orgOptions.some(org => org.id === editing.orgId)
              "
              :value="editing.orgId"
              :label="editing.orgName || String(editing.orgId)"
            />
            <el-option
              v-for="org in orgOptions"
              :key="org.id"
              :label="org.orgName"
              :value="org.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="角色">
          <el-select v-model="form.roleIds" multiple filterable>
            <el-option
              v-for="role in inactiveRoles"
              :key="role.id"
              :label="role.name"
              :value="role.id"
            />
            <el-option
              v-for="role in roles"
              :key="role.id"
              :label="role.roleName"
              :value="role.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item
          label="手机号"
          prop="phone"
          :rules="{
            pattern: /^$|^1[3-9][0-9]{9}$/,
            message: '请输入有效手机号'
          }"
        >
          <el-input
            v-model="form.phone"
            maxlength="11"
            :placeholder="
              editing?.phone ? `当前 ${editing.phone}，留空保留` : undefined
            "
          />
        </el-form-item>
        <el-form-item
          label="邮箱"
          prop="email"
          :rules="{ type: 'email', message: '请输入有效邮箱' }"
          ><el-input v-model="form.email" maxlength="100"
        /></el-form-item>
        <el-form-item label="性别">
          <el-radio-group
            v-model="form.gender"
            :options="[
              { label: '未知', value: 0 },
              { label: '男', value: 1 },
              { label: '女', value: 2 }
            ]"
          />
        </el-form-item>
        <el-form-item label="用户类型">
          <el-radio-group
            v-model="form.userType"
            :options="[
              { label: '平台用户', value: 1 },
              { label: '运维用户', value: 2 }
            ]"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-radio-group
            v-model="form.status"
            :options="statusOptions"
            :disabled="editing?.loginName === currentUser.username"
          />
        </el-form-item>
        <el-form-item
          v-if="!editing"
          label="初始密码"
          prop="password"
          :rules="{
            required: true,
            min: 8,
            max: 20,
            message: '请输入 8–20 位初始密码'
          }"
        >
          <el-input
            v-model="form.password"
            type="password"
            show-password
            autocomplete="new-password"
            maxlength="20"
          />
        </el-form-item>
        <el-form-item label="备注" class="sm:col-span-2"
          ><el-input v-model="form.remark" type="textarea" maxlength="500"
        /></el-form-item>
      </div>
    </SystemDialog>

    <SystemDialog
      v-model="passwordDialog"
      :title="`重置密码 · ${passwordTarget?.loginName ?? ''}`"
      :form="passwordForm"
      :save="savePassword"
    >
      <p class="mb-4 text-sm">
        重置后该账号的现有会话将失效，下次登录需修改密码。
      </p>
      <el-form-item
        label="新密码"
        prop="password"
        :rules="{
          required: true,
          min: 8,
          max: 20,
          message: '请输入 8–20 位新密码'
        }"
      >
        <el-input
          v-model="passwordForm.password"
          type="password"
          show-password
          autocomplete="new-password"
          maxlength="20"
        />
      </el-form-item>
    </SystemDialog>
  </SystemList>
</template>
