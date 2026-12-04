# 小农侣后台前端

基于 pure-admin-thin 6.2.0 初始化，官方来源：https://github.com/pure-admin/pure-admin-thin ，基线提交 `f0ff132`。采用 Vue 3、TypeScript、Element Plus 和 Vite。

## 本机启动

```sh
cd /Users/mazhengxi/常用文档/小农侣/project/xnl-admin
./pnpmw dev --host 127.0.0.1
```

先启动 `pig-governance` 后端，再打开 http://localhost:8848 ，使用后端账号登录。开发环境的 `/api` 默认代理到 `http://127.0.0.1:8080`，可在 `.env.development.local` 中设置 `VITE_API_PROXY_TARGET` 覆盖。

`pnpmw` 优先使用当前项目 `.tools/` 中的独立 Node 22.14.0 和 pnpm 10.11.0，不修改其他项目的 Node 环境。`.tools/` 不纳入 Git。

## 检查与构建

```sh
./pnpmw typecheck
./pnpmw build
```

构建产物位于 `dist/`。

其他电脑可先通过 `nvm install`、`nvm use` 使用 `.nvmrc` 指定的 Node，然后安装 pnpm 10.11.0，执行 `pnpm install --frozen-lockfile` 和 `pnpm dev`。

## 当前范围与后端接入

登录使用 `pig-governance` 的 `POST /api/auth/login`，并根据后端返回的角色和权限初始化用户会话。首次登录或密码过期时，页面会要求先修改密码。会话失效后需要重新登录。

部署 `dist/` 时，在静态站点的同一域名下将 `/api/` 反向代理至 `pig-governance`，转发时保留 `/api/` 路径。
如果后端使用本地磁盘存储监管影像，同样将 `/files/` 反向代理至后端。

菜单和页面仍使用前端模板，动态示例路由由 `/get-async-routes` 提供。

上游说明见 [README.upstream.md](README.upstream.md)。保留原项目 MIT 许可证。
