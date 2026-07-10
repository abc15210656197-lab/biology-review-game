import { chapters, levelQuestionCount } from '../data/index.js'
import { getChapterQuest, getLevelMission } from '../constants/questConfig.js'
import { getLevelHighScore } from './storage.js'

const BASE_PAIRS = ['A-T', 'C-G', 'G-C', 'T-A', 'A-T', 'C-G', 'G-C']

export function getLevelCards() {
  let order = 0
  return chapters.flatMap((chapter) => {
    const chapterQuest = getChapterQuest(chapter.id)
    return chapter.levels.map((level) => {
      const mission = getLevelMission(level.id)
      const questionCount = levelQuestionCount(level.id)
      const highScore = getLevelHighScore(level.id)
      const card = {
        id: level.id,
        chapterId: chapter.id,
        levelId: level.id,
        chapterTitle: chapter.title,
        title: level.title,
        order: order + 1,
        basePair: BASE_PAIRS[order % BASE_PAIRS.length],
        mission,
        chapterQuest,
        questionCount,
        highScore,
        playable: questionCount > 0,
      }
      order += 1
      return card
    })
  })
}
