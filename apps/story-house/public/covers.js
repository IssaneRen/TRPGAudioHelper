// Only published artwork has a public path. Other stories use the abstract backdrop.
const covers={
  'room-bell':['护士停在空病房门口，手电照亮靠墙的床垫','52% 40%'],
  'mirror-print':['两道门里探出同一张上妆的面孔','50% 38%'],
  'fourteenth-line':['两册旧诗集并排摊在放大镜下','56% 40%'],
  'stream':['修理铺里，主播俯身听老收音机','47% 43%'],
  'porter':['老葛打量楼梯转角和木桌的宽度','45% 38%'],
  'provider':['小舒在饭店门口回过头，柜台上垂下一张长账单','68% 38%'],
  'affair':['小满的菜单和阿岑挪开的香菜碟','50% 40%'],
  'encore':['返场前，小满递来话筒，阿岑扶着吉他','48% 40%'],
  'nightshop':['店门口湿透的司机，柜台上冒着热气的关东煮','59% 42%'],
  'dating-show':['预告片放完，镜头前有人悄悄回头','65% 40%'],
  'campus':['食堂的糖醋排骨和林乔手里的两张票','50% 36%'],
  'train':['打票机吐出车票，过道尽头立着一位乘客','52% 42%'],
  'stall':['校服姑娘指着字典扉页，修伞师傅端着茶杯','47% 40%'],
  'letter':['阿婆推过一封信，窗外邮船即将靠岸','62% 38%'],
};

export function artwork(id){
  if(!Object.hasOwn(covers,id))return null;
  const [description,position]=covers[id];
  return {description,position,full:'./cg/'+id+'/cover.webp',small:'./cg/'+id+'/thumb.webp'};
}
