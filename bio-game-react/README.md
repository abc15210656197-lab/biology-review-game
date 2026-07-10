# 生命闯关

高中生物基础知识闯关小游戏。面向下一届高中学生,支持未登录本机练习,正式线上版支持用户名密码账号和 CloudBase 云端同步。

当前版本聚焦人教版 2019《生物学》必修一前两章:

- 走近细胞
- 组成细胞的分子

玩法是 RPG 任务式闯关:选择地图和关卡,完成答题任务,查看即时反馈、逐项解析、结果评级、错题本、复习模式和成就。

## 快速运行

```bash
npm install
npm run dev
```

打开终端提示的地址,通常是 `http://localhost:5173/`。

如果 PowerShell 提示脚本策略问题,可用:

```powershell
npm.cmd run dev
```

## 构建

```bash
npm run build
```

构建结果在 `dist/`。本项目 `vite.config.js` 使用 `base: './'`,因此 `dist/index.html` 可用于 GitHub Pages 子路径,也可离线打开。

## 已实现

- 2 张地图、7 个关卡、30 道题
- 单选题和判断题
- 即时判分、逐项解析、连击、ATP 能量
- 结果页、称号、任务评级、下一关
- 本地最高分、进度、错题本、成就
- 复习模式:错题、随机、按章节、按难度
- 清空本机存档
- 用户名密码账号入口
- 手动上传 / 读取云端学习进度
- 教师维护页
- 本地静态视觉资产,无外网 CDN
- Three.js 3D DNA 舞台视觉

## 重要说明

题目均为 AI 草稿,必须经老师终审后才算定稿。审核重点:

- 答案唯一
- 不超纲
- 干扰项来自真实易错点
- 解析逐个拆解干扰项
- 教材出处准确

## 常改文件

- 题库: `src/data/questions.json`
- 地图/关卡: `src/data/chapters.json`
- 成就: `src/data/achievements.json`
- 称号、连击、ATP: `src/constants/gameConfig.js`
- RPG 任务包装文案: `src/constants/questConfig.js`
- 主题色和样式: `src/styles/`
- 静态图片: `public/assets/`

## 文档

- 部署: [DEPLOY.md](./DEPLOY.md)
- 账号云存档 CloudBase 发布: [CLOUDBASE_ACCOUNT_DEPLOY.md](./CLOUDBASE_ACCOUNT_DEPLOY.md)
- 教师维护: [TEACHER_GUIDE.md](./TEACHER_GUIDE.md)
- 学生使用: [STUDENT_GUIDE.md](./STUDENT_GUIDE.md)
- 离线包: [OFFLINE_PACKAGE.md](./OFFLINE_PACKAGE.md)

## 隐私

未登录时,所有学习记录只保存在学生自己浏览器的 `localStorage` 中。注册登录后,可手动把闯关进度、错题和成就同步到 CloudBase;不要求学生填写姓名、班级、学号或手机号。
