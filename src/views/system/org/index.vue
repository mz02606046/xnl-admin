<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import {
  type Org,
  type OrgForm,
  deleteOrg,
  getOrgTree,
  saveOrg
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

defineOptions({ name: "SystemOrg" });

const orgTypes = [
  { value: 1, label: "县中心" },
  { value: 2, label: "乡镇" },
  { value: 3, label: "村 / 站所" },
  { value: 4, label: "养殖场" }
];
const search = ref("");
const status = ref<number>();
const {
  data: rows,
  loading,
  error,
  load
} = useSystemList<Org[]>([], () =>
  getOrgTree({
    orgName: search.value.trim() || undefined,
    status: status.value
  })
);
const editor = ref(false);
const preparing = ref(false);
const editing = ref<number>();
const allOrgs = ref<Org[]>([]);
const maskedPhone = ref("");
const form = ref<OrgForm>(emptyForm());

function emptyForm(parentId = 0): OrgForm {
  return {
    parentId,
    orgName: "",
    orgCode: "",
    orgType: parentId ? 2 : 1,
    leader: "",
    phone: "",
    sort: 0,
    status: 1
  };
}

const parentChoices = computed(() => {
  const all = flattenTree(allOrgs.value);
  const current = all.find(org => org.id === editing.value);
  const excluded = new Set(
    current ? flattenTree([current]).map(org => org.id) : []
  );
  return all.filter(org => !excluded.has(org.id));
});

async function edit(row?: Org, parentId = 0) {
  if (preparing.value) return;
  preparing.value = true;
  try {
    allOrgs.value = await getOrgTree();
    editing.value = row?.id;
    maskedPhone.value = row?.phone || "";
    form.value = row
      ? {
          parentId: row.parentId ?? 0,
          orgName: row.orgName,
          orgCode: row.orgCode,
          orgType: row.orgType,
          leader: row.leader ?? "",
          phone: "",
          sort: row.sort ?? 0,
          status: row.status
        }
      : emptyForm(parentId);
    editor.value = true;
  } catch (cause) {
    message(getApiErrorMessage(cause, "机构选项加载失败"), { type: "error" });
  } finally {
    preparing.value = false;
  }
}

async function save() {
  const data = form.value;
  await saveOrg(editing.value, {
    ...data,
    orgName: data.orgName.trim(),
    orgCode: data.orgCode.trim(),
    phone: data.phone.trim() || undefined
  });
}

onMounted(load);
</script>

<template>
  <SystemList title="机构管理" :error="error" @retry="load">
    <template #actions>
      <el-button
        v-if="hasPerms('system:org:add')"
        type="primary"
        :loading="preparing"
        @click="edit()"
      >
        新增机构
      </el-button>
    </template>
    <template #filters>
      <el-form inline @submit.prevent="load">
        <el-form-item label="机构名称">
          <el-input v-model="search" clearable />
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
          <el-button
            @click="
              search = '';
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
      default-expand-all
      empty-text="暂无机构"
    >
      <el-table-column label="机构名称" prop="orgName" min-width="200" />
      <el-table-column label="编码" prop="orgCode" min-width="120" />
      <el-table-column label="类型" min-width="105">
        <template #default="{ row }">{{
          orgTypes.find(type => type.value === row.orgType)?.label ?? "—"
        }}</template>
      </el-table-column>
      <el-table-column label="负责人" prop="leader" min-width="105" />
      <el-table-column label="联系电话" prop="phone" min-width="145" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }"
          ><el-tag :type="row.status === 1 ? 'success' : 'info'">{{
            row.status === 1 ? "启用" : "禁用"
          }}</el-tag></template
        >
      </el-table-column>
      <el-table-column
        v-if="
          hasPerms('system:org:add') ||
          hasPerms('system:org:edit') ||
          hasPerms('system:org:delete')
        "
        label="操作"
        min-width="210"
      >
        <template #default="{ row }">
          <el-button
            v-if="hasPerms('system:org:add')"
            link
            type="primary"
            :disabled="preparing"
            @click="edit(undefined, row.id)"
            >新增下级</el-button
          >
          <el-button
            v-if="hasPerms('system:org:edit')"
            link
            type="primary"
            :disabled="preparing"
            @click="edit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="hasPerms('system:org:delete')"
            link
            type="danger"
            @click="
              confirmSystemChange(
                `确定删除机构「${row.orgName}」？`,
                () => deleteOrg(row.id),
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
      :title="editing ? '编辑机构' : '新增机构'"
      :form="form"
      :save="save"
      @saved="load"
    >
      <div class="grid gap-x-4 sm:grid-cols-2">
        <el-form-item
          label="机构名称"
          prop="orgName"
          :rules="{
            required: true,
            whitespace: true,
            message: '请输入机构名称'
          }"
        >
          <el-input v-model="form.orgName" maxlength="100" />
        </el-form-item>
        <el-form-item
          label="机构编码"
          prop="orgCode"
          :rules="{
            required: true,
            whitespace: true,
            message: '请输入机构编码'
          }"
        >
          <el-input v-model="form.orgCode" maxlength="64" />
        </el-form-item>
        <el-form-item label="上级机构">
          <el-select v-model="form.parentId" filterable>
            <el-option label="顶级机构" :value="0" />
            <el-option
              v-for="org in parentChoices"
              :key="org.id"
              :label="org.orgName"
              :value="org.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="机构类型">
          <el-select v-model="form.orgType">
            <el-option
              v-for="type in orgTypes"
              :key="type.value"
              v-bind="type"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="负责人"
          ><el-input v-model="form.leader" maxlength="50"
        /></el-form-item>
        <el-form-item label="联系电话">
          <el-input
            v-model="form.phone"
            maxlength="32"
            :placeholder="
              maskedPhone ? `当前 ${maskedPhone}，留空保留` : undefined
            "
          />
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
      </div>
    </SystemDialog>
  </SystemList>
</template>
