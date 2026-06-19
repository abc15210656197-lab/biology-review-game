# 微信授权版 CloudBase 发布说明

这个版本不是单纯静态网页。正式发布需要同时部署:

- `bio-game-react/` 前端静态网站
- `cloudfunctions/api/` CloudBase HTTP 云函数
- CloudBase 数据库集合 `bio_game_saves`

## 1. 腾讯云 CloudBase 准备

在 CloudBase 控制台创建一个环境,开启:

- 静态网站托管
- 云函数
- 云数据库

创建数据库集合:

```text
bio_game_saves
```

数据库不要给前端开放直接读写权限,读写由云函数完成。

## 2. 微信授权准备

本项目当前实现的是“微信网页授权”,适合学生在微信里打开游戏链接后授权登录。

需要准备:

- 微信公众号或可用的网页授权 AppID
- `WECHAT_APPID`
- `WECHAT_APPSECRET`
- 微信公众平台里配置“网页授权回调域名”

推荐回调地址:

```text
https://你的正式域名/api/wechat-callback
```

如果 CloudBase 给云函数单独域名,则把该完整地址写入云函数环境变量 `WECHAT_REDIRECT_URI`。

## 3. CloudBase 云函数环境变量

给 `api` 云函数配置:

```text
WECHAT_APPID=你的微信 AppID
WECHAT_APPSECRET=你的微信 AppSecret
SESSION_SECRET=一串足够长的随机字符串
FRONTEND_ORIGIN=https://老师同学访问的正式网址
CLOUDBASE_ENV_ID=你的 CloudBase 环境 ID
```

可选:

```text
WECHAT_SCOPE=snsapi_base
WECHAT_REDIRECT_URI=https://你的正式域名/api/wechat-callback
CORS_ORIGIN=https://老师同学访问的正式网址
```

## 4. GitHub Secrets

GitHub 私有仓库里进入 `Settings -> Secrets and variables -> Actions`,新增:

```text
TCB_SECRET_ID
TCB_SECRET_KEY
CLOUDBASE_ENV_ID
```

如果前端和云函数不是同一个域名,再新增:

```text
VITE_API_BASE=https://你的云函数域名/api
```

## 5. 自动部署

项目已添加:

```text
.github/workflows/deploy-cloudbase.yml
```

合并到 `main` 后,GitHub Actions 会做两件事:

1. 部署 `cloudfunctions/api` 为 CloudBase HTTP 云函数。
2. 构建并部署 `bio-game-react` 前端到 CloudBase 静态网站托管。

## 6. 手动部署备用命令

在项目根目录运行:

```powershell
npm install -g @cloudbase/cli
tcb login
tcb fn deploy api --dir cloudfunctions/api --httpFn --path /api --force -e 你的环境ID
tcb app deploy bio-game-life-quest --framework vite --cwd bio-game-react --install-command "npm ci" --build-command "npm run build" --output-dir dist --deploy-path / --force -e 你的环境ID
```

## 7. 发布后检查

- 首页能打开,首页图片能显示。
- “微信登录”会跳转微信授权。
- 授权回来后显示“微信已授权”。
- “上传进度”能保存当前进度。
- 换浏览器或清空本机数据后,“读取云端”能恢复进度。
- 未登录状态仍可正常闯关。

## 8. 重要边界

- 现在不是微信开放平台扫码登录;普通浏览器扫码登录需要另外接开放平台。
- 当前不保存姓名、班级、学号、手机号。
- 题目仍是 AI 草稿,正式给学生使用前需老师终审。
