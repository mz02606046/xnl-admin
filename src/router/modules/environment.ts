export default {
  path: "/environment",
  name: "EnvironmentMonitor",
  component: () => import("@/layout/index.vue"),
  meta: { title: "环保闭环", icon: "ri/leaf-line", rank: 4 },
  children: [
    {
      path: "/monitor/air",
      name: "AirMonitoring",
      component: () => import("@/views/environment/AirMonitoring.vue"),
      meta: {
        title: "空气污染监测",
        permission: "monitor:air:query",
        showParent: true
      }
    },
    {
      path: "/monitor/sewage",
      name: "SewageMonitoring",
      component: () => import("@/views/environment/SewageMonitoring.vue"),
      meta: {
        title: "排污监测",
        permission: "monitor:sewage:query",
        showParent: true
      }
    },
    {
      path: "/monitor/alert",
      name: "EnvironmentAlerts",
      component: () => import("@/views/environment/EnvironmentAlerts.vue"),
      meta: {
        title: "环境预警",
        permission: "monitor:alert:query",
        showParent: true
      }
    },
    {
      path: "/data/env-report",
      name: "EnvironmentReports",
      component: () => import("@/views/environment/EnvironmentReports.vue"),
      meta: {
        title: "环保电子台账",
        permission: "monitor:report:query",
        showParent: true
      }
    }
  ]
} satisfies RouteConfigsTable;
