import { http } from "@/utils/http";
import type { BizWorkOrder, BizWorkRecord } from "./bigscreen";
import { type ApiResult, readResult } from "./result";

export type VideoPoint = {
  deviceId: number;
  deviceSn: string;
  deviceName?: string;
  farmId: number;
  farmName?: string;
  penName?: string;
  installLocation?: string;
  status?: number;
  streamUrl?: string;
  streamUrlRight?: string;
};

export type WorkOrderInput = {
  farmId: number;
  penId?: number;
  problemDesc: string;
  handleLimit: number;
  handlerId?: number;
  imageUrl?: string;
  remark?: string;
};

async function get<T>(path: string, params?: object) {
  return readResult(await http.request<ApiResult<T>>("get", path, { params }));
}

async function post<T>(path: string, data: object) {
  return readResult(await http.request<ApiResult<T>>("post", path, { data }));
}

const work = "/api/monitor/work-records";
const orders = "/api/monitor/work-orders";

export const getVideoPoints = () =>
  get<VideoPoint[]>("/api/monitor/video-points");
export const getWorkDetail = (id: number) =>
  get<BizWorkRecord>(`${work}/${id}`);
export const getWorkOrderDetail = (id: number) =>
  get<BizWorkOrder>(`${orders}/${id}`);
export const getFarmPens = (farmId: number) =>
  get<{ id: number; penName: string }[]>("/api/farm/pens", { farmId });

export const auditWork = (id: number, auditType: number, remark?: string) =>
  post<null>(`${work}/${id}/audit`, { auditStatus: 1, auditType, remark });

export const createSafetyOrder = (data: WorkOrderInput) =>
  post<number>(orders, { workType: 1, sourceType: 3, ...data });

export const handleSafetyOrder = (
  id: number,
  data: { handleResult: string; handleImage?: string }
) => post<null>(`${orders}/${id}/handle`, data);

export async function deleteSafetyOrder(id: number) {
  readResult(await http.request<ApiResult<null>>("delete", `${orders}/${id}`));
}

export async function uploadSafetyImage(file: File) {
  const data = new FormData();
  data.append("file", file);
  const result = await http.request<ApiResult<{ url: string }>>(
    "post",
    "/api/file/upload",
    {
      data,
      headers: { "Content-Type": "multipart/form-data" }
    }
  );
  return readResult(result).url;
}
