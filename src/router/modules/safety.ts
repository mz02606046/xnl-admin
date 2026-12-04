export default {
  path: "/safety",
  name: "SafetyMonitor",
  component: () => import("@/layout/index.vue"),
  meta: { title: "安全生产监管", icon: "ri/shield-check-line", rank: 3 },
  children: [
    {
      path: "/monitor/video",
      name: "LiveVideo",
      component: () => import("@/views/safety/LiveVideo.vue"),
      meta: {
        title: "实时视频",
        permission: "monitor:video:query",
        showParent: true
      }
    },
    {
      path: "/monitor/work",
      name: "WorkRecognition",
      component: () => import("@/views/safety/WorkRecognition.vue"),
      meta: {
        title: "作业监管识别",
        permission: "monitor:work:query",
        showParent: true
      }
    },
    {
      path: "/monitor/work-order",
      name: "SafetyOrders",
      component: () => import("@/views/safety/SafetyOrders.vue"),
      meta: {
        title: "安全隐患工单",
        permission: "monitor:workOrder:query",
        showParent: true
      }
    }
  ]
} satisfies RouteConfigsTable;
