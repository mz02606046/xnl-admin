<script setup lang="ts">
import { computed, ref, watch } from "vue";
import VideoOffIcon from "~icons/ri/video-off-line";
import { mediaLink } from "@/views/quantity/format";

const props = defineProps<{
  stream?: string;
  status?: number;
  label: string;
}>();

const url = computed(() => {
  const link = mediaLink(props.stream);
  return link ? new URL(link) : undefined;
});
const native = computed(
  () => url.value && /\.(m3u8|mp4|webm|ogg)$/i.test(url.value.pathname)
);
const playerUrl = computed(() => {
  if (!url.value) return undefined;

  const player = new URL(url.value);
  if (
    player.pathname.endsWith("/play.html") &&
    player.searchParams.has("serial") &&
    player.searchParams.has("code")
  ) {
    // LiveGBS 的嵌入模式只呈现播放器，保留原有设备与通道配置。
    for (const [key, value] of Object.entries({
      aspect: "fullscreen",
      stretch: "yes",
      autoplay: "yes",
      muted: "yes",
      header: "no",
      footer: "no",
      share: "no",
      controls: "no",
      ptz: "no",
      talk: "no"
    })) {
      player.searchParams.set(key, value);
    }
  }
  return player.href;
});
const sandbox = computed(() =>
  url.value && url.value.origin !== window.location.origin
    ? "allow-scripts allow-same-origin"
    : "allow-scripts"
);
const failed = ref(false);
watch(
  () => [props.stream, props.status],
  () => {
    failed.value = false;
  }
);
const unavailable = computed(() => {
  if (props.status === 0 || props.status === 2) return "无信号";
  if (!props.stream) return "未配置播放地址";
  if (!url.value) return "当前流地址无法在浏览器播放";
  if (failed.value) return "视频播放失败";
  return "";
});
</script>

<template>
  <div
    class="relative grid size-full min-w-0 place-items-center overflow-hidden bg-black text-slate-100"
  >
    <div
      v-if="unavailable"
      class="grid justify-items-center gap-2 p-3 text-center text-sm"
    >
      <VideoOffIcon class="text-2xl" aria-hidden="true" />
      <span>{{ unavailable }}</span>
    </div>
    <video
      v-else-if="native"
      :src="url?.href"
      :aria-label="label"
      class="pointer-events-none absolute inset-0 size-full"
      autoplay
      muted
      playsinline
      @error="failed = true"
    />
    <iframe
      v-else
      :src="playerUrl"
      :title="label"
      :sandbox="sandbox"
      class="pointer-events-none absolute inset-0 size-full border-0"
      scrolling="no"
      tabindex="-1"
      inert
      allow="autoplay"
    />
  </div>
</template>
