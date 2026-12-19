// Only published artwork has a public path. Other stories use the abstract backdrop.
const covers={
  'room-bell':['护士停在空病房门口，手电照亮靠墙的床垫','52% 40%'],
};

export function artwork(id){
  if(!Object.hasOwn(covers,id))return null;
  const [description,position]=covers[id];
  return {description,position,full:'./cg/'+id+'/cover.webp',small:'./cg/'+id+'/thumb.webp'};
}
