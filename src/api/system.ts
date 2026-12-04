import { http } from "@/utils/http";
import { type ApiResult, readResult } from "./result";

type Search = { keyword?: string; status?: number };
type UserSearch = Search & {
  orgId?: number;
  pageNum: number;
  pageSize: number;
};
type Page<T> = { records: T[]; total: number };

export type OrgForm = {
  parentId: number;
  orgName: string;
  orgCode: string;
  orgType: number;
  leader: string;
  phone: string;
  sort: number;
  status: number;
};

export type Org = OrgForm & {
  id: number;
  orgLevel: number;
  children?: Org[];
};

export type UserForm = {
  loginName: string;
  userName: string;
  orgId?: number;
  phone?: string;
  email?: string;
  gender: number;
  userType: number;
  status: number;
  password?: string;
  roleIds: number[];
  remark?: string;
};

export type SystemUser = Omit<UserForm, "password" | "roleIds"> & {
  id: number;
  orgName?: string;
  lastLoginTime?: string;
  roleIds?: number[];
  roleNames?: string[];
};

export type RoleForm = {
  roleName: string;
  roleCode: string;
  roleDesc: string;
  dataScope: number;
  sort: number;
  status: number;
};

export type Role = RoleForm & { id: number };

export type GrantMenu = {
  id: number;
  menuName: string;
  menuType: "M" | "C" | "F";
  perms?: string;
  status: number;
  children?: GrantMenu[];
};

export type GrantKind = "menus" | "orgs";

const orgs = "/api/system/orgs";
const users = "/api/system/users";
const roles = "/api/system/roles";

async function get<T>(url: string, params?: object) {
  return readResult(await http.request<ApiResult<T>>("get", url, { params }));
}

async function save<T>(url: string, id: number | undefined, data: T) {
  if (id === undefined) {
    readResult(await http.request<ApiResult<number>>("post", url, { data }));
  } else {
    readResult(
      await http.request<ApiResult<null>>("put", `${url}/${id}`, { data })
    );
  }
}

async function remove(url: string, id: number) {
  readResult(await http.request<ApiResult<null>>("delete", `${url}/${id}`));
}

export const getOrgTree = (params?: { orgName?: string; status?: number }) =>
  get<Org[]>(`${orgs}/tree`, params);
export const getOrgOptions = () => get<Org[]>(orgs);
export const saveOrg = (id: number | undefined, data: Partial<OrgForm>) =>
  save(orgs, id, data);
export const deleteOrg = (id: number) => remove(orgs, id);

export const getUserPage = (params: UserSearch) =>
  get<Page<SystemUser>>(users, params);
export const getUserDetail = (id: number) => get<SystemUser>(`${users}/${id}`);
export const saveUser = (id: number | undefined, data: UserForm) =>
  save(users, id, data);
export const deleteUser = (id: number) => remove(users, id);

export async function setUserStatus(id: number, status: number) {
  readResult(
    await http.request<ApiResult<null>>("put", `${users}/${id}/status`, {
      params: { status }
    })
  );
}

export async function resetUserPassword(id: number, password: string) {
  readResult(
    await http.request<ApiResult<null>>(
      "post",
      `${users}/${id}/reset-password`,
      {
        data: { password }
      }
    )
  );
}

export const getRoles = (params?: Search) => get<Role[]>(roles, params);
export const getRoleOptions = () => get<Role[]>(`${roles}/options`);
export const saveRole = (id: number | undefined, data: RoleForm) =>
  save(roles, id, data);
export const deleteRole = (id: number) => remove(roles, id);
export const getGrantMenuTree = () =>
  get<GrantMenu[]>("/api/system/menus/tree");

export function getRoleGrantIds(id: number, kind: GrantKind) {
  const resource = kind === "menus" ? "menu-ids" : "org-ids";
  return get<number[]>(`${roles}/${id}/${resource}`);
}

export async function saveRoleGrant(
  id: number,
  kind: GrantKind,
  ids: number[]
) {
  readResult(
    await http.request<ApiResult<null>>("post", `${roles}/${id}/${kind}`, {
      data: ids
    })
  );
}
