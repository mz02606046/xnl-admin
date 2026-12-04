<script setup lang="ts">
import { computed, ref, watch } from "vue";
import VideoFeed from "@/views/safety/VideoFeed.vue";
import {
  type DeviceTelemetryResult,
  type V10ZoneDevice,
  fmtNum
} from "./v10Data";

const props = defineProps<{
  visible: boolean;
  device: V10ZoneDevice | null;
  telemetry: DeviceTelemetryResult | null;
  stationName: string;
}>();

const emit = defineEmits<{
  (e: "update:visible", val: boolean): void;
}>();

const channel = ref<"main" | "right">("main");

watch(
  () => props.device,
  () => {
    channel.value = "main";
  }
);

const activeStream = computed(() => {
  if (!props.device) return undefined;
  if (channel.value === "right" && props.device.streamUrlRight) {
    return props.device.streamUrlRight;
  }
  return props.device.streamUrl || props.device.streamUrlRight;
});

const sparkLinePath = computed(() => {
  const pts = props.telemetry?.trendPoints ?? [];
  if (pts.length < 2) return "";
  const vals = pts.map(p => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  const w = 680;
  const h = 160;
  return pts
    .map(
      (p, i) =>
        `${i ? "L" : "M"}${((i / (pts.length - 1)) * w).toFixed(1)},${(
          h -
          12 -
          ((p.value - lo) / span) * (h - 24)
        ).toFixed(1)}`
    )
    .join(" ");
});

function close() {
  emit("update:visible", false);
}
</script>

<template>
  <div v-if="visible && device" class="v10-dev-backdrop" @click.self="close">
    <section class="v10-dev-modal panel">
      <header class="dm-head">
        <div>
          <span class="dm-zone"
            >{{ stationName }} · {{ device.zoneLabel }}</span
          >
          <h3>{{ device.name }}</h3>
        </div>
        <div class="dm-right">
          <template
            v-if="
              device.kind === 'camera' &&
              device.streamUrl &&
              device.streamUrlRight
            "
          >
            <button
              :class="{ on: channel === 'main' }"
              @click="channel = 'main'"
            >
              主通道 / 左路
            </button>
            <button
              :class="{ on: channel === 'right' }"
              @click="channel = 'right'"
            >
              副通道 / 右路
            </button>
          </template>
          <span class="dm-sn num">SN: {{ device.deviceSn }}</span>
          <button class="dm-close" @click="close">×</button>
        </div>
      </header>

      <div v-if="device.kind === 'camera'" class="dm-video-wrap">
        <VideoFeed
          :stream="activeStream"
          :status="device.status"
          :label="device.name"
        />
      </div>

      <div v-else class="dm-sensor-wrap">
        <div class="dm-kpi-row">
          <div class="dm-main-val">
            <small>{{ telemetry?.kindLabel || device.kindLabel }}</small>
            <b>{{ telemetry?.primaryValue ?? "—" }}</b>
            <em>{{ telemetry?.primaryUnit || "" }}</em>
            <p>{{ telemetry?.detailLine || "—" }}</p>
          </div>
          <div
            v-if="telemetry?.factors && telemetry.factors.length"
            class="dm-factor-grid"
          >
            <div
              v-for="f in telemetry.factors"
              :key="f.metric + (f.nodeId ?? '')"
              class="dm-factor-card"
            >
              <small>{{ f.metricName || f.metric }}</small>
              <b>{{ f.value != null ? fmtNum(f.value, 2) : "—" }}</b>
              <em>{{ f.unit || "" }}</em>
            </div>
          </div>
        </div>

        <div class="dm-chart-box">
          <div class="dm-chart-head">
            <span>{{ telemetry?.trendTitle || "历史监测趋势" }}</span>
            <small>{{ telemetry?.trendScale || "" }}</small>
          </div>
          <svg
            v-if="sparkLinePath"
            viewBox="0 0 680 160"
            preserveAspectRatio="none"
          >
            <path
              d="M0 16H680M0 80H680M0 144H680"
              stroke="rgba(96,204,255,.14)"
              stroke-dasharray="4 5"
            />
            <path
              :d="sparkLinePath"
              fill="none"
              stroke="#3fe0ff"
              stroke-width="2.4"
            />
          </svg>
          <div v-else class="dm-no-chart">当前设备暂无历史曲线采样点</div>
        </div>
      </div>

      <footer class="dm-foot">
        <span>
          安装位置：{{
            device.installLocation || device.penName || device.zoneLabel
          }}
        </span>
        <span>
          状态：{{
            device.online
              ? "在线运行"
              : device.status === 2
                ? "设备故障"
                : "离线"
          }}
          <template v-if="telemetry?.collectTime">
            · 更新于 {{ telemetry.collectTime }}
          </template>
        </span>
      </footer>
    </section>
  </div>
</template>

<style scoped lang="scss">
.v10-dev-backdrop {
  position: absolute;
  inset: 0;
  z-index: 85;
  background: rgba(2, 10, 18, 0.78);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}

.v10-dev-modal {
  width: 960px;
  max-width: 92vw;
  background: linear-gradient(170deg, #082235 0%, #041320 100%);
  border: 1px solid rgba(63, 224, 255, 0.5);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75);
}

.dm-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 20px;
  border-bottom: 1px solid rgba(96, 204, 255, 0.18);

  .dm-zone {
    display: block;
    font-size: 12px;
    color: var(--cy);
    letter-spacing: 1px;
  }

  h3 {
    font-size: 20px;
    margin-top: 2px;
  }

  .dm-right {
    display: flex;
    align-items: center;
    gap: 10px;

    button:not(.dm-close) {
      padding: 4px 10px;
      font-size: 12.5px;
      border: 1px solid rgba(96, 204, 255, 0.35);
      color: #bfefff;

      &.on,
      &:hover {
        border-color: var(--cy);
        color: #fff;
        background: rgba(63, 224, 255, 0.2);
      }
    }

    .dm-sn {
      font-size: 13px;
      color: var(--mu);
    }

    .dm-close {
      font-size: 26px;
      color: var(--mu);
      padding: 0 4px;

      &:hover {
        color: #fff;
      }
    }
  }
}

.dm-video-wrap {
  height: 510px;
  background: #000;
  position: relative;
}

.dm-sensor-wrap {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.dm-kpi-row {
  display: flex;
  gap: 16px;
  align-items: stretch;
}

.dm-main-val {
  min-width: 260px;
  padding: 14px 16px;
  background: rgba(96, 204, 255, 0.06);
  border: 1px solid rgba(96, 204, 255, 0.18);

  small {
    display: block;
    font-size: 12.5px;
    color: var(--mu);
  }

  b {
    font: 600 48px/1.1 var(--num);
    color: #fff;
  }

  em {
    font-style: normal;
    font-size: 15px;
    color: var(--mu);
    margin-left: 6px;
  }

  p {
    margin-top: 6px;
    font-size: 12.5px;
    color: #b7d6e8;
  }
}

.dm-factor-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(135px, 1fr));
  gap: 10px;
}

.dm-factor-card {
  padding: 10px 12px;
  background: rgba(96, 204, 255, 0.05);
  border-top: 2px solid var(--teal);

  small {
    display: block;
    font-size: 12px;
    color: var(--mu);
  }

  b {
    font: 600 28px/1.15 var(--num);
    color: #fff;
  }

  em {
    font-style: normal;
    font-size: 12px;
    color: var(--mu);
    margin-left: 4px;
  }
}

.dm-chart-box {
  padding: 12px 16px;
  background: rgba(4, 18, 30, 0.7);
  border: 1px solid rgba(96, 204, 255, 0.14);

  .dm-chart-head {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: var(--mu);
    margin-bottom: 8px;
  }

  svg {
    display: block;
    width: 100%;
    height: 160px;
  }

  .dm-no-chart {
    height: 120px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--mu);
    font-size: 13px;
  }
}

.dm-foot {
  display: flex;
  justify-content: space-between;
  padding: 10px 20px;
  font-size: 12.5px;
  color: var(--mu);
  border-top: 1px solid rgba(96, 204, 255, 0.14);
  background: rgba(5, 22, 36, 0.85);
}
</style>
