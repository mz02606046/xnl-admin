<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import echarts from "@/plugins/echarts";

const props = defineProps<{
  points: { time: string; value: number }[];
  label: string;
  unit: string;
}>();
const container = ref<HTMLElement>();
let chart: ReturnType<typeof echarts.init>;
let resize: ResizeObserver;

function draw() {
  chart?.setOption({
    animation: false,
    color: ["#4284db"],
    grid: { top: 20, right: 22, bottom: 12, left: 12, containLabel: true },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: props.points.map(p => p.time.slice(5, 16))
    },
    yAxis: { type: "value", scale: true, name: props.unit },
    tooltip: {
      trigger: "axis",
      valueFormatter: value => `${value} ${props.unit}`
    },
    series: [
      {
        name: props.label,
        type: "line",
        data: props.points.map(p => p.value),
        showSymbol: props.points.length < 20
      }
    ]
  });
}

onMounted(() => {
  chart = echarts.init(container.value);
  resize = new ResizeObserver(() => chart.resize());
  resize.observe(container.value);
  draw();
});
watch(() => [props.points, props.label, props.unit], draw);
onBeforeUnmount(() => {
  resize?.disconnect();
  chart?.dispose();
});
</script>

<template>
  <div
    ref="container"
    class="h-56 w-full"
    role="img"
    :aria-label="`${label}近24小时趋势`"
  />
</template>
