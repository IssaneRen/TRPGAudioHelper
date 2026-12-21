// 图内文字是素材自身的能力。只有明确配置了区域的公共素材可以改字。
export function validateCatalog(list) {
  const assets = new Map()
  for (const item of list) {
    const {id, name, group, type, slot} = item
    if (!/^(s\d+|\d{3}-\d{3})$/.test(id) || assets.has(id) || !name || !group)
      throw Error('素材编号或标签错误 ' + id)
    if (type === 'editable') {
      if (!slot || typeof slot.original !== 'string' ||
          ![slot.x,slot.y,slot.w,slot.h].every(Number.isFinite) ||
          slot.x < 0 || slot.y < 0 || slot.w <= 0 || slot.h <= 0 ||
          slot.x + slot.w > 100 || slot.y + slot.h > 100 || !slot.fill || !slot.color)
        throw Error('改字区域错误 ' + id)
    } else if (type !== 'fixed' || 'slot' in item) {
      throw Error('必须指定有效的素材类型 ' + id)
    }
    assets.set(id,item)
  }
  return assets
}

export function slotFor(assets, id) {
  const item = assets.get(id)
  return item?.type === 'editable' ? item.slot : null
}

export function localImage(url) {
  return {type:'fixed', url}
}
