import Cookies from "js-cookie";
import { useUserStoreHook } from "@/store/modules/user";
import { storageLocal, isString, isIncludeAllChildren } from "@pureadmin/utils";

export interface DataInfo<T> {
  /** token */
  accessToken: string;
  /** `accessToken`的过期时间（时间戳） */
  expires: T;
  mustChangePassword?: boolean;
  /** 头像 */
  avatar?: string;
  /** 用户名 */
  username?: string;
  /** 昵称 */
  nickname?: string;
  /** 当前登录用户的角色 */
  roles?: Array<string>;
  /** 当前登录用户的按钮级别权限 */
  permissions?: Array<string>;
}

export const userKey = "user-info";
export const TokenKey = "pig-governance-token";
/**
 * 通过`multiple-tabs`是否在`cookie`中，判断用户是否已经登录系统，
 * 从而支持多标签页打开已经登录的系统后无需再登录。
 * 浏览器完全关闭后`multiple-tabs`将自动从`cookie`中销毁，
 * 再次打开浏览器需要重新登录系统
 * */
export const multipleTabsKey = "multiple-tabs";

/** 获取当前会话的访问令牌 */
export function getToken(): string | undefined {
  return Cookies.get(TokenKey);
}

/** 保存访问令牌及界面所需的用户信息 */
export function setToken(data: DataInfo<Date | number>) {
  const expires = new Date(data.expires).getTime();
  const user = useUserStoreHook();
  Cookies.set(
    TokenKey,
    data.accessToken,
    expires ? { expires: (expires - Date.now()) / 86400000 } : {}
  );
  Cookies.set(
    multipleTabsKey,
    "true",
    user.isRemembered ? { expires: user.loginDay } : {}
  );

  const {
    avatar = "",
    username = "",
    nickname = "",
    roles = [],
    permissions = [],
    mustChangePassword = false
  } = data;
  user.SET_AVATAR(avatar);
  user.SET_USERNAME(username);
  user.SET_NICKNAME(nickname);
  user.SET_ROLES(roles);
  user.SET_PERMS(permissions);
  user.mustChangePassword = mustChangePassword;
  storageLocal().setItem(userKey, {
    expires,
    avatar,
    username,
    nickname,
    roles,
    permissions,
    mustChangePassword
  });
}

/** 删除`token`以及key值为`user-info`的localStorage信息 */
export function removeToken() {
  Cookies.remove(TokenKey);
  Cookies.remove(multipleTabsKey);
  storageLocal().removeItem(userKey);
}

/** 格式化token（jwt格式） */
export const formatToken = (token: string): string => {
  return "Bearer " + token;
};

/** 是否有按钮级别的权限（根据登录接口返回的`permissions`字段进行判断）*/
export const hasPerms = (value: string | Array<string>): boolean => {
  if (!value) return false;
  const allPerms = "*:*:*";
  const { permissions } = useUserStoreHook();
  if (!permissions) return false;
  if (permissions.length === 1 && permissions[0] === allPerms) return true;
  const isAuths = isString(value)
    ? permissions.includes(value)
    : isIncludeAllChildren(value, permissions);
  return isAuths ? true : false;
};
