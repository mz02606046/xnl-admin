<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { type VideoPoint, getVideoPoints } from "@/api/safety";
import { getApiErrorMessage } from "@/api/result";
import VideoFeed from "./VideoFeed.vue";

defineOptions({ name: "LiveVideo" });

const points = shallowRef<VideoPoint[]>([]);
const loading = ref(false);
const error = ref("");
const draftFarm = ref<number>();
const draftPosition = ref("");
const farmId = ref<number>();
const position = ref("");
const page = ref(1);
type Tile = { key: string; point: VideoPoint; channel?: "main" | "right" };
const positionOf = (point: VideoPoint) =>
  point.installLocation || point.penName || "未标注位置";
const titleOf = (point: VideoPoint) =>
  point.deviceName || point.deviceSn || `摄像头 #${point.deviceId}`;
const farms = computed(
  () =>
    new Map(
      points.value.map(point => [
        point.farmId,
        point.farmName || `养殖场 #${point.farmId}`
      ])
    )
);
const positions = computed(() =>
  [
    ...new Set(
      points.value
        .filter(point => !draftFarm.value || point.farmId === draftFarm.value)
        .map(positionOf)
    )
  ].sort()
);
const filtered = computed(() =>
  points.value.filter(
    point =>
      (!farmId.value || point.farmId === farmId.value) &&
      (!position.value || positionOf(point) === position.value)
  )
);
const pageSize = 4;
const feeds = computed(() =>
  filtered.value.flatMap<Tile>(point => {
    if (point.streamUrl && point.streamUrlRight) {
      return [
        { key: `${point.deviceId}-main`, point, channel: "main" },
        { key: `${point.deviceId}-right`, point, channel: "right" }
      ];
    }
    return [{ key: String(point.deviceId), point }];
  })
);
const tiles = computed(() =>
  feeds.value.slice((page.value - 1) * pageSize, page.value * pageSize)
);
const emptySlots = computed(() =>
  tiles.value.length ? pageSize - tiles.value.length : 0
);
const tileTitle = ({ point, channel }: Tile) =>
  `${titleOf(point)}${channel ? (channel === "main" ? " · 左路" : " · 右路") : ""}`;
function tileStream({ point, channel }: Tile) {
  if (channel === "right") return point.streamUrlRight;
  return point.streamUrl || point.streamUrlRight;
}
watch(draftFarm, () => {
  draftPosition.value = "";
});
watch(feeds, rows => {
  page.value = Math.min(
    page.value,
    Math.max(1, Math.ceil(rows.length / pageSize))
  );
});

async function load() {
  loading.value = true;
  error.value = "";
  try {
    points.value = await getVideoPoints();
  } catch (cause) {
    error.value = getApiErrorMessage(cause, "摄像头点位加载失败");
  } finally {
    loading.value = false;
  }
}

function search() {
  farmId.value = draftFarm.value;
  position.value = draftPosition.value;
  page.value = 1;
}

function reset() {
  draftFarm.value = undefined;
  draftPosition.value = "";
  search();
}

onMounted(load);
</script>

<template>
  <main class="grid min-w-0 gap-2 p-2 md:p-3">
    <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h1 class="text-base font-semibold">实时视频</h1>
      <el-form class="video-filters" inline @submit.prevent="search">
        <el-form-item label="养殖场">
          <el-select
            v-model="draftFarm"
            clearable
            filterable
            class="w-40!"
            placeholder="全部养殖场"
          >
            <el-option
              v-for="[id, name] in farms"
              :key="id"
              :label="name"
              :value="id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="监控位置">
          <el-select
            v-model="draftPosition"
            clearable
            filterable
            class="w-36!"
            placeholder="全部位置"
          >
            <el-option
              v-for="name in positions"
              :key="name"
              :label="name"
              :value="name"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary">查询</el-button>
          <el-button @click="reset">重置</el-button>
          <el-button :loading="loading" @click="load">刷新点位</el-button>
        </el-form-item>
      </el-form>
    </header>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />

    <div v-loading="loading" class="video-wall">
      <div v-for="tile in tiles" :key="tile.key" class="wall-tile">
        <VideoFeed
          :stream="tileStream(tile)"
          :status="tile.point.status"
          :label="tileTitle(tile)"
        />
        <span
          class="wall-caption"
          :title="
            [
              tileTitle(tile),
              farms.get(tile.point.farmId),
              positionOf(tile.point),
              tile.point.deviceSn
            ]
              .filter(Boolean)
              .join(' · ')
          "
        >
          {{ tileTitle(tile) }}
        </span>
      </div>
      <div
        v-for="slot in emptySlots"
        :key="`empty-${slot}`"
        aria-hidden="true"
        class="wall-tile"
      />
      <p
        v-if="!loading && !tiles.length"
        class="col-span-full place-self-center p-4 text-center text-sm text-slate-300"
      >
        {{ error ? "摄像头点位加载失败" : "暂无符合条件的摄像头" }}
      </p>
    </div>
    <div v-if="feeds.length > pageSize" class="overflow-x-auto">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="feeds.length"
        layout="prev, pager, next"
      />
    </div>
  </main>
</template>

<style scoped>
.video-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}

.video-filters :deep(.el-form-item) {
  margin: 0;
}

.video-wall {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  min-height: 160px;
  padding: 4px;
  background: #111925;
  border-radius: 6px;
}

.wall-tile {
  position: relative;
  min-width: 0;
  min-height: 0;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #000;
  border: 1px solid #27364b;
  border-radius: 4px;
}

.wall-caption {
  position: absolute;
  top: 8px;
  right: 8px;
  max-width: calc(100% - 16px);
  padding: 4px 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  color: #f0f5ff;
  white-space: nowrap;
  pointer-events: none;
  background: #101925e8;
  border: 1px solid #43556e;
  border-radius: 4px;
}

@media (width >= 640px) {
  .video-wall {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width >= 1024px) {
  .video-wall {
    grid-template-rows: repeat(2, minmax(0, 1fr));
    height: max(300px, calc(100dvh - 185px));
  }

  .wall-tile {
    aspect-ratio: auto;
  }
}
</style>
