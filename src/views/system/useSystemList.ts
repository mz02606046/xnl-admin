import { ref, shallowRef } from "vue";
import { ElMessageBox } from "element-plus";
import { getApiErrorMessage } from "@/api/result";
import { message } from "@/utils/message";

export function useSystemList<T>(initialData: T, fetchData: () => Promise<T>) {
  const data = shallowRef<T>(initialData);
  const loading = ref(false);
  const error = ref("");
  let request = 0;

  async function load() {
    const current = ++request;
    loading.value = true;
    error.value = "";
    try {
      const result = await fetchData();
      if (current !== request) return;
      data.value = result;
    } catch (cause) {
      if (current === request)
        error.value = getApiErrorMessage(cause, "列表加载失败");
    } finally {
      if (current === request) loading.value = false;
    }
  }

  return { data, loading, error, load };
}

export async function confirmSystemChange(
  prompt: string,
  action: () => Promise<void>,
  reload: () => Promise<void>
) {
  const confirmed = await ElMessageBox.confirm(prompt, "请确认", {
    type: "warning",
    confirmButtonText: "确认",
    cancelButtonText: "取消"
  }).then(
    () => true,
    () => false
  );
  if (!confirmed) return;

  try {
    await action();
    message("操作成功", { type: "success" });
    await reload();
  } catch (error) {
    message(getApiErrorMessage(error, "操作失败"), { type: "error" });
  }
}

export const statusOptions = [
  { label: "启用", value: 1 },
  { label: "禁用", value: 0 }
];

export function flattenTree<T extends { children?: T[] }>(nodes: T[]): T[] {
  return nodes.flatMap(node => [node, ...flattenTree(node.children ?? [])]);
}
