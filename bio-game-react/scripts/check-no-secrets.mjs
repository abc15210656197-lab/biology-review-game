import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(scriptDir, '..', '..')
const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
  cwd: repoRoot,
  encoding: 'utf8',
}).split('\0').filter(Boolean)

const forbiddenTrackedFiles = tracked.filter((file) => {
  const name = path.basename(file)
  if (name.endsWith('.example')) return false
  return name === '.dev.vars'
    || name.startsWith('.dev.vars.')
    || name === '.env'
    || name.startsWith('.env.')
})

const secretAssignment = /\b(PASSWORD_PEPPER|CSRF_SECRET|INVITE_HMAC_SECRET|RECOVERY_HMAC_SECRET|PII_ENCRYPTION_KEY|PII_HMAC_SECRET|RATE_LIMIT_SECRET|TURNSTILE_SECRET_KEY|OWNER_BOOTSTRAP_TOKEN)\s*[:=]\s*['"]([^'"\r\n]+)['"]/g
const findings = []

for (const file of tracked) {
  if (/\.(?:png|jpe?g|gif|webp|ico|woff2?|zip|pdf|docx)$/i.test(file)) continue
  const absolute = path.join(repoRoot, file)
  let content
  try {
    content = readFileSync(absolute, 'utf8')
  } catch {
    continue
  }
  for (const match of content.matchAll(secretAssignment)) {
    const value = match[2]
    const isTestOrPlaceholder = file.endsWith('.example')
      || file.includes('/tests/')
      || file.includes('\\tests\\')
      || /^(?:test-|your-|example-|<)/i.test(value)
      || value === '1x0000000000000000000000000000000AA'
    if (!isTestOrPlaceholder) findings.push(`${file}: ${match[1]}`)
  }
}

if (forbiddenTrackedFiles.length || findings.length) {
  console.error('Secret scan failed. Remove local environment files or hard-coded secret assignments.')
  for (const file of forbiddenTrackedFiles) console.error(`tracked local config: ${file}`)
  for (const finding of findings) console.error(`possible secret: ${finding}`)
  process.exit(1)
}

console.log(`Secret scan passed (${tracked.length} candidate files checked).`)
