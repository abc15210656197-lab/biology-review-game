// Fisher-Yates 洗牌，返回新数组（不改原数组）
export function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 随机取前 n 个
export function sample(arr, n) {
  return shuffle(arr).slice(0, n)
}
