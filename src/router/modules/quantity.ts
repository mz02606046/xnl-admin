export default {
  path: "/monitor",
  name: "QuantityMonitor",
  component: () => import("@/layout/index.vue"),
  meta: { title: "养殖数量监管", icon: "ri/bar-chart-box-line", rank: 2 },
  children: [
    {
      path: "/monitor/entry-exit",
      name: "EntryExitMonitor",
      component: () => import("@/views/quantity/entry.vue"),
      meta: {
        title: "进出栏监管",
        permission: "monitor:entryExit:query",
        showParent: true
      }
    },
    {
      path: "/monitor/stock",
      name: "StockMonitor",
      component: () => import("@/views/quantity/stock.vue"),
      meta: {
        title: "存栏监管",
        permission: "monitor:stock:query",
        showParent: true
      }
    }
  ]
} satisfies RouteConfigsTable;
