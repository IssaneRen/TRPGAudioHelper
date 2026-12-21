// SPDX-License-Identifier: AGPL-3.0-only
const requested = new URLSearchParams(location.search).get("rig");
const rigUrl = /^\/live2d\/[a-zA-Z0-9_-]+\/rig\.json$/.test(requested)
  ? requested
  : "/live2d/baiyu/rig.json";
const canvas = document.querySelector("canvas");
const preview = new Image();
preview.alt = "";
preview.src = rigUrl.replace("rig.json", "preview.png");
canvas.style.background = `url("${preview.src}") center / 103.5% auto no-repeat`;

function fallback(error) {
  console.warn("[Live2D] 已切换到静态立绘", error);
  canvas.replaceWith(preview);
}

// 两枚骰子各有一条从掌心到最高点的位移曲线，按不同的滞空时间计算高度。
function toss(t) {
  return t > 0 && t < 1 ? 4 * t * (1 - t) : 0;
}

async function start() {
  const { createPlayer } = await import("./engine/index.js");
  const player = await createPlayer(canvas, {
    rigUrl,
    cursorFollow: false,
    autoPlay: false,
    view: { zoom: 1.035, panY: 0 },
    physicsConfig: { breathSpeed: 0.82, breathAmp: 0.85 },
  });
  canvas.style.background = "";

  let pointer = null;
  let lastThrow = -Infinity;
  let smile = 0;
  canvas.addEventListener("pointermove", (event) => {
    pointer = {
      x: 2 * event.offsetX / canvas.clientWidth - 1,
      y: 1 - 2 * event.offsetY / canvas.clientHeight,
    };
  });
  canvas.addEventListener("pointerleave", () => { pointer = null; });
  canvas.addEventListener("click", () => {
    const now = performance.now();
    if (now - lastThrow > 1250) lastThrow = now;
  });

  let previous = 0;
  let frame;
  function draw(now) {
    const t = now / 1000;
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    const age = (now - lastThrow) / 1000;
    const height = toss(age / 0.85);
    const nextSmile = Math.max(0, Math.min(1, age * 6, (1.25 - age) * 3));
    if (nextSmile !== smile) {
      smile = nextSmile;
      player.setPartState("mouth_closed", { opacity: 1 - smile });
      player.setPartState("mouth_closed_smile", { visible: true, opacity: smile });
    }

    // 引擎会对指针做平滑插值，限制转头在侧脸立绘可覆盖的角度内。
    player.setCursor(
      pointer ? pointer.x * 0.18 : 0.09 * Math.sin(t * 0.67),
      height * 0.08 + (pointer ? pointer.y * 0.14 : 0.06 * Math.sin(t * 1.2)),
    );
    player.setParams({
      ParamPose: height,
      ParamPoseB: toss((age - 0.08) / 1.02),
      ParamEyeLSmile: smile * 0.55,
      ParamEyeRSmile: smile * 0.55,
      ParamMouthForm: 0,
    });
    player.step(dt, t);
    frame = requestAnimationFrame(draw);
  }

  let visible = false;
  function updatePlayback() {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", updatePlayback);
  canvas.addEventListener("webglcontextlost", () => {
    observer.disconnect();
    document.removeEventListener("visibilitychange", updatePlayback);
    cancelAnimationFrame(frame);
    player.destroy();
    fallback("WebGL2 上下文丢失");
  }, { once: true });
}

start().catch(fallback);
