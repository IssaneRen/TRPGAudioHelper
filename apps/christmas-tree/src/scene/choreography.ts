// The selection is already committed on the server. This sequence controls the light only.
export const steps = [.35,.48,.61,.75,.9,1.06,1.24,1.45,1.69,1.98,2.36]
export const revealTime = 4.16

export function spotlightPlan(ids: string[], winner: string) {
  const eligible = Array.from(new Set([...ids,winner]))
  const order = [winner]
  // Work backwards so that the last switch never points at the same present twice.
  while (order.length<steps.length) {
    const choices = eligible.filter(id => id!==order[0])
    order.unshift(choices[Math.floor(Math.random()*choices.length)] || winner)
  }
  // A large group would hide the chosen gift behind neighbouring boxes in a single ring.
  const cast = Array.from(new Set([...order,...eligible])).slice(0,12)
  return {order,cast}
}

const smallTree = [[-.17,-.05],[.62,-1.44],[-.74,-1.89],[.23,1.36],[.01,-2.65],[-.91,.79],[1.1,-2.39]]
export function attachment(i: number, n: number) {
  if (n<=smallTree.length) return smallTree[i]
  const y = 2.35-5.02*Math.sqrt((i+.48)/n)
  return [2.4*i+.036,y]
}
