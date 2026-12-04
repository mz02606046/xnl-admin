import { http } from "@/utils/http";
import type { BizAlert, PageResult } from "./bigscreen";
import { type ApiResult, readResult } from "./result";

export type EnvReport = {
  id: number;
  farmId?: number;
  reportType: number;
  reportName: string;
  periodStart?: string;
  periodEnd?: string;
  fileUrl?: string;
  content?: string;
};

async function get<T>(path: string, params?: object) {
  return readResult(await http.request<ApiResult<T>>("get", path, { params }));
}

const alerts = "/api/monitor/alerts";
export const getEnvironmentAlert = (id: number) =>
  get<BizAlert>(`${alerts}/${id}`);
export const getEnvReport = (id: number) =>
  get<EnvReport>(`/api/monitor/reports/${id}`);

export const getEnvReports = (params: {
  reportType?: number;
  keyword?: string;
  pageNum: number;
  pageSize: number;
}) =>
  get<PageResult<EnvReport>>("/api/monitor/reports", { ...params, status: 1 });

export async function handleEnvironmentAlert(
  id: number,
  data: {
    handleResult: string;
    handleReply?: string;
  }
) {
  readResult(
    await http.request<ApiResult<null>>("post", `${alerts}/${id}/handle`, {
      data
    })
  );
}

export async function verifyEnvironmentAlert(
  id: number,
  data: {
    verifyStatus: number;
    verifyRemark?: string;
  }
) {
  readResult(
    await http.request<ApiResult<null>>("post", `${alerts}/${id}/verify`, {
      data
    })
  );
}
