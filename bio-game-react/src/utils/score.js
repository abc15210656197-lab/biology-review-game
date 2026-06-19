import { TITLE_TIERS, COMBO } from '../constants/gameConfig.js'

// 连击加成：连对 streak 题（含本题）时，本题的额外得分
export function comboBonus(streak) {
  if (streak < 2) return 0
  return Math.min((streak - 1) * COMBO.bonusPerStreak, COMBO.maxBonus)
}

// 按正确率（0~1）匹配称号；TITLE_TIERS 按 min 从高到低排列
export function getTitle(accuracy) {
  for (const tier of TITLE_TIERS) {
    if (accuracy >= tier.min) return tier.name
  }
  return TITLE_TIERS[TITLE_TIERS.length - 1].name
}

// 百分制分数
export function toScore(correct, total) {
  return total ? Math.round((correct / total) * 100) : 0
}

// 结果页学习建议
export function studyAdvice(accuracy) {
  if (accuracy >= 0.95) return '太棒了！这一关你已经融会贯通，去挑战下一关吧。'
  if (accuracy >= 0.8) return '掌握得不错，把错题再看一遍解析就更稳了。'
  if (accuracy >= 0.6) return '基础尚可，建议重做错题、留意每个干扰项的解析。'
  return '别灰心，先认真读完每道题的解析，再来一次会进步很快。'
}
