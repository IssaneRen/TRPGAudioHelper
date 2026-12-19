// Keep the original field names so old drafts open without a conversion.
export const fuGroups: { title: string; fields: [string, string, number?][] }[] = [
  { title: '角色与特质', fields: [
    ['name', '角色姓名'], ['player', '玩家'], ['nickname', '昵称'], ['角色等级', '角色等级'],
    ['identity', '身份', 1], ['theme', '主题'], ['origin', '故乡'], ['羁绊', '羁绊', 2],
  ] },
  { title: '属性与状态', fields: [
    ['敏捷 DEX', '敏捷 DEX'], ['洞察 INS', '洞察 INS'], ['力量 MIG', '力量 MIG'], ['意志 WLP', '意志 WLP'],
    ['HP', '生命 HP'], ['MP', '精神 MP'], ['物资点 IP', '物资 IP'], ['crisis', '危机值'],
    ['Fabula 点', '物语点'], ['经验 XP', '经验 XP'], ['coins', '金币'], ['initiative', '先攻修正'],
    ['defense', '物防'], ['magicDefense', '魔防'], ['conditions', '异常状态', 1],
  ] },
  { title: '职业与技能', fields: [
    ['职业／职业等级', '职业与等级', 1], ['skills', '技能、法术与免费增益', 4],
    ['heroic', '英雄技能', 2], ['quirks', '奇能', 2],
  ] },
  { title: '装备与物品', fields: [
    ['装备', '已装备物品', 1], ['proficiencies', '装备权限', 1],
    ['weapon', '主手', 2], ['offhand', '副手', 2], ['armor', '防具', 2], ['accessory', '饰品', 2],
    ['inventory', '背包与笔记', 2], ['ingredients', '食材', 2],
  ] },
  { title: '伙伴与特殊规则', fields: [
    ['companion', '伙伴', 4], ['transformation', '变身', 4], ['optional', '可选规则', 2], ['review', '待核对', 2],
  ] },
]
export const fuLabels = new Map(fuGroups.flatMap(group => group.fields.map(([k, label]) => [k, label] as const)))
fuLabels.set('portrait', '头像')

export function portraitSrc(value?: string) {
  return value && value.length <= 48000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value) ? value : undefined
}
