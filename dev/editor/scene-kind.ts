export function sceneKind(path:string) {
  const match = /(?:^|[\\/])(sc|sd|md)_[^/\\]+\.scn$/i.exec(path)
  if (!match) return ''
  return match[1].toLowerCase() === 'sc' ? 'world' : 'arena'
}

export function sceneLabel(tag:string,ru:boolean) {
  if (tag === 'world') return ru ? 'Мир' : 'World'
  if (tag === 'arena') return ru ? 'Арена' : 'Arena'
  return tag
}
