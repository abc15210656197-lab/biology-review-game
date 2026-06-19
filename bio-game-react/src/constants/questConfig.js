const ASSET_BASE = `${import.meta.env.BASE_URL || './'}assets/`

export const HOME_QUEST = {
  eyebrow: '生命研究员任务台',
  title: '启动微观任务',
  subtitle: '进入细胞基地,用每一道题修复生命系统的关键节点。',
  image: `${ASSET_BASE}home-image2-cell-command.png`,
  fallbackImage: `${ASSET_BASE}rpg-cell-command.svg`,
}

export const CHAPTER_QUESTS = {
  approach_cell: {
    zoneName: '细胞基地入口',
    codename: 'CELL-01',
    image: `${ASSET_BASE}rpg-map-cell-base.svg`,
    briefing: '校准显微视野,确认生命活动的基本单位与细胞共同特征。',
    accent: 'green',
  },
  molecules_of_cell: {
    zoneName: '分子工坊',
    codename: 'MOL-02',
    image: `${ASSET_BASE}rpg-map-molecule-forge.svg`,
    briefing: '巡检组成细胞的分子模块,稳定水、无机盐与有机物系统。',
    accent: 'blue',
  },
}

export const LEVEL_MISSIONS = {
  cell_basic_unit: {
    code: '任务 01',
    title: '定位生命单元',
    objective: '确认细胞为什么是生命活动的基本单位。',
  },
  cell_diversity_unity: {
    code: '任务 02',
    title: '校准细胞谱系',
    objective: '辨认原核与真核,抓住多样性背后的统一性。',
  },
  elements_compounds: {
    code: '任务 03',
    title: '扫描元素清单',
    objective: '锁定组成细胞的主要元素和化合物。',
  },
  inorganic: {
    code: '任务 04',
    title: '稳定水盐系统',
    objective: '排查水和无机盐在细胞中的关键作用。',
  },
  carb_lipid: {
    code: '任务 05',
    title: '补给糖脂仓',
    objective: '分清糖类与脂质的种类、功能和易错点。',
  },
  protein: {
    code: '任务 06',
    title: '重启蛋白质工厂',
    objective: '追踪氨基酸、肽链和蛋白质结构功能关系。',
  },
  nucleic_acid: {
    code: '任务 07',
    title: '解码遗传档案',
    objective: '识别 DNA、RNA 与核苷酸的关系。',
  },
}

export function getChapterQuest(chapterId) {
  return CHAPTER_QUESTS[chapterId] || {
    zoneName: '微观任务区',
    codename: 'BIO',
    image: `${ASSET_BASE}rpg-cell-command.svg`,
    briefing: '完成本章关卡,巩固关键知识。',
    accent: 'green',
  }
}

export function getLevelMission(levelId) {
  return LEVEL_MISSIONS[levelId] || {
    code: '任务',
    title: '知识巡检',
    objective: '完成本关题目,修复知识薄弱点。',
  }
}

export function questGrade(accuracy) {
  if (accuracy >= 0.95) return 'S 级任务完成'
  if (accuracy >= 0.8) return 'A 级稳定通关'
  if (accuracy >= 0.6) return 'B 级完成巡检'
  return 'C 级待修复'
}

export function questResultLine(accuracy) {
  if (accuracy >= 0.95) return '基地核心数据已完全同步,可以直接推进下一处任务区。'
  if (accuracy >= 0.8) return '任务主线已完成,建议回看少量漏洞再继续前进。'
  if (accuracy >= 0.6) return '系统恢复到可运行状态,错题解析是下一轮提分入口。'
  return '任务记录已保存,先修复基础节点,下一次会明显更稳。'
}
