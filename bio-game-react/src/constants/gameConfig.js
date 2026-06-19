// =========================================================
// 游戏可调参数（维护者改这里即可，无需改组件逻辑）
// =========================================================

export const GAME_TITLE = '生命闯关'
export const GAME_SUBTITLE = '高中生物基础知识闯关小游戏'

// 称号阈值：按正确率从高到低匹配第一个满足的称号
export const TITLE_TIERS = [
  { min: 0.95, name: '生命科学大师' },
  { min: 0.8, name: '稳态守护者' },
  { min: 0.6, name: '遗传解码员' },
  { min: 0.4, name: '细胞探索者' },
  { min: 0.0, name: '生命科学新手' },
]

// 连击系统（趣味，阶段 3 接入）
export const COMBO = {
  bonusPerStreak: 2, // 每多连对一题增加的额外得分
  maxBonus: 10, // 单题最高连击加成
}

// ATP 能量条（趣味，阶段 3/5 接入）
export const ATP = {
  perCorrect: 20, // 每答对一题积累的 ATP
  full: 100, // 充满触发本章彩蛋
}
