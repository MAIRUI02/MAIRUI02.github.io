export const files = new Map(), changes = new Map()
export const fileURLToPath = () => ''
export const Buffer = {isBuffer: () => false, from: base64 => ({base64})}
export default {
  dirname: () => '',
  basename: name => name.split('/').pop(),
  join: (...parts) => parts.filter(Boolean).join('/'),
  existsSync: name => name === 'assets/covers' || files.has(name) || changes.has(name),
  readFileSync(name) {
    if (changes.has(name)) return changes.get(name)
    if (!files.has(name)) throw Error('缺少文件 ' + name)
    return files.get(name)
  },
  writeFileSync(name, value) { changes.set(name, value) },
  unlinkSync(name) { changes.set(name, null) },
  readdirSync: () => [...files.keys()].filter(name => !name.includes('/'))
}

