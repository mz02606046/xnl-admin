<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { ElTree } from "element-plus";
import {
  type GrantKind,
  type GrantMenu,
  type Org,
  type Role,
  type RoleForm,
  deleteRole,
  getGrantMenuTree,
  getOrgTree,
  getRoleGrantIds,
  getRoles,
  saveRole,
  saveRoleGrant
} from "@/api/system";
import { getApiErrorMessage } from "@/api/result";
import { hasPerms } from "@/utils/auth";
import { message } from "@/utils/message";
import SystemDialog from "../components/SystemDialog.vue";
import SystemList from "../components/SystemList.vue";
import {
  confirmSystemChange,
  flattenTree,
  statusOptions,
  useSystemList
} from "../useSystemList";

defineOptions({ name: "SystemRole" });

const scopes = [
  { value: 1, label: "全部数据" },
  { value: 2, label: "本机构及下级" },
  { value: 3, label: "本机构" },
  { value: 4, label: "指定机构" }
];

const keyword = ref("");
const status = ref<number>();
const {
  data: rows,
  loading,
  error,
  load
} = useSystemList<Role[]>([], () =>
  getRoles({ keyword: keyword.value.trim() || undefined, status: status.value })
);
const editing = ref<Role>();
const editor = ref(false);
const form = ref<RoleForm>(emptyForm());
const preparing = ref(false);
const grantDialog = ref(false);
const grantTarget = ref<Role>();
const grantKind = ref<GrantKind>("menus");
const grantTree = ref<InstanceType<typeof ElTree>>();
const grantNodes = ref<Array<GrantMenu | Org>>([]);
const grantIds = ref<number[]>([]);
const hiddenGrantIds = ref<number[]>([]);
const grantLabel = computed(() =>
  grantKind.value === "menus" ? "菜单与按钮权限" : "数据机构"
);
const menuTypes = { M: "目录", C: "菜单", F: "按钮" };

function emptyForm(): RoleForm {
  return {
    roleName: "",
    roleCode: "",
    roleDesc: "",
    dataScope: 3,
    sort: 0,
    status: 1
  };
}

function edit(row?: Role) {
  editing.value = row;
  form.value = row
    ? {
        roleName: row.roleName,
        roleCode: row.roleCode,
        roleDesc: row.roleDesc ?? "",
        dataScope: row.dataScope,
        sort: row.sort ?? 0,
        status: row.status
      }
    : emptyForm();
  editor.value = true;
}

async function save() {
  const data = form.value;
  await saveRole(editing.value?.id, {
    ...data,
    roleName: data.roleName.trim(),
    roleCode: data.roleCode.trim()
  });
}

async function openGrant(row: Role, kind: GrantKind) {
  if (preparing.value) return;
  preparing.value = true;
  try {
    const [nodes, ids] = await Promise.all([
      kind === "menus" ? getGrantMenuTree() : getOrgTree(),
      getRoleGrantIds(row.id, kind)
    ]);
    const available = new Set(
      (kind === "menus"
        ? flattenTree(nodes as GrantMenu[])
        : flattenTree(nodes as Org[])
      ).map(node => node.id)
    );
    grantTarget.value = row;
    grantKind.value = kind;
    grantNodes.value = nodes;
    grantIds.value = ids.filter(id => available.has(id));
    hiddenGrantIds.value = ids.filter(id => !available.has(id));
    grantDialog.value = true;
  } catch (cause) {
    message(getApiErrorMessage(cause, "授权信息加载失败"), { type: "error" });
  } finally {
    preparing.value = false;
  }
}

async function saveGrant() {
  const checked = grantTree.value?.getCheckedKeys();
  if (!checked || !grantTarget.value) throw new Error("授权信息尚未加载");
  await saveRoleGrant(grantTarget.value.id, grantKind.value, [
    ...checked.map(Number),
    ...hiddenGrantIds.value
  ]);
}

onMounted(load);
</script>

<template>
  <SystemList title="角色权限管理" :error="error" @retry="load">
    <template #actions>
      <el-button
        v-if="hasPerms('system:role:add')"
        type="primary"
        @click="edit()"
        >新增角色</el-button
      >
    </template>
    <template #filters>
      <el-form inline @submit.prevent="load">
        <el-form-item label="角色名称或编码"
          ><el-input v-model="keyword" clearable
        /></el-form-item>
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
          <el-button
            @click="
              keyword = '';
              status = undefined;
              load();
            "
            >重置</el-button
          >
        </el-form-item>
      </el-form>
    </template>
    <el-table
      v-loading="loading"
      :data="rows"
      row-key="id"
      empty-text="暂无角色"
    >
      <el-table-column label="角色名称" prop="roleName" min-width="150" />
      <el-table-column label="角色编码" prop="roleCode" min-width="125" />
      <el-table-column label="数据范围" min-width="135">
        <template #default="{ row }">{{
          scopes.find(scope => scope.value === row.dataScope)?.label ?? "—"
        }}</template>
      </el-table-column>
      <el-table-column
        label="说明"
        prop="roleDesc"
        min-width="180"
        show-overflow-tooltip
      />
      <el-table-column label="排序" prop="sort" width="75" />
      <el-table-column label="状态" width="85">
        <template #default="{ row }"
          ><el-tag :type="row.status === 1 ? 'success' : 'info'">{{
            row.status === 1 ? "启用" : "禁用"
          }}</el-tag></template
        >
      </el-table-column>
      <el-table-column
        v-if="
          hasPerms('system:role:edit') ||
          hasPerms('system:role:grant') ||
          hasPerms('system:role:delete')
        "
        label="操作"
        min-width="265"
      >
        <template #default="{ row }">
          <el-button
            v-if="hasPerms('system:role:edit')"
            link
            type="primary"
            @click="edit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="hasPerms('system:role:grant') && row.roleCode !== 'admin'"
            link
            type="primary"
            :disabled="preparing"
            @click="openGrant(row, 'menus')"
            >菜单授权</el-button
          >
          <el-button
            v-if="
              hasPerms('system:role:grant') &&
              hasPerms('system:org:query') &&
              row.dataScope === 4 &&
              row.roleCode !== 'admin'
            "
            link
            type="primary"
            :disabled="preparing"
            @click="openGrant(row, 'orgs')"
            >指定机构</el-button
          >
          <el-button
            v-if="hasPerms('system:role:delete') && row.roleCode !== 'admin'"
            link
            type="danger"
            @click="
              confirmSystemChange(
                `确定删除角色「${row.roleName}」？`,
                () => deleteRole(row.id),
                load
              )
            "
            >删除</el-button
          >
        </template>
      </el-table-column>
    </el-table>

    <SystemDialog
      v-model="editor"
      :title="editing ? '编辑角色' : '新增角色'"
      :form="form"
      :save="save"
      @saved="load"
    >
      <div class="grid gap-x-4 sm:grid-cols-2">
        <el-form-item
          label="角色名称"
          prop="roleName"
          :rules="{
            required: true,
            whitespace: true,
            message: '请输入角色名称'
          }"
        >
          <el-input v-model="form.roleName" maxlength="50" />
        </el-form-item>
        <el-form-item
          label="角色编码"
          prop="roleCode"
          :rules="{
            required: true,
            pattern: /^[A-Za-z0-9_]{2,50}$/,
            message: '请输入 2–50 位字母、数字或下划线'
          }"
        >
          <el-input
            v-model="form.roleCode"
            maxlength="50"
            :disabled="editing?.roleCode === 'admin'"
          />
        </el-form-item>
        <el-form-item label="数据范围">
          <el-select
            v-model="form.dataScope"
            :disabled="editing?.roleCode === 'admin'"
          >
            <el-option
              v-for="scope in scopes"
              :key="scope.value"
              v-bind="scope"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="排序"
          ><el-input-number
            v-model="form.sort"
            :min="0"
            :max="2147483647"
            :precision="0"
        /></el-form-item>
        <el-form-item label="状态"
          ><el-radio-group v-model="form.status" :options="statusOptions"
        /></el-form-item>
        <el-form-item label="说明" class="sm:col-span-2"
          ><el-input v-model="form.roleDesc" type="textarea" maxlength="300"
        /></el-form-item>
      </div>
      <p
        v-if="form.dataScope === 4 && editing?.dataScope !== 4"
        class="text-sm"
      >
        保存角色后，可在列表中选择「指定机构」。
      </p>
    </SystemDialog>

    <SystemDialog
      v-model="grantDialog"
      :title="`${grantLabel} · ${grantTarget?.roleName ?? ''}`"
      :save="saveGrant"
    >
      <p class="mb-4 text-sm">
        {{
          grantKind === "menus"
            ? "分别勾选需要授予的菜单和按钮。保存会更新该角色的授权。"
            : "勾选可访问的机构。后端会同时纳入所选机构的下级机构。"
        }}
      </p>
      <div class="max-h-[50vh] overflow-auto">
        <el-tree
          ref="grantTree"
          :data="grantNodes"
          node-key="id"
          show-checkbox
          check-strictly
          :default-checked-keys="grantIds"
          :default-expanded-keys="grantNodes.map(node => node.id)"
          :empty-text="`暂无${grantLabel}`"
        >
          <template #default="{ data }">
            <span class="flex min-w-0 items-center gap-2">
              <span>{{ data.menuName ?? data.orgName }}</span>
              <span
                v-if="data.menuType"
                class="text-xs text-[var(--el-text-color-secondary)]"
                >{{ menuTypes[data.menuType as keyof typeof menuTypes] }}</span
              >
              <span
                v-if="data.perms"
                class="text-xs text-[var(--el-text-color-secondary)]"
                >{{ data.perms }}</span
              >
              <el-tag v-if="data.status === 0" size="small" type="info"
                >禁用</el-tag
              >
            </span>
          </template>
        </el-tree>
      </div>
    </SystemDialog>
  </SystemList>
</template>
