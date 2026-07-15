# Cloudflare 账号后端部署与维护

## 当前线上资源

- 固定网址：<https://biology-review-game.pages.dev/>
- Pages 项目：`biology-review-game`
- 生产 D1：`biology-review-game-prod`（`814cc5d7-a6c7-4eb0-ab09-7078d77e33cc`）
- 预览 D1：`biology-review-game-preview`（`75a1e803-3cc4-48b5-a615-d61db7e7500e`）
- 历史 Turnstile 资源：`biology-review-game-login`（当前账号流程不再引用，暂不删除）
- 代码来源：GitHub 私有仓库 `main` 分支；Cloudflare Pages 在推送后自动构建发布。

D1 标识是公开配置，不是密码。真正的密钥只保存在 Cloudflare Secrets 和未提交的 `.dev.vars` 中。

## 已上线功能

- 访客模式不登录也能完整游戏，本机存档继续保留。
- 学生使用唯一昵称注册和登录，可选填仅用于人工辅助找回的学籍号，并支持恢复码找回、云存档和入班；不采集姓名。
- 登录、注册和恢复码找回均不加载 Turnstile；后端分别按 IP 与昵称哈希限流，登录成功后清除该昵称的失败计数。
- 老师和工程师注册统一使用固定邀请码 `123456`，该代码可重复使用；登录已有账号时不再输入邀请码。
- 老师建班、发班级邀请码、布置关卡任务、查看最小化班级汇总。
- 工程师查看无个人资料的系统健康汇总。
- owner 可查看并复制老师/工程师通用邀请码、查看脱敏账号列表、冻结/恢复非 owner 账号。
- 修改密码后撤销全部旧会话；所有写接口同时校验安全 Cookie、来源和 CSRF。
- 三个角色的密码均只要求非空，不设最低位数，最多 128 个字符；界面仍提醒不要复用其他账号密码。
- 账号面板按需加载，后台会话状态与 DNA Canvas 隔离；账号网络请求不会阻塞首页动画，也不会触发整张画布重绘。

阶段 D 的服务器判分、可信错题统计和正式排行榜尚未上线。当前前端成绩只能作为练习记录。

## 所有者账号

所有者使用登录页中的“工程师”选项卡登录；页面不会单独显示 owner 入口。首次创建后的登录信息和一次性恢复码位于本机忽略目录：

`D:\生物游戏\artifacts\账号后端\系统所有者凭据.txt`

该文件不进入 Git。生产环境已删除 `OWNER_BOOTSTRAP_TOKEN`，首次创建接口不能再次使用。

## 本地开发

1. 以 `.dev.vars.example` 为模板创建不提交的 `.dev.vars`。
2. 安装依赖并应用本地迁移：

```powershell
npm.cmd install
npx.cmd wrangler d1 migrations apply DB --local
npm.cmd run cf:dev
```

本地账号测试不需要 Turnstile 站点密钥；旧组件和历史资源没有活动引用。

## 数据库迁移

先在本地和预览验证，再应用生产：

```powershell
npx.cmd wrangler d1 migrations apply DB --local
npx.cmd wrangler d1 migrations apply DB --env preview --remote
npx.cmd wrangler d1 migrations apply biology-review-game-prod --remote
```

当前迁移：

- `0001_account_backend.sql`：账号、会话、恢复码、云存档、审计和后续答题表。
- `0002_teacher_tools.sql`：班级、班级邀请码、成员关系和任务。

迁移只向前追加，不直接删除生产表或字段。

## 生产密钥

Cloudflare 项目需要以下 Secrets，值不得写入文档、GitHub Actions 日志或前端变量：

- `PASSWORD_PEPPER`
- `CSRF_SECRET`
- `INVITE_HMAC_SECRET`
- `RECOVERY_HMAC_SECRET`
- `PII_ENCRYPTION_KEY`
- `PII_HMAC_SECRET`
- `RATE_LIMIT_SECRET`

旧 `TURNSTILE_SECRET_KEY` 即使仍存在于 Cloudflare Secrets 中也不会被当前代码读取；暂不要求删除，以便保留历史回滚能力。

修改密钥前必须先设计轮换兼容期；直接替换 pepper 或加密密钥会让旧密码或旧资料失效。

## 发布与验证

提交前运行：

```powershell
npm.cmd run check:questions
npm.cmd run check:backend
npm.cmd run check:secrets
npm.cmd run build
```

推送 `main` 后由 Cloudflare Pages 自动发布。必要时可以手动部署已验证的 `dist`：

```powershell
npx.cmd wrangler pages deploy dist --project-name biology-review-game --branch main
```

发布后至少检查：

- `/api/v1/health` 返回数据库已连接且鉴权已配置。
- 访客游戏不受登录服务影响。
- 登录、注册和恢复码找回均不请求 `challenges.cloudflare.com`；连续失败应返回限流提示，不出现验证循环。
- 学生以唯一昵称完成注册、上传、读取、退出和恢复码找回；注册表单不含登录名或姓名字段。
- 老师不能读取另一位老师的班级 id。
- 工程师健康接口不含学籍号、旧登录名或答题详情。

## 回滚与国内访问

代码问题优先回滚 Pages 部署；数据库采用向前兼容修复，不执行破坏性回退。Cloudflare 普通 Pages 在技术上已经可用，但中国大陆访问质量必须用真实校园网、移动数据等至少两个网络单独验收。若不稳定，保留同一 `/api/v1` 合同迁移到 CloudBase 或其他国内云。
