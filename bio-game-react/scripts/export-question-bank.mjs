import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateQuestionBank } from '../src/utils/validation.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const repoRoot = path.resolve(root, '..')
const sourceDir = path.join(root, 'src', 'data')
const targetDir = path.join(repoRoot, 'cloudfunctions', 'api', 'data')
const files = ['chapters.json', 'questions.json', 'achievements.json']
const checkOnly = process.argv.includes('--check')

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'))
}

function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`
}

async function main() {
  const data = {}
  for (const file of files) data[file] = await readJson(path.join(sourceDir, file))

  const result = validateQuestionBank({
    chapters: data['chapters.json'],
    questions: data['questions.json'],
    achievements: data['achievements.json'],
  })

  const errors = [...result.errors]
  const levelIds = data['chapters.json'].flatMap((chapter) => chapter.levels.map((level) => level.id))
  for (const levelId of levelIds) {
    const count = data['questions.json'].filter((question) => question.levelId === levelId).length
    if (count < 3) errors.push(`关卡 ${levelId} 题量不足 3 题,当前 ${count} 题。`)
  }

  if (errors.length) {
    console.error(`[题库导出] 校验失败:\n${errors.join('\n')}`)
    process.exit(1)
  }
  if (result.warnings.length) {
    console.warn(`[题库导出] 提示:\n${result.warnings.join('\n')}`)
  }

  await mkdir(targetDir, { recursive: true })

  let outOfSync = false
  for (const file of files) {
    const next = stableJson(data[file])
    const targetPath = path.join(targetDir, file)

    if (checkOnly) {
      let current = ''
      try {
        current = await readFile(targetPath, 'utf8')
      } catch {
        current = ''
      }
      if (current.replace(/\r\n/g, '\n') !== next) {
        console.error(`[题库导出] 后端题库不同步: ${path.relative(repoRoot, targetPath)}`)
        outOfSync = true
      }
    } else {
      await writeFile(targetPath, next, 'utf8')
    }
  }

  if (outOfSync) process.exit(1)

  console.log(
    `[题库导出] 通过: ${data['chapters.json'].length} 章 / ${levelIds.length} 关 / ${data['questions.json'].length} 题`
  )
}

main().catch((error) => {
  console.error(`[题库导出] 失败: ${error.message}`)
  process.exit(1)
})
