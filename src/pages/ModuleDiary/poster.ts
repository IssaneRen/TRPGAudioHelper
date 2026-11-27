import type { WikiModule } from "@/types/wiki";

const inks = ["#344955", "#614244", "#3e4c3c", "#403e59", "#504235"];
export function ink(id: string) {
  const hash = Array.from(id).reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0);
  return inks[hash % inks.length];
}

function lines(ctx: CanvasRenderingContext2D, value: string, width: number, limit: number) {
  const result: string[] = [];
  let current = "";
  for (const letter of Array.from(value)) {
    if (letter === "\n" || ctx.measureText(current + letter).width > width) {
      result.push(current);
      current = "";
      if (result.length === limit) {
        result[limit - 1] = result[limit - 1].slice(0, -1) + "…";
        return result;
      }
      if (letter === "\n") continue;
    }
    current += letter;
  }
  if (current) result.push(current);
  return result;
}

export async function poster(module: WikiModule, nickname: string, rating: number | null, review: string, roleLabel: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("浏览器无法绘制分享图");
  const accent = ink(module.id);
  ctx.fillStyle = "#f4ecdc";
  ctx.fillRect(0, 0, 900, 1200);
  ctx.fillStyle = accent;
  ctx.fillRect(34, 34, 832, 615);
  if (module.cover && (module.cover.startsWith("/content-assets/") || module.cover.startsWith("/wiki/images/") || module.cover.startsWith("https://file.dicecho.com/"))) {
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = module.cover;
      const timeout = AbortSignal.timeout(3500);
      await Promise.race([img.decode(),new Promise<never>((_,reject)=>timeout.addEventListener("abort",()=>reject(Error("图片加载超时")),{once:true}))]);
      const scale = Math.max(832 / img.width, 615 / img.height);
      ctx.save();ctx.beginPath();ctx.rect(34,34,832,615);ctx.clip();
      ctx.drawImage(img,450-img.width*scale/2,342-img.height*scale/2,img.width*scale,img.height*scale);
      ctx.fillStyle = "rgba(19,22,24,.70)";ctx.fillRect(34,34,832,615);ctx.restore();
    } catch { /* 文字封面仍可导出。 */ }
  }
  ctx.strokeStyle = "#bb9f68";
  for (let i=0; i<5; i++) {
    ctx.beginPath();ctx.ellipse(665,228,112+i*21,160+i*20,.55,0,2*Math.PI);ctx.stroke();
  }
  ctx.fillStyle = "#f4ecdc";
  ctx.font = '24px Georgia, serif';ctx.fillText("ISSANE   /   SESSION ARCHIVE",76,108);
  ctx.font = 'bold 66px "Songti SC", "Noto Serif CJK SC", serif';
  const title = lines(ctx,module.displayName,738,4);
  title.forEach((line,i)=>ctx.fillText(line,76,548-(title.length-i-1)*79));
  ctx.font = "23px sans-serif";ctx.fillText([module.ruleSystem,module.duration].filter(Boolean).join("   /   "),78,605);
  ctx.fillStyle = accent;ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(rating ? "★".repeat(rating)+"☆".repeat(5-rating) : "跑团手记",75,747);
  ctx.font = '35px "Songti SC", serif';
  lines(ctx,review || module.summary || module.displayName,740,5).forEach((line,i)=>ctx.fillText(line,78,827+i*51));
  ctx.strokeStyle = accent;ctx.beginPath();ctx.moveTo(78,1110);ctx.lineTo(822,1110);ctx.stroke();
  ctx.font = "24px sans-serif";ctx.fillText(nickname.slice(0,26)+" · "+roleLabel,78,1160);
  ctx.textAlign = "right";ctx.fillText("模组手记 · issane.cn",822,1160);
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("图片生成失败")),"image/png"));
}
