export default {
  path: "/system",
  name: "System",
  component: () => import("@/layout/index.vue"),
  meta: { title: "系统管理", icon: "ri/settings-3-line", rank: 20 },
  children: [
    {
      path: "/system/org",
      name: "SystemOrg",
      component: () => import("@/views/system/org/index.vue"),
      meta: {
        title: "机构管理",
        permission: "system:org:query",
        showParent: true
      }
    },
    {
      path: "/system/user",
      name: "SystemUser",
      component: () => import("@/views/system/user/index.vue"),
      meta: {
        title: "用户管理",
        permission: "system:user:query",
        showParent: true
      }
    },
    {
      path: "/system/role",
      name: "SystemRole",
      component: () => import("@/views/system/role/index.vue"),
      meta: {
        title: "角色权限管理",
        permission: "system:role:query",
        showParent: true
      }
    }
  ]
} satisfies RouteConfigsTable;
