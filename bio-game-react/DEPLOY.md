# 部署说明

## 本地预览

```bash
npm install
npm run dev
```

PowerShell 如果拦截 `npm`,使用:

```powershell
npm.cmd run dev
```

## 生成发布文件

```bash
npm run build
```

生成目录: `dist/`

`dist/` 只包含前端静态文件。账号云存档版还需要同时部署根目录下的 `cloudfunctions/api/`。

## GitHub Pages 手动部署

1. 新建 GitHub 仓库。
2. 上传项目代码。
3. 在本机运行 `npm run build`。
4. 将 `dist/` 作为 Pages 发布内容。
5. Pages 访问地址由 GitHub 用户名和仓库名决定。

本项目使用 HashRouter 和 `base: './'`,适合 GitHub Pages 子路径。

## 国内正式发布

如果目标是“生物老师在国内可以直接打开”,不要只依赖 GitHub Pages。授权版推荐使用腾讯云 CloudBase:

- CloudBase 静态网站托管:放前端。
- CloudBase HTTP 云函数:处理注册、登录和进度同步。
- CloudBase 数据库:保存账号和学习进度。

详细步骤见 `CLOUDBASE_ACCOUNT_DEPLOY.md`。

### EdgeOne Makers / Pages

Codex 已尝试 EdgeOne 免费发布路径:

```powershell
npx.cmd --yes edgeone makers deploy ".\生命闯关-国内发布包-20260619.zip" -n bio-game-life-quest -e production
```

CLI 已登录成功,但项目创建返回 `Zone is not active`。需要先在 EdgeOne 控制台激活 Makers/Pages 免费服务,再重跑上面的部署命令。

## 自动部署待确认项

以下内容需老师或维护者配置:

- GitHub 用户名
- 仓库名
- 腾讯云 CloudBase 环境 ID
- 账号云函数接口和数据库集合
- 国内正式发布域名

项目已包含 GitHub Actions 自动部署模板:

```text
.github/workflows/deploy-cloudbase.yml
```

## 发布前检查

- 首页能打开
- 章节地图能打开
- 任意关卡能完整答完
- 结果页能显示
- 错题本、复习、成就能打开
- 教师维护页能打开
- `npm run build` 通过
- 未登录时可本机练习
- 注册登录后可上传和读取云端进度
