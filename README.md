# 课业日程（Campus Deadline）

面向大学生的作业与考试截止时间管理应用。基于 uni-app（Vue 3）实现 H5 与微信小程序双端，后端为 Node.js 24 + SQLite 自建服务。同一账号在两端看到同一份任务数据。

## 功能

- 注册、登录、退出；会话令牌鉴权，受限页面自动跳转登录
- 作业/考试任务的新增、查看、修改、删除（requestId 幂等，防重复提交）
- 截止状态：剩余时间、已逾期、已完成；本周统计（按北京时间周一 0 点切周）
- 关键字搜索；按课程、类型、状态组合筛选
- 客户端 + 服务端双重输入校验；断网提示与重试；401 自动回到登录页
- 数据按账号隔离，任务仅本人可读写

## 技术栈

- 前端：uni-app（Vue 3）、Vite
- 后端：Node.js v24（内置 `node:sqlite` 模块）、SQLite（WAL 模式）
- 目标端：H5、微信小程序

## 目录结构

```
├─ pages/            # 页面：auth 登录注册、dashboard 任务首页、editor 任务编辑
├─ common/           # api.js 请求与会话封装；schedule.js 北京时间与状态计算
├─ App.vue           # 全局样式
├─ main.js           # 应用入口
├─ pages.json        # 页面注册与导航配置
├─ manifest.json     # H5 / 微信小程序配置
├─ vite.config.js    # 开发运行配置（开发模式下自动拉起后端）
└─ server/           # server.cjs 后端服务；start-dev.cjs 开发联动脚本
```

## 本地运行

1. 启动后端（二选一）：
   - 在工程目录执行 `node server/server.cjs`，默认监听 `http://127.0.0.1:8787`，首次运行自动在 `server/data` 建库；
   - 或直接用 HBuilderX 运行工程，`vite.config.js` 的插件会在开发模式下自动启动后端。
2. 运行前端：用 HBuilderX 导入本工程，运行到浏览器（H5）或微信开发者工具（小程序）。
   - H5：开发服务器将 `/api` 代理到 `127.0.0.1:8787`；
   - 微信小程序：`common/api.js` 通过条件编译使用本机 HTTP 地址，开发工具中需关闭合法域名校验。

> 说明：`server/data/` 数据库文件与 `unpackage/` 构建产物不入库，首次运行自动生成。

## 接口约定

前端统一请求 `POST /api/tasks`，请求体为 `{ action, data }`，登录后用 `Authorization: Bearer <token>` 携带会话：

| action | 说明 |
| --- | --- |
| register / login / logout | 注册、登录、退出 |
| list / get | 游标分页查询 / 单条查询 |
| add / update / delete | 新增（requestId 幂等）/ 修改 / 删除 |
| setCompleted | 标记完成或恢复待办 |

## 版本

v1.0.0（versionCode 100）
