// Only published artwork has a public path. Other stories use the abstract backdrop.
const covers={
};

export function artwork(id){
  if(!Object.hasOwn(covers,id))return null;
  const [description,position]=covers[id];
  return {description,position,full:'./cg/'+id+'/cover.webp',small:'./cg/'+id+'/thumb.webp'};
}
