import { http } from "@/utils/http";
import { type ApiResult, readResult } from "./result";

export { getApiErrorMessage as getAuthErrorMessage } from "./result";

export type LoginSession = {
  token: string;
  expiresIn: number;
  mustChangePassword: boolean;
  user: {
    loginName: string;
    userName: string;
    roles: string[];
    permissions: string[];
  };
};

export const loginPath = "/api/auth/login";

export async function getLogin(data: { loginName: string; password: string }) {
  const result = await http.post<ApiResult<LoginSession>, typeof data>(
    loginPath,
    { data }
  );
  return readResult(result);
}

export async function changePassword(data: {
  oldPassword: string;
  newPassword: string;
}) {
  const result = await http.post<ApiResult<LoginSession>, typeof data>(
    "/api/auth/password",
    { data }
  );
  return readResult(result);
}

export async function logoutApi() {
  const result = await http.request<ApiResult<null>>(
    "post",
    "/api/auth/logout"
  );
  readResult(result);
}
