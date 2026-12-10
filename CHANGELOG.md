# 变更记录

## v0.1.0 — 2026-12-10

- **类型**：新增（New）
- **摘要**：新建本地中文像素图搜索网站。复用 `nativejie/pixel-search-zh` 的索引引擎与 1,409,404 张 CC0 像素图数据；输入中文返回关联图片网格，支持语义查词、关键词高亮与放大预览。
- **影响文件**：
  - `core.mjs`（新增）：加载上游引擎与数据，实现中英查词、语义搜索、sprite PNG 编码。
  - `server.mjs`（新增）：Node 内置 HTTP 服务，提供 `/`、`/api/health`、`/api/search`、`/sprite.png` 接口，默认监听 127.0.0.1:8765。
  - `public/index.html`（新增）：搜索页面与图片网格展示。
  - `CHANGELOG.md`（新增）：本记录。
- **验证结果**：
  - 上游核实：`data/manifest.json` 中 `catalog_sprites = 1409404`、`dataset_sprites = 1409404`，与 README 声明的 1,409,404 张一致。
  - 原始数据：仓库克隆至 `E:\apps\pixel-search-zh`，共 5528 个文件，data 目录 189MB、5506 个分页文件。
  - 接口验证：`/api/health` 返回 1,409,404；`/api/search?q=骷髅兵&n=3` 转译 "skeleton soldier"，匹配 2038 张，耗时 8ms；`/sprite.png` 返回 200 image/png。
  - 页面验证：无头浏览器输入「红色的龙」→ 英文 "red dragon"，匹配 582 张，展示 48 张像素图，图片正常渲染，耗时 29ms。
- **提交哈希**：`be40becf3f2c91b3646acfe7466e3c18548bcb26`（代码首次提交）
- **Gitee 推送结果**：成功 — https://gitee.com/XueZhouYiWangYY/pixel-search-web （main 分支）
- **Gitea 推送结果**：未完成 — 拾光坞 Gitea `http://192.168.1.6:60300` 主机可 ping 通但 60300/3000/80/22 端口均不监听（TCP 连接失败），服务当前不可用；保存待推送，待服务恢复后执行 `git push gitea main`（需先 `git remote add gitea http://192.168.1.6:60300/admin/pixel-search-web.git`）。
- **GitHub 尝试结果**：成功 — https://github.com/alwynhe/pixel-search-web （main 分支，经 gh CLI 创建）
