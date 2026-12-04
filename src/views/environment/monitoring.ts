import type { PageResult } from "@/api/bigscreen";

const formatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export const chinaDateTime = (date: Date) => formatter.format(date);

export function recentDates(days: number): [string, string] {
  const now = new Date();
  return [
    chinaDateTime(new Date(now.getTime() - days * 86400000)).slice(0, 10),
    chinaDateTime(now).slice(0, 10)
  ];
}

export async function fetchMonitoringPages<T>(
  fetchPage: (pageNum: number, pageSize: number) => Promise<PageResult<T>>,
  active: () => boolean
) {
  const size = 1000;
  const first = await fetchPage(1, size);
  const rows = [...first.records];
  for (
    let page = 2;
    active() && page <= Math.ceil(first.total / size);
    page++
  ) {
    rows.push(...(await fetchPage(page, size)).records);
  }
  return rows;
}
