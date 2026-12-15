// Vector stickers, in a shared 256 × 256 local coordinate system.
// All motion is a function of the segment clock so seeking reproduces each frame.
const ink = '#10122a', paper = '#fffdf3', gold = '#ffbf34', coral = '#ff6377'
const paths = new Map()

export function drawReaction(ctx, id, t = 0) {
  const wave = Math.sin(t * Math.PI * 4)
  const pair = [-1, 1]

  function place(x, y, scale, angle, draw) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.scale(scale, scale)
    draw()
    ctx.restore()
  }
  function paint(path, fill, stroke, width, trim) {
    if (trim) {
      ctx.strokeStyle = paper
      ctx.lineWidth = width + 13
      ctx.stroke(path)
    }
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill(path)
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke(path)
    }
  }
  function shape(d, fill, stroke = ink, width = 4, trim = false) {
    if (!paths.has(d)) paths.set(d, new Path2D(d))
    paint(paths.get(d), fill, stroke, width, trim)
  }
  function oval(x, y, rx, ry, fill, stroke = null, width = 4, trim = false) {
    const path = new Path2D()
    path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    paint(path, fill, stroke, width, trim)
  }
  function sparkle(x,y,size) {
    place(x,y,size * (1 + wave * .12),.14,()=>{
      shape('M0 -21 Q3 -4 16 0 Q3 4 0 21 Q-3 4 -16 0 Q-3 -4 0 -21Z', gold, ink, 3.5, true)
    })
  }
  function eyes(mood) {
    for (const side of pair) {
      place(side * 31,-10,1,0,()=>{
        ctx.scale(side,1)
        oval(17,22,14,7,'#fb8198')
        shape('M10 24l3 -5 M19 24l3 -5',null,'#ffc0b8',2)
        if (mood==='bell' || (mood==='peek' && side===1)) {
          shape(mood==='bell'?'M13 -11 L-11 1 L12 7':'M15 -7 Q3 -11 -13 4 L10 5',null,paper,7)
        } else if (mood==='cards') {
          shape('M-19 -5 L19 -5 C18 23 -19 23 -19 -5Z',paper,null)
          oval(-5,1,8,10,ink)
          shape('M-21 -6 H21',null,ink,5)
          shape('M-15 -15 L8 -18',null,'#878ab7',4)
        } else {
          oval(0,0,21,24,paper,ink,3)
          oval(-3,0,14,18,ink)
          oval(-7,-8,6,6,'white')
          oval(2,6,3,3,'#86dafa')
          if (mood==='peek') shape('M-11 -28 Q0 -37 12 -31',null,paper,4)
        }
      })
    }
    if (mood==='bell' || mood==='peek') {
      shape('M-19 10 Q-2 4 20 7 Q9 34 -4 28 Q-12 25 -19 10Z','#ae2847',ink,3)
      shape('M-10 20 Q-3 14 9 19 Q-2 33 -10 20Z','#ff96a1',null)
    }
    shape('M-19 10 Q-3 -13 19 8 Q5 15 -19 10Z',gold,ink,3)
    shape('M-7 5 L-2 3',null,paper,2.5)
  }
  function crow(mood) {
    for (const side of pair) {
      place(32*side,72,1,-side*.17,()=>{
        shape('M-10 -3 Q-22 15 -16 18 Q-12 21 -5 14 Q-5 25 1 24 Q6 24 8 15 Q15 20 18 16 Q22 11 9 -4Z',gold,ink,4,true)
      })
    }
    shape('M-27 -69 Q-47 -100 -12 -81 Q-5 -102 5 -78 Q60 -81 74 -32 C91 28 81 74 6 76 Q-90 81 -80 3 Q-78 -49 -27 -69Z','#242644',ink,5,true)
    shape('M-72 -7 Q-64 -58 -18 -63 Q18 -74 50 -52 Q23 -60 11 -49 Q-12 -37 -31 -45 Q-50 -43 -72 -7Z','#434976',null)
    shape('M-52 -37 Q-47 -44 -41 -46 M-31 -50 L-27 -51',null,'#8087bf',5)
    shape('M-69 27 Q-45 53 -18 40 Q-2 47 23 40 Q59 46 72 16 Q74 68 7 69 Q-59 73 -69 27Z','#171830',null)
    shape('M-15 49 L-7 54 L0 49 M6 53 L13 57 L20 51',null,'#535a8b',4)
    eyes(mood)
  }
  function wing(x,y,angle) {
    place(x,y,1,angle,()=>{
      shape('M-17 19 Q-30 -5 -11 -35 Q4 -55 8 -30 Q23 -36 17 -9 Q31 -11 18 16 Q0 33 -17 19Z','#383d68',ink,5,true)
      shape('M-12 -12 L-7 -24',null,'#7079b0',4)
    })
  }
  function cards() {
    for (const n of [-1,0,1]) {
      place(117+n*29,184+(n===1?-5+5*wave:7),1,n*.32,()=>{
        shape('M-20 -36 H20 Q26 -36 26 -30 V30 Q26 36 20 36 H-20 Q-26 36 -26 30 V-30 Q-26 -36 -20 -36Z',paper,ink,4,true)
        if (n===0) shape('M-11 -29L-2 -16L-11 -3L-20 -16Z',ink,null)
        else shape('M-9 -8 C-36 -27 -12 -35 -9 -23 C-3 -36 16 -24 -9 -8Z',coral,null)
        if (n===1) shape('M0 25 C-36 -3 -9 -10 0 3 C9 -10 36 -3 0 25Z',coral,null)
      })
    }
    wing(57,187,.83)
    wing(192,182,-.62)
    for (let n=0;n<3;n++) oval(182+n*24,34-7*Math.sin(t*Math.PI*3-n),7,7,ink,paper,4)
  }
  function bell() {
    place(181,165,1,-.3+.26*wave,()=>{
      oval(0,-41,9,12,gold,ink,4,true)
      oval(4*wave,36,12,12,'#fe8545',ink,4,true)
      shape('M-43 17 C-20 3 -42 -37 0 -37 C42 -37 20 3 43 17 Q53 30 39 31 H-39 Q-53 30 -43 17Z',gold,ink,5,true)
      shape('M-32 16 Q18 9 14 -27 Q26 -17 25 0 L31 16Z','#fb8737',null)
      shape('M-42 18 H42',null,ink,4)
      shape('M-19 -4 Q-18 -22 -8 -23 M-22 7 L-22 6',null,paper,6)
    })
    shape('M216 100 Q228 103 231 113 M219 84 Q238 89 244 105',null,gold,5,true)
  }

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (id==='flock') {
    place(69,103-3*wave,.65,-.19,()=>crow(id))
    place(187,103+3*wave,.65,.19,()=>crow(id))
    place(127,164,.78,.08*wave,()=>crow(id))
    sparkle(129,32,.78)
  } else if (id==='cards') {
    place(115,132,1.03,-.05,()=>crow(id))
    cards()
  } else if (id==='bell') {
    place(108,134,1,-.14,()=>crow(id))
    wing(43,148,-.55+.13*wave)
    bell()
    sparkle(177,43,1.03)
  } else if (id==='peek') {
    place(118,132,1.05,-.18+.07*wave,()=>crow(id))
    wing(200,125,.44+.18*wave)
    sparkle(203,47,1.14)
    sparkle(43,60,.75)
    sparkle(218,184,.62)
  }
  ctx.restore()
}
