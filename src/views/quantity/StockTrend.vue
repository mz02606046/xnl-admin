<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import echarts from "@/plugins/echarts";

const props = defineProps<{ points: { date: string; count: number }[] }>();
const container = ref<HTMLElement>();
let chart: ReturnType<typeof echarts.init>;
let observer: ResizeObserver;

function draw() {
  const styles = getComputedStyle(container.value);
  const labelColor = styles
    .getPropertyValue("--el-text-color-secondary")
    .trim();
  const lineColor = styles.getPropertyValue("--el-border-color-lighter").trim();
  chart?.setOption({
    color: ["#4284db"],
    animation: false,
    grid: { top: 16, right: 18, bottom: 12, left: 10, containLabel: true },
    tooltip: { trigger: "axis" },
    xAxis: {
      type: "category",
      data: props.points.map(point => point.date),
      axisLabel: { color: labelColor }
    },
    yAxis: {
      type: "value",
      minInterval: 1,
      axisLabel: { color: labelColor },
      splitLine: { lineStyle: { color: lineColor } }
    },
    series: [
      {
        type: "line",
        name: "存栏（头）",
        data: props.points.map(point => point.count),
        symbolSize: 5
      }
    ]
  });
}

onMounted(() => {
  chart = echarts.init(container.value);
  draw();
  observer = new ResizeObserver(() => chart.resize());
  observer.observe(container.value);
});
watch(() => props.points, draw);
onBeforeUnmount(() => {
  observer?.disconnect();
  chart?.dispose();
});
</script>

<template>
  <div
    ref="container"
    class="h-44 w-full"
    role="img"
    :aria-label="`存栏变化：${points.map(point => `${point.date} ${point.count}头`).join('，')}`"
  />
</template>
