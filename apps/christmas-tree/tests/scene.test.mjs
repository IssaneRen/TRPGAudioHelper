import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spotlightPlan, steps, attachment } from '../src/scene/choreography.ts'

test('聚光灯只扫过候选礼盒并按照服务器结果落定',()=>{
  for(const count of [0,1,2,7,17,180]) {
    const pool=Array.from({length:count},(_,i)=>String(i))
    for(const winner of ['0','another']) {
      const {order,cast}=spotlightPlan([...pool,...pool],winner)
      assert.equal(order.length,steps.length)
      assert.equal(order.at(-1),winner)
      assert.ok(cast.length<=12)
      assert.equal(new Set(cast).size,cast.length)
      assert.ok(cast.every(id=>id===winner || pool.includes(id)))
      assert.ok(order.every(id=>cast.includes(id)))
      if(cast.length>1)assert.ok(order.every((id,i)=>id!==order[i-1]))
    }
  }
})

test('两位候选者轮流点亮，最后一次切换选中中奖礼物',()=>{
  const {order}=spotlightPlan(['a','b'],'b')
  assert.deepEqual(order.slice(-3),['b','a','b'])
})

test('礼物稀疏及密集时都分布在树冠高度内',()=>{
  for(const count of [1,3,7,8,27,256]){
    const levels=new Set()
    for(let i=0;i<count;i++){
      const [angle,y]=attachment(i,count)
      assert.ok(Number.isFinite(angle)&&y>=-2.7&&y<2.35)
      assert.ok(!levels.has(y))
      levels.add(y)
    }
  }
})
