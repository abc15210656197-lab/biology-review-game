// 自制生物插画（纯 SVG，无版权风险、随主题换色、体积极小）
// 用 currentColor + 主题变量上色，可在任意页面复用。

export function CellArt({ size = 200 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="细胞示意插画"
    >
      {/* 细胞质 */}
      <ellipse cx="100" cy="100" rx="86" ry="78" fill="var(--c-primary-soft)" />
      {/* 细胞膜 */}
      <ellipse
        cx="100" cy="100" rx="86" ry="78"
        fill="none" stroke="var(--c-primary)" strokeWidth="4"
        strokeDasharray="2 7" strokeLinecap="round"
      />
      {/* 细胞核 */}
      <circle cx="92" cy="96" r="34" fill="var(--c-secondary-soft)" stroke="var(--c-secondary)" strokeWidth="3" />
      <circle cx="92" cy="96" r="12" fill="var(--c-secondary)" opacity="0.55" />
      {/* 线粒体 */}
      <g transform="translate(140 70) rotate(20)">
        <rect x="-20" y="-11" width="40" height="22" rx="11" fill="var(--c-energy-soft)" stroke="var(--c-energy)" strokeWidth="3" />
        <path d="M-13 -4 L-5 4 L3 -4 L11 4" fill="none" stroke="var(--c-energy)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* 叶绿体 */}
      <g transform="translate(132 138) rotate(-15)">
        <ellipse cx="0" cy="0" rx="22" ry="13" fill="#d8f0c0" stroke="var(--c-primary)" strokeWidth="3" />
        <line x1="-12" y1="0" x2="12" y2="0" stroke="var(--c-primary)" strokeWidth="2.5" />
      </g>
      {/* 核糖体小点 */}
      <circle cx="58" cy="140" r="4" fill="var(--c-primary)" />
      <circle cx="72" cy="152" r="3" fill="var(--c-primary)" />
      <circle cx="48" cy="118" r="3" fill="var(--c-primary)" />
    </svg>
  )
}
