# 微信授权版设计

## 背景

老师要求取消原来的“无登录 / 无后端 / 不收集个人信息”红线,改为支持所有人用微信注册登录游戏。

当前可交付版本仍保留“未登录也能本机练习”的兜底。微信授权版作为正式线上版本,采用老师确认的协作结构:

```text
本地 React 项目
  -> git push
GitHub 私有仓库
  -> Codex / Howl 修改代码,开分支或 PR
老师检查确认
  -> merge 到 main
GitHub Actions 自动构建
  ->
腾讯云 CloudBase 静态网站托管 + 云函数 + 数据库
  ->
老师同学访问固定链接
```

## 最小目标

- 学生在微信里打开游戏链接。
- 点击“微信登录”后跳转微信网页授权。
- CloudBase HTTP 云函数用微信返回的 `code` 换取 `openid`。
- 前端保存短期登录令牌,显示登录状态。
- 学习进度、错题、成就可手动同步到云端。
- 没有微信配置或数据库未就绪时,游戏不白屏,仍可本地玩。

## 架构

前端:

- 新增登录状态面板。
- 新增 `/auth/callback` 页面接收授权结果。
- 新增云同步工具,将本地学习数据打包后提交到 `/api/progress`。
- 保留本地 `localStorage` 作为离线和兜底存档。
- 支持 `VITE_API_BASE`,允许前端与云函数不同域名部署。

CloudBase:

- `/api/wechat-start`: 生成微信授权跳转链接。
- `/api/wechat-callback`: 接收微信 `code`,换取 `openid`,签发站内 session token。
- `/api/progress`: 按 `openid` 保存和读取学习数据。
- `/api/health`: 检查微信配置和 KV 绑定状态。

云存储:

- 使用 CloudBase 数据库集合 `bio_game_saves`。
- 文档 id 使用微信 `openid`;文档里只保存游戏进度快照和更新时间。
- 不保存姓名、班级、学号、手机号。

GitHub Actions:

- push 到 `main` 后自动部署 CloudBase 云函数和前端静态网站。
- GitHub Secrets 保存腾讯云密钥、CloudBase 环境 id 和可选的 API 地址。

## 必填线上配置

- `WECHAT_APPID`
- `WECHAT_APPSECRET`
- `SESSION_SECRET`
- `FRONTEND_ORIGIN`
- 微信网页授权回调域名
- CloudBase 环境 id
- CloudBase 数据库集合 `bio_game_saves`
- GitHub Secrets:`TCB_SECRET_ID`、`TCB_SECRET_KEY`、`CLOUDBASE_ENV_ID`

可选配置:

- `WECHAT_SCOPE`,默认 `snsapi_base`。
- `WECHAT_REDIRECT_URI`,默认取当前域名下的 `/api/wechat-callback`。
- `VITE_API_BASE`,当前端与云函数不是同一个域名时填写。

## 风险和边界

- 当前没有真实微信 AppID/AppSecret,只能完成代码和 mock 流程。
- 微信网页授权通常要求游戏链接在微信内打开;若要普通浏览器扫码登录,需要另接微信开放平台扫码登录。
- 未配置 CloudBase 数据库或函数环境变量时,云同步接口会返回错误,前端继续本地存档。
- 这不是单纯静态网站,正式发布必须同时部署 `bio-game-react/dist` 和 `cloudfunctions/api`。
