import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base 使用相对路径 './'：
// 1) 部署到 GitHub Pages 的子路径（如 /bio-game/）时资源能正确加载；
// 2) 离线包用 `npx serve dist` 或本地服务器打开时同样可用。
// 如果你的 GitHub Pages 必须用绝对子路径，可改为 base: '/你的仓库名/'。
export default defineConfig({
  plugins: [react()],
  base: './',
  // dev 端口：默认 5173；若设置了 PORT 环境变量则用它（供预览工具自动选端口）。
  server: {
    host: true,
    port: process.env.PORT ? Number(process.env.PORT) : 5173,
  },
})
