import { defineStore } from "pinia";
import {
  type userType,
  store,
  router,
  resetRouter,
  routerArrays,
  storageLocal
} from "../utils";
import {
  type LoginSession,
  changePassword,
  getLogin,
  logoutApi
} from "@/api/user";
import { message } from "@/utils/message";
import { useMultiTagsStoreHook } from "./multiTags";
import {
  type DataInfo,
  getToken,
  setToken,
  removeToken,
  userKey
} from "@/utils/auth";

export const useUserStore = defineStore("pure-user", {
  state: (): userType => ({
    // 头像
    avatar: storageLocal().getItem<DataInfo<number>>(userKey)?.avatar ?? "",
    // 用户名
    username: storageLocal().getItem<DataInfo<number>>(userKey)?.username ?? "",
    // 昵称
    nickname: storageLocal().getItem<DataInfo<number>>(userKey)?.nickname ?? "",
    // 页面级别权限
    roles: storageLocal().getItem<DataInfo<number>>(userKey)?.roles ?? [],
    // 按钮级别权限
    permissions:
      storageLocal().getItem<DataInfo<number>>(userKey)?.permissions ?? [],
    mustChangePassword:
      storageLocal().getItem<DataInfo<number>>(userKey)?.mustChangePassword ??
      false,
    // 是否勾选了登录页的免登录
    isRemembered: false,
    // 登录页的免登录存储几天，默认7天
    loginDay: 7
  }),
  actions: {
    /** 存储头像 */
    SET_AVATAR(avatar: string) {
      this.avatar = avatar;
    },
    /** 存储用户名 */
    SET_USERNAME(username: string) {
      this.username = username;
    },
    /** 存储昵称 */
    SET_NICKNAME(nickname: string) {
      this.nickname = nickname;
    },
    /** 存储角色 */
    SET_ROLES(roles: Array<string>) {
      this.roles = roles;
    },
    /** 存储按钮级别权限 */
    SET_PERMS(permissions: Array<string>) {
      this.permissions = permissions;
    },
    /** 存储是否勾选了登录页的免登录 */
    SET_ISREMEMBERED(bool: boolean) {
      this.isRemembered = bool;
    },
    /** 设置登录页的免登录存储几天 */
    SET_LOGINDAY(value: number) {
      this.loginDay = Number(value);
    },
    async loginByUsername(data: Parameters<typeof getLogin>[0]) {
      this.saveSession(await getLogin(data));
    },
    async changeInitialPassword(data: Parameters<typeof changePassword>[0]) {
      this.saveSession(await changePassword(data));
    },
    saveSession(session: LoginSession) {
      const { token, expiresIn, mustChangePassword, user } = session;
      setToken({
        accessToken: token,
        expires: Date.now() + expiresIn * 1000,
        username: user.loginName,
        nickname: user.userName,
        roles: user.roles,
        permissions: user.permissions,
        mustChangePassword
      });
    },
    async logOut() {
      const token = getToken();
      try {
        if (token) await logoutApi();
      } catch {
        if (getToken() === token) {
          message("服务端退出失败，本地会话已清理", { type: "warning" });
        }
      } finally {
        if (getToken() === token) this.clearSession();
      }
    },
    clearSession() {
      this.avatar = "";
      this.username = "";
      this.nickname = "";
      this.roles = [];
      this.permissions = [];
      this.mustChangePassword = false;
      removeToken();
      useMultiTagsStoreHook().handleTags("equal", [...routerArrays]);
      resetRouter();
      void router.replace("/login");
    }
  }
});

export function useUserStoreHook() {
  return useUserStore(store);
}
