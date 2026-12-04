import { isAxiosError } from "axios";

export type ApiResult<T> = {
  code: number;
  message: string;
  data: T;
};

export function readResult<T>(result: ApiResult<T>): T {
  if (result?.code !== 200) {
    throw new Error(result?.message || "服务返回异常");
  }
  return result.data;
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (isAxiosError<ApiResult<null>>(error)) {
    return error.response?.data?.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
