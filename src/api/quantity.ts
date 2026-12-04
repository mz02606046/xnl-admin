import { http } from "@/utils/http";
import type { BizEntryExitRecord, BizFarm, BizStockRecord } from "./bigscreen";
import { type ApiResult, readResult } from "./result";

export type StockDetail = {
  record: BizStockRecord;
  details: {
    id: number;
    penName?: string;
    videoUrl?: string;
    aiCount?: number;
    finalCount?: number;
    lastCount?: number;
    ratio?: number;
    manualReview?: number;
    recordTime?: string;
  }[];
};

async function detail<T>(url: string) {
  return readResult(await http.request<ApiResult<T>>("get", url));
}

export const getEntryExitDetail = (id: number) =>
  detail<BizEntryExitRecord>(`/api/monitor/entry-exits/${id}`);

export const getStockDetail = (id: number) =>
  detail<StockDetail>(`/api/monitor/stock-records/${id}`);

export const getQuantityFarmDetail = (id: number) =>
  detail<BizFarm>(`/api/farm/farms/${id}`);

export async function auditQuantity(
  kind: "entry" | "stock",
  id: number,
  data: { finalCount: number; remark?: string }
) {
  const resource = kind === "entry" ? "entry-exits" : "stock-records";
  readResult(
    await http.request<ApiResult<null>>(
      "post",
      `/api/monitor/${resource}/${id}/audit`,
      { data }
    )
  );
}
