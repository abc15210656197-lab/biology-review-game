import { ApiError } from './errors.js'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function bytesToBase64(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function base64ToBytes(value) {
  const binary = atob(value)
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

export function toBase64Url(bytes) {
  return bytesToBase64(bytes).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '')
}

export function fromBase64Url(value) {
  const normalized = String(value).replaceAll('-', '+').replaceAll('_', '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  return base64ToBytes(padded)
}

export function randomBytes(size) {
  const bytes = new Uint8Array(size)
  crypto.getRandomValues(bytes)
  return bytes
}

export function randomToken(size = 32) {
  return toBase64Url(randomBytes(size))
}

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

export function randomReadableCode(prefix, groups = 4, groupSize = 4) {
  const bytes = randomBytes(groups * groupSize)
  let cursor = 0
  const parts = []
  for (let group = 0; group < groups; group += 1) {
    let part = ''
    for (let index = 0; index < groupSize; index += 1) {
      part += CODE_ALPHABET[bytes[cursor] % CODE_ALPHABET.length]
      cursor += 1
    }
    parts.push(part)
  }
  return `${prefix}-${parts.join('-')}`
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
}

export async function hmacText(value, secret) {
  const key = await importHmacKey(secret)
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value))
  return toBase64Url(new Uint8Array(signature))
}

export async function sha256Text(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return toBase64Url(new Uint8Array(digest))
}

export function safeEqualText(left, right) {
  const a = encoder.encode(String(left))
  const b = encoder.encode(String(right))
  if (a.length !== b.length) return false
  let mismatch = 0
  for (let index = 0; index < a.length; index += 1) mismatch |= a[index] ^ b[index]
  return mismatch === 0
}

function passwordIterations(env) {
  const configured = Number(env.PASSWORD_ITERATIONS || 100000)
  if (!Number.isSafeInteger(configured) || configured < 1 || configured > 100000) {
    throw new ApiError(503, 'server_misconfigured', '账号服务暂不可用。')
  }
  if (env.ENVIRONMENT === 'production' && configured < 100000) {
    throw new ApiError(503, 'server_misconfigured', '账号服务暂不可用。')
  }
  return configured
}

function requireSecret(env, key) {
  const value = env[key]
  if (!value || String(value).length < 16) {
    throw new ApiError(503, 'server_misconfigured', '账号服务暂不可用。')
  }
  return String(value)
}

async function pepperPassword(password, pepper) {
  const key = await importHmacKey(pepper)
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(password)))
}

export async function hashPassword(password, env, salt = randomBytes(16)) {
  const iterations = passwordIterations(env)
  const pepper = requireSecret(env, 'PASSWORD_PEPPER')
  const peppered = await pepperPassword(password, pepper)
  const material = await crypto.subtle.importKey('raw', peppered, 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    256
  )
  return {
    algorithm: 'pbkdf2-sha256-v1',
    iterations,
    salt: toBase64Url(salt),
    hash: toBase64Url(new Uint8Array(bits)),
  }
}

export async function verifyPassword(password, credential, env) {
  if (!credential || credential.password_algorithm !== 'pbkdf2-sha256-v1') return false
  const pepper = requireSecret(env, 'PASSWORD_PEPPER')
  const peppered = await pepperPassword(password, pepper)
  const material = await crypto.subtle.importKey('raw', peppered, 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: fromBase64Url(credential.password_salt),
      iterations: credential.password_iterations,
    },
    material,
    256
  )
  return safeEqualText(toBase64Url(new Uint8Array(bits)), credential.password_hash)
}

async function encryptionKey(secret) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret))
  return crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function encryptPrivateText(value, env) {
  if (!value) return null
  const secret = requireSecret(env, 'PII_ENCRYPTION_KEY')
  const iv = randomBytes(12)
  const key = await encryptionKey(secret)
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(value))
  return `v1.${toBase64Url(iv)}.${toBase64Url(new Uint8Array(encrypted))}`
}

export async function decryptPrivateText(value, env) {
  if (!value) return null
  const [version, ivText, payloadText] = String(value).split('.')
  if (version !== 'v1' || !ivText || !payloadText) return null
  try {
    const key = await encryptionKey(requireSecret(env, 'PII_ENCRYPTION_KEY'))
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64Url(ivText) },
      key,
      fromBase64Url(payloadText)
    )
    return decoder.decode(decrypted)
  } catch {
    return null
  }
}

export async function privateLookupHash(value, env) {
  if (!value) return null
  return hmacText(value, requireSecret(env, 'PII_HMAC_SECRET'))
}

export async function inviteCodeHash(value, env) {
  return hmacText(value, requireSecret(env, 'INVITE_HMAC_SECRET'))
}

export async function recoveryCodeHash(value, env) {
  return hmacText(value, requireSecret(env, 'RECOVERY_HMAC_SECRET'))
}

export async function sessionTokenHash(value) {
  return sha256Text(value)
}

export async function csrfTokenForSession(sessionToken, env) {
  return hmacText(sessionToken, requireSecret(env, 'CSRF_SECRET'))
}

export async function rateLimitKey(scope, request, identity, env) {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown'
  const material = `${scope}|${ip.split(',')[0].trim()}|${identity || '-'}`
  return hmacText(material, requireSecret(env, 'RATE_LIMIT_SECRET'))
}

export async function rateLimitSubjectKey(scope, identity, env) {
  return hmacText(`${scope}|subject|${identity || '-'}`, requireSecret(env, 'RATE_LIMIT_SECRET'))
}

export function assertAuthSecrets(env) {
  for (const key of [
    'PASSWORD_PEPPER',
    'CSRF_SECRET',
    'INVITE_HMAC_SECRET',
    'RECOVERY_HMAC_SECRET',
    'PII_ENCRYPTION_KEY',
    'PII_HMAC_SECRET',
    'RATE_LIMIT_SECRET',
  ]) requireSecret(env, key)
  passwordIterations(env)
}
