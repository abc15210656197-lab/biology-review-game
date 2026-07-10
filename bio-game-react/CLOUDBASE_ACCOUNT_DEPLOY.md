# 账号云存档版 CloudBase 发布说明

当前正式方向是“用户名 + 密码自建账号 + CloudBase 云端存档”。微信授权版文档保留为历史参考,不作为当前发布入口。

## 已实现内容

- 前端未配置 `VITE_API_BASE` 时继续走本地“假云端”,方便演示和离线练习。
- 配置 `VITE_API_BASE` 后,前端请求真实 CloudBase HTTP 云函数。
- 云函数位于 `cloudfunctions/api/`,已从旧微信接口改为用户名密码账号接口。
- 题库已同步到 `cloudfunctions/api/data/`,云函数可直接提供题包和题库统计。
- GitHub Actions 已加入题库同步检查和后端契约自测。

## 部署内容

- 前端:`bio-game-react/`
- 云函数:`cloudfunctions/api/`
- 数据库集合:
  - `bio_game_users`:账号资料,只保存用户名、密码哈希、创建/更新时间。
  - `bio_game_sessions`:登录令牌哈希、用户 id、过期时间。
  - `bio_game_saves`:学习进度 snapshot。

不保存姓名、班级、学号、手机号。

## 前端调用接口

把 `VITE_API_BASE` 配成 CloudBase HTTP 云函数的 `/api` 地址后,前端会请求:

```text
POST /register
POST /login
GET  /progress
POST /progress
```

返回字段与本地 mock 保持一致:

```json
{
  "ok": true,
  "token": "登录令牌",
  "userId": "云端用户 id",
  "username": "学生自选用户名"
}
```

## 题库接口

题库接口用于后续教师页、调试页或前端动态题包。当前题目仍是草稿,需要老师终审。

```text
GET /question-pack       返回 chapters/questions/achievements + 统计
GET /chapters            返回章节和关卡
GET /questions           返回题目,支持 chapterId/levelId/difficulty/type/id 筛选
GET /questions/:id       返回单题
GET /question-stats      返回题量统计和校验提示
GET /health              返回账号模式、集合名、题库数量
```

## 安全和限制

- 用户名:2-20 个中文、字母、数字、下划线或短横线。
- 密码:4-40 位。
- 密码不明文保存,云函数用 Node `crypto.scrypt` 加盐哈希。
- 登录令牌只返回给浏览器本机保存;数据库只保存令牌哈希。
- 云存档 snapshot 上限为 250KB。
- 允许跨域来源默认使用 `*`;正式发布可用 `CORS_ORIGIN` 或 `FRONTEND_ORIGIN` 收窄。

## GitHub Actions

仓库已有 `.github/workflows/deploy-cloudbase.yml`。在 GitHub Secrets 配置:

```text
TCB_SECRET_ID
TCB_SECRET_KEY
CLOUDBASE_ENV_ID
VITE_API_BASE
```

合并到 `main` 后,Actions 会:

1. 登录 CloudBase。
2. 检查前端题库与云函数题库同步。
3. 运行后端接口契约自测。
4. 部署 `api` HTTP 云函数到 `/api`。
5. 构建并部署前端静态网站。

## 本地验收命令

在项目根目录或对应子目录运行:

```text
node cloudfunctions/api/backend-contract.test.cjs
npm.cmd run check:questions
npm.cmd run build
```

## 发布后验收

- 注册新账号后可以登录。
- 上传进度后,清空本机存档再读取云端,进度能恢复。
- 错密码会被拒绝。
- `GET /api/question-stats` 返回 7 关、30 题。
- 未登录状态仍可本机练习。
