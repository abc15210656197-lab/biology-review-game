# 国内发布说明

基础离线版是纯前端静态网页;微信授权版需要 CloudBase 静态网站托管、HTTP 云函数和数据库。

老师现在确认的正式路径是:

```text
GitHub 私有仓库 -> GitHub Actions -> 腾讯云 CloudBase -> 老师同学访问固定链接
```

## 当前静态备用包

Codex 已在 2026-06-19 生成国内发布包:

```text
D:\生物游戏\生命闯关-国内发布包-20260619.zip
```

这个压缩包内容等同于 `bio-game-react/dist/`,只适合免登录静态备用版,包含:

- `index.html`
- `assets/` 下的 JS、CSS、首页图片和本地 SVG 资源

## 推荐方案: 腾讯云 CloudBase

如果目标是“生物老师在国内可以直接打开,并支持微信授权登录”,优先使用腾讯云 CloudBase。

原因:

- CloudBase 支持静态网站托管。
- CloudBase 支持云函数,可处理微信授权回调。
- CloudBase 数据库可按微信 `openid` 保存进度。
- GitHub Actions 可自动构建并部署,适合 Codex / Howl 开分支或 PR 后合并发布。

需要的外部条件:

- 腾讯云账号
- CloudBase 环境
- 微信网页授权 AppID / AppSecret
- 一个正式访问域名,建议使用已备案自定义域名

发布步骤:

1. 在 CloudBase 创建环境,开启静态托管、云函数、数据库。
2. 创建数据库集合 `bio_game_saves`。
3. 配置 `api` 云函数环境变量: `WECHAT_APPID`、`WECHAT_APPSECRET`、`SESSION_SECRET`、`FRONTEND_ORIGIN`、`CLOUDBASE_ENV_ID`。
4. 在 GitHub 私有仓库配置 Secrets:`TCB_SECRET_ID`、`TCB_SECRET_KEY`、`CLOUDBASE_ENV_ID`。
5. 合并代码到 `main`,由 `.github/workflows/deploy-cloudbase.yml` 自动部署。
6. 把 CloudBase 固定链接或绑定域名后的链接发给老师。

详细步骤见 `CLOUDBASE_WECHAT_DEPLOY.md`。

## 静态离线包仍可作为备用

Codex 已在 2026-06-19 生成国内发布包:

```text
D:\生物游戏\生命闯关-国内发布包-20260619.zip
```

这个包适合没有登录和云同步的离线/静态备用发布。它不能单独实现微信授权。

## 备选方案: 腾讯云 COS + 已备案域名

如果只要免登录静态版,可把 `dist/` 上传到腾讯云 COS 静态网站托管并绑定已备案自定义域名。它不包含微信授权云函数和云端存档。

## 备选方案: 阿里云 OSS

阿里云 OSS 也支持静态网站托管。发布方式与 COS 类似:创建 Bucket、开启静态网站、上传 `dist/` 文件、绑定域名。

## 备选方案: EdgeOne Makers / Pages 免费发布

EdgeOne Makers 支持“直接上传”和 CLI 发布,可以把本项目的 zip 或 `dist/` 目录直接部署为静态网页。

Codex 已完成的尝试:

- EdgeOne CLI `1.6.2` 可正常运行。
- 已通过 `edgeone login` 登录腾讯云账号。
- 发布包已准备好:`D:\生物游戏\生命闯关-国内发布包-20260619.zip`。
- 使用项目名 `bio-game-life-quest` 尝试生产环境发布。

当前阻塞:

```text
Deployment failed: Zone is not active
```

这表示 EdgeOne Makers/Pages 服务区还没有在控制台激活。开通免费服务后,可在项目根目录重新运行:

```powershell
npx.cmd --yes edgeone makers deploy ".\生命闯关-国内发布包-20260619.zip" -n bio-game-life-quest -e production
```

如果发布成功,CLI 会返回预览地址或生产地址;用该地址完成“发布后验收”。

## 不推荐只用 GitHub Pages 作为国内交付链接

GitHub Pages 很适合项目备份和普通在线展示,但国内访问稳定性不可控。如果老师和学生需要国内稳定访问,应把 GitHub Pages 作为备份,把腾讯云 CloudBase 作为微信授权版正式入口。

## 发布后验收

用最终公网链接检查:

- 首页能打开,首页图片能显示。
- “开始闯关”能进入章节地图。
- 任意关卡能答题并进入结果页。
- 错题本、复习、成就、教师维护页能打开。
- 未登录时能本机练习。
- 微信授权后能上传和读取云端进度。
- 不要求学生填写姓名、班级、学号或手机号。
- 手机上打开没有明显横向滚动。
