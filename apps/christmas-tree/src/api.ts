export type Person = { id:string; nickname:string; avatar:string }
export type Gift = { id:string; sender:Person }
export type Draw = { giftId:string; sender:Person; recipient:Person; createdAt:number; name?:string; message?:string }
export type Summary = {
  id:string; owner:Person; theme:string; drawing:boolean; canEnter:boolean
  giftCount:number; memberCount:number
}
export type Detail = Summary & {
  members:Person[]; gifts:Gift[]; draws:Draw[]; chances:number; canManage:boolean; canGive:boolean
  giftLimit:number|null; sentCount:number; owed:number; limits?:Record<string,number>
}
export type Directory = { me:Person; isAdmin:boolean; trees:Summary[] }
export const themes = { gold:'鎏金圣诞', pink:'粉色星河', ice:'冰雪幻境', night:'暗夜星辰' }

export function atGiftLimit(tree:Detail) {
  return tree.giftLimit!=null && tree.sentCount>=tree.giftLimit
}

export function drawHint(tree:Detail, me:string) {
  if (!tree.canGive) return '加入这棵树后，就能送礼和抽礼物'
  if (!tree.drawing) return '等待树主或管理员开启抽奖'
  if (!tree.chances && atGiftLimit(tree)) return '已达送礼上限，暂无抽奖机会'
  if (tree.owed) return `需先补挂 ${tree.owed} 份礼物，再送礼可获得抽奖机会`
  if (!tree.chances) return '每挂上一份礼物，获得一次抽奖机会'
  if (!tree.gifts.some(g=>g.sender.id!==me)) return '等朋友挂上新礼物吧，机会会为你保留'
  return ''
}

export class ApiError extends Error {
  readonly status:number
  constructor(status:number, message:string) { super(message); this.status=status }
}

export async function request<T>(suffix='', id?:string, body?:object, method='GET'):Promise<T> {
  const headers = new Headers()
  if(id) headers.set('X-Christmas-Account',id)
  if(body) headers.set('Content-Type','application/json')
  const url='/site-api/api/christmas/trees'+suffix
  const run=()=>fetch(url,{method,headers,body:body && JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(12000)})
  // Both mutations carrying a requestId are safe to repeat if the connection breaks.
  let response: Response
  try {
    response=await run()
  } catch {
    if (!body || !('requestId' in body)) throw new ApiError(0,'连接中断，请稍后重试')
    response=await run().catch(()=>{throw new ApiError(0,'连接中断，请刷新核对结果')})
  }
  const result=await response.json().catch(()=>null)
  if (!response.ok || !result) {
    const message = result?.error
    const fallback = response.status===403?'你还没有获得邀请':response.status===401?'请先登录':'暂时无法连接圣诞树，请重试'
    throw new ApiError(response.status,typeof message==='string' && /[\u4e00-\u9fff]/.test(message) ? message : fallback)
  }
  return result
}
