# 课业日程

课业日程面向大学生，集中管理作业与考试的截止时间。支持账号注册与登录、任务增删改查、完成状态、搜索筛选与北京时间周统计。

提交版本为 **v1.0.1（versionCode 101）**。本次修复 BUG-02：对不存在或不属于当前账号的任务请求删除时，接口统一返回 404，原记录保留。

## 开发环境

| 工具 | 本次使用版本 |
| --- | --- |
| HBuilderX | 5.39.2026120809，含 uni-app Vue 3 编译插件 5.39.2026120713.2644 |
| 前端依赖 | HBuilderX 内置 uni-app、Vue 3.4.21、Vite 5.2.8 |
| 后端 | Node.js 24.14.0，自带 node:sqlite，无需安装第三方模块 |
| H5 | Windows、Chrome 159.0.8154.59 |
| 微信小程序 | Windows、微信开发者工具 2.02.2612042，基础库 3.18.2，使用 iPhone 14/15 Pro Max 模拟器 |

本工程为 HBuilderX 可视化工程。安装上述 uni-app 编译插件后，前端可直接在 HBuilderX 中运行。

## 从解压目录运行

1. 用 HBuilderX **文件 → 导入 → 从本地目录导入**，选择本 README 所在的 campus-deadline 文件夹。
2. 在同一文件夹打开终端，先用 node --version 确认 PATH 中是 Node.js 24，再执行 node server/server.cjs。服务默认监听 http://127.0.0.1:8787 ，首次启动在 server/data/ 自动创建 SQLite 数据库。访问 http://127.0.0.1:8787/api/health ，预期看到 {"ok":true}。
3. **H5**。在 HBuilderX 选择 **运行 → 运行到浏览器 → Chrome**。开发服务器把 /api 请求代理到本机 8787。打开页面后自行注册一个测试账号，再登录并新增一条任务。
4. **微信小程序**。先登录微信开发者工具，在 HBuilderX 选择 **运行 → 运行到小程序模拟器 → 微信开发者工具**。也可在开发者工具导入 HBuilderX 生成的 unpackage/dist/dev/mp-weixin 目录。使用有权限的 AppID，若当前账号无项目 AppID 的权限，可在 manifest.json 的 mp-weixin 中替换为本人有权限的测试 AppID 后重新编译。在开发者工具的 **详情 → 本地设置** 中确认已勾选“不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书”。模拟器访问 http://127.0.0.1:8787/api/tasks ，可以用 H5 注册的同一账号登录。
5. 两端依次执行 **登录 → 新建任务 → 标记完成 → 刷新**。用不同任务名称区分来源，另一端刷新后应能看到两条任务及其完成状态。同一台电脑上的两个端保持连接到同一后端。

开发模式下 vite.config.js 也会检查并启动本工程的后端。终端手动运行时，建议保持该终端打开，结束演示后可按 Ctrl+C 停止。8787 已被占用时，先确认当前监听进程属于哪个工程。若自行改端口，请同步调整 server/start-dev.cjs、manifest.json 的 H5 代理和 common/api.js 的小程序请求地址。

## 构建和发布准备

- 解压后，在 HBuilderX 导入 campus-deadline 源码目录，按下面的步骤生成 H5 和微信小程序构建文件。调试微信小程序前，先启动本机后端并使用有权调试的 AppID。
- **H5 构建**。在 HBuilderX 选择 **发行 → 网站-H5手机版**，产物默认位于 unpackage/dist/build/h5。部署时由 Web 服务提供静态文件，并将同源 /api 转发到 Node.js 服务。开发时的 Vite 代理随开发服务器运行，发布服务器需配置自己的转发规则。
- **微信小程序构建**。在 HBuilderX 选择 **发行 → 小程序-微信**，导入 unpackage/dist/build/mp-weixin 检查。源码当前配置用于本机模拟器。真机或正式发布时，需将 common/api.js 中的小程序端点改为可访问的 HTTPS 后端，并在微信平台配置 request 合法域名。
- 后端支持 CAMPUS_HOST 与 CAMPUS_PORT。默认绑定本机回环地址。本地配置、数据库和构建输出在运行或构建时生成。

## 代码与接口

| 位置 | 内容 |
| --- | --- |
| pages/auth.vue、dashboard.vue、editor.vue | 注册登录、任务列表与统计、任务编辑与删除 |
| common/api.js、common/schedule.js | 请求与会话、北京时间与任务状态 |
| pages.json、manifest.json、vite.config.js | 页面路由、多端配置、开发服务 |
| server/server.cjs、start-dev.cjs | HTTP 接口、SQLite 和本地开发启动 |

统一使用 POST /api/tasks。请求体包含 action 和 data。登录后通过 Authorization: Bearer <token> 传递会话令牌。

| action | 用途 |
| --- | --- |
| register、login、logout | 注册、登录、退出 |
| list、get | 游标分页和单条查询 |
| add、update、delete | 新增、修改、删除 |
| setCompleted | 标记完成或恢复待办 |

新增用 requestId 避免重复保存。任务的归属来自服务端会话。越权读取、修改及删除统一返回 404，不影响原记录。

解压后，报告及测试与演示材料位于 campus-deadline 的同级目录。图文材料给出了同一版本的具体复现步骤及对应结果。
