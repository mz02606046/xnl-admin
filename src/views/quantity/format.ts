const numbers = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
const chinaTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23"
});

export const countText = (value?: number | null) =>
  value == null ? "—" : numbers.format(value);
export const ratioText = (value?: number | null) =>
  value == null ? "—" : `${value > 0 ? "+" : ""}${numbers.format(value)}%`;
export const dateTime = (value?: string) =>
  value?.replace("T", " ").slice(0, 19) || "—";

export function dateWindow(days: number) {
  const now = new Date();
  const first = new Date(now.getTime() - (days - 1) * 86400000);
  return {
    startTime: `${chinaTime.format(first).slice(0, 10)} 00:00:00`,
    endTime: chinaTime.format(now)
  };
}

export function scaleText(value?: number) {
  return ["大型", "中型", "小型规模场", "散养户"][value - 1] ?? "—";
}

export function mediaLink(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}
