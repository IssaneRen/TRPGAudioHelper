// Vector stickers, in a shared 256 × 256 local coordinate system.
// All motion is a function of the segment clock so seeking reproduces each frame.
const ink = '#080709', paper = '#fff', gold = '#ffc34b', coral = '#d63549'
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
  // All poses share one soft hat and a monocle on the bird's right.
  // Draw the white cut line first so no white seams cross the brim or tail.
  function crow(mood) {
    const hat='M-78 -16 C-78 -41 -58 -53 -63 -70 Q-67 -79 -75 -63 Q-82 -48 -101 -58 Q-89 -59 -86 -72 C-78 -112 -34 -105 5 -85 Q24 -77 38 -68 C74 -77 93 -58 86 -38 Q79 -16 47 -1 L-55 25 C-80 30 -97 14 -78 -16Z'
    const body='M-68 26 C-68 -9 -29 -42 8 -44 C44 -49 73 -18 77 22 C82 55 57 65 15 65 C-31 67 -69 60 -68 26Z'
    const tail='M-43 42 L-90 55 L-72 70 L-19 61Z'
    const feet='M-18 61 L-19 83 M32 61 L33 81'
    const shade=ctx.createLinearGradient(0,-45,0,66)
    shade.addColorStop(0,'#484244')
    shade.addColorStop(1,'#211e20')
    for(const p of [feet,tail,hat,body]) shape(p,null,paper,13)
    shape(feet,null,ink,6)
    shape(tail,'#282426',ink,4)
    shape(hat,ink,ink,3)
    shape('M-77 -14 Q-44 -62 24 -74 L36 -68 Q-35 -54 -78 -3Z','#605e60',null)
    shape(body,shade,ink,4)
    const white='#fff'
    // Leave the eyes hollow. Only the monocle has a hanging arm.
    shape('M-37 1 L-46 3 L-47 26',null,white,5)
    oval(-20,0,17.5,17.8,null,white,5.5)
    if (mood==='sleep') {
      shape('M-29 0 Q-21 9 -12 0 M25 -4 Q40 9 54 -5',null,white,5)
    } else if (mood==='smirk' || mood==='peek' || mood==='bell') {
      shape('M49 -13 L28 -1 L47 9',null,white,6)
      if(mood==='bell') shape('M-27 -8 L-14 0 L-27 8',null,white,4)
    } else {
      oval(41,-4,16,17,null,white,5.5)
    }
    if (mood==='cards') {
      shape('M-42 -17 L-5 -10 M23 -12 L57 -23',null,white,6)
    }
    shape('M-4 21 Q10 7 27 17 L16 31 Q6 24 -4 21Z',null,white,4.5)
  }
  function wing(x,y,angle) {
    place(x,y,1,angle,()=>{
      shape('M-16 12 Q-22 -8 -13 -33 C-7 -51 9 -44 16 -16 Q24 6 10 18 Q-7 27 -16 12Z','#302c2e',ink,4,true)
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
    wing(58,196,.83)
    wing(185,192,-.62)
    for (let n=0;n<3;n++) oval(178+n*24,25-7*Math.sin(t*Math.PI*3-n),7,7,ink,paper,4)
  }
  function bell() {
    place(188,181,.89,-.3+.26*wave,()=>{
      oval(0,-41,9,12,gold,ink,4,true)
      oval(4*wave,36,12,12,'#fe8545',ink,4,true)
      shape('M-43 17 C-20 3 -42 -37 0 -37 C42 -37 20 3 43 17 Q53 30 39 31 H-39 Q-53 30 -43 17Z',gold,ink,5,true)
      shape('M-32 16 Q18 9 14 -27 Q26 -17 25 0 L31 16Z','#fb8737',null)
      shape('M-42 18 H42',null,ink,4)
      shape('M-19 -4 Q-18 -22 -8 -23 M-22 7 L-22 6',null,paper,6)
    })
    shape('M215 116 Q227 119 230 129 M218 100 Q237 105 240 121',null,gold,5,true)
  }

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (id==='watch') {
    // The lens follows the moving glint, then the wing nudges it back.
    place(121,143,.99,-.18+.09*wave,()=>{
      crow('cards')
      wing(-56,23,.75+.12*wave)
      sparkle(-22+7*wave,-3,.64)
    })
    sparkle(213,41,.72)
  } else if (id==='clock') {
    place(110,134,.94,-.12+.07*wave,()=>crow('peek'))
    place(187,182,.93,.19*wave,()=>{
      oval(0,-47,10,12,null,gold,6,true)
      oval(0,0,43,43,gold,ink,4,true)
      oval(0,0,34,34,'#fff5cf',ink,3)
      shape('M0 0 L-16 -8',null,ink,6)
      place(0,0,1,t*4*Math.PI,()=>shape('M0 0 V-26',null,coral,5))
      oval(0,0,5,5,ink)
    })
    wing(144,196,.57)
    sparkle(201,56,.78)
  } else if (id==='thread') {
    place(110,122,.88,-.08+.07*wave,()=>crow('cards'))
    // A golden thread loops out of the beak and returns.
    const pull=Math.sin(Math.PI*t)
    place(121,143,.58+.42*pull,.1*wave,()=>{
      shape('M0 0 C50 31 41 -51 84 -24 C123 -1 64 52 22 41 C-42 26 -22 85 12 72 C48 57 27 23 -48 46',null,ink,11)
      shape('M0 0 C50 31 41 -51 84 -24 C123 -1 64 52 22 41 C-42 26 -22 85 12 72 C48 57 27 23 -48 46',null,gold,6)
      sparkle(88,-20,.74)
    })
    wing(58,191,1.07)
  } else if (id==='sleep') {
    place(112,154+4*wave,.95,.21,()=>crow('sleep'))
    for (let i=0;i<2;i++) place(188+30*i,85-48*i-6*wave,.7+.22*i,-.13,()=>{
      shape('M-13 -13 H13 L-13 13 H13',null,ink,11,true)
      shape('M-13 -13 H13 L-13 13 H13',null,gold,5)
    })
  } else if (id==='smirk') {
    place(116,135+5*wave,.99,.11+.07*wave,()=>{
      crow(id)
      wing(-5,45,.78+.13*wave)
    })
    shape('M196 49 L209 23 M210 63 L236 48',null,gold,7,true)
  } else if (id==='sun') {
    place(104,143,.86,-.23,()=>crow('peek'))
    wing(166,150,.55+.18*wave)
    place(190,74+12*wave,1,t*Math.PI,()=>{
      for(let i=0;i<8;i++)place(0,0,1,i*Math.PI/4,()=>shape('M0 -39 V-49',null,gold,6,true))
      oval(0,0,31,31,'#ffb129',ink,4,true)
      oval(0,0,21,21,'#ffeb76')
    })
  } else if (id==='news') {
    place(130,113-9*wave,.94,-.06,()=>crow('cards'))
    place(128,190+10*wave,1,.04*wave,()=>{
      shape('M-84 -47 L0 -35 L84 -47 V35 L0 48 L-84 35Z','#fff7df',ink,4,true)
      shape('M0 -35 V46 M-70 -26 L-14 -18 M14 -18 L70 -26',null,ink,6)
      shape('M-69 -11 L-41 -7 V22 L-69 18Z','#524852',null)
      shape('M-34 -5 L-14 -2 M-34 8 L-14 11 M-34 20 L-14 23 M14 -3 L70 -11 M14 10 L70 2 M14 23 L70 15',null,'#64565a',4)
      wing(-84,6,.58)
      wing(84,6,-.58)
    })
  } else if (id==='flock') {
    place(70,85-3*wave,.56,-.14,()=>crow(id))
    place(188,84+3*wave,.56,.18,()=>crow(id))
    place(129,170,.74,.08*wave,()=>crow(id))
    sparkle(117,23,.56)
  } else if (id==='cards') {
    place(111,114,.97,-.05,()=>crow(id))
    cards()
  } else if (id==='bell') {
    place(113,137,.93,-.14,()=>crow(id))
    wing(48,168,-.62+.13*wave)
    bell()
    sparkle(184,40,.83)
  } else if (id==='peek') {
    place(118,135,.97,-.14+.07*wave,()=>crow(id))
    wing(196,145,.44+.18*wave)
    sparkle(210,47,.95)
    sparkle(28,30,.6)
    sparkle(224,187,.62)
  }
  ctx.restore()
}
