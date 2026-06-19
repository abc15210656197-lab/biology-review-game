# 静态资源目录

放图片题配图、logo、背景等静态资源。Vite 会原样拷贝 `public/` 下的文件到发布包。
在代码里用绝对路径引用,例如 `<img src="assets/biology/xxx.png" />`(配合 vite base `'./'`)。

- `icons/` — 图标(优先用 lucide-react 或自制 SVG,尽量少放位图)
- `biology/` — 生物配图(图片题用;务必确保版权可用或自制)

> 当前为空。插画优先用 `src/components/BioArt.jsx` 里的自制 SVG(无版权风险、可换色)。
