import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

type Point = { x: number; y: number };
const center: Point = { x: 0.5, y: 0.5 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export function AvatarPicker({ current, dirty, canvas, disabled }: {
  current: string;
  dirty: RefObject<boolean>;
  canvas: RefObject<HTMLCanvasElement | null>;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ pointer: number; x: number; y: number } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [point, setPoint] = useState(center);

  function choose(next: File | null) {
    dirty.current = Boolean(next);
    setFile(next);
    if (next || file) setImage(null);
    setError("");
    setZoom(1);
    setPoint(center);
    drag.current = null;
    input.current?.setCustomValidity(next ? "正在读取图片" : "");
    if (!next && input.current) input.current.value = "";
  }

  useEffect(() => {
    if (!file && !current) return;
    const url = file ? URL.createObjectURL(file) : current;
    const source = new Image();
    source.onload = () => {
      setImage(source);
      input.current?.setCustomValidity("");
    };
    source.onerror = () => {
      const message = "无法读取这张图片，请选择 JPEG、PNG 或 WebP 文件。";
      setError(message);
      if (file) input.current?.setCustomValidity(message);
    };
    source.src = url;
    return () => {
      source.onload = source.onerror = null;
      if (file) URL.revokeObjectURL(url);
    };
  }, [file, current]);

  const width = image?.naturalWidth || 1;
  const height = image?.naturalHeight || 1;
  const side = Math.min(width, height) / zoom;
  const halfX = side / (2 * width);
  const halfY = side / (2 * height);
  const x = clamp(point.x, halfX, 1 - halfX);
  const y = clamp(point.y, halfY, 1 - halfY);

  useLayoutEffect(() => {
    const output = canvas.current;
    const context = output?.getContext("2d");
    if (!image || !output || !context) return;
    context.clearRect(0, 0, output.width, output.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, x * width - side / 2, y * height - side / 2, side, side,
      0, 0, output.width, output.height);
  }, [canvas, image, x, y, width, height, side]);

  function pan(dx: number, dy: number) {
    dirty.current = true;
    setPoint(p => ({
      x: clamp(clamp(p.x, halfX, 1 - halfX) + dx * side / width, halfX, 1 - halfX),
      y: clamp(clamp(p.y, halfY, 1 - halfY) + dy * side / height, halfY, 1 - halfY),
    }));
  }

  return <fieldset id="avatar-editor" tabIndex={-1} className="avatar-picker" disabled={disabled}>
    <legend>编辑头像</legend>
    <label className="account-field">
      <span>更换头像</span>
      <input type="file" ref={input} aria-describedby="avatar-file-help" accept="image/png,image/jpeg,image/webp"
        onChange={e => choose(e.target.files?.[0] ?? null)} />
    </label>
    <small id="avatar-file-help">选择照片后可拖动、缩放，保存时自动压缩。</small>
    {error && <p role="alert">{error}</p>}
    {image && <>
      <canvas ref={canvas} width={320} height={320} tabIndex={0} className="avatar-crop"
        aria-label="头像裁切预览" aria-describedby="avatar-crop-help"
        onPointerDown={e => {
          if (disabled || drag.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={e => {
          const last = drag.current;
          if (disabled || last?.pointer !== e.pointerId) return;
          const size = e.currentTarget.getBoundingClientRect().width;
          pan((last.x - e.clientX) / size, (last.y - e.clientY) / size);
          last.x = e.clientX; last.y = e.clientY;
        }}
        onLostPointerCapture={e => { if (drag.current?.pointer === e.pointerId) drag.current = null; }}
        onKeyDown={e => {
          const step = e.shiftKey ? 0.1 : 0.025;
          const directions: Record<string, Point> = {
            ArrowLeft: {x: step, y: 0}, ArrowRight: {x: -step, y: 0},
            ArrowUp: {x: 0, y: step}, ArrowDown: {x: 0, y: -step},
          };
          const move = directions[e.key];
          if (move && !disabled) { e.preventDefault(); pan(move.x, move.y); }
        }} />
      <small id="avatar-crop-help">拖动圆形预览调整位置。方形照片可先放大再拖动。</small>
      <label className="avatar-zoom">缩放
        <input type="range" min="1" max="4" step="0.05" value={zoom}
          onChange={e => { dirty.current = true; setZoom(Number(e.target.value)); }} />
      </label>
    </>}
    {(file || zoom !== 1 || point.x !== center.x || point.y !== center.y) && <button type="button" className="account-text" onClick={() => choose(null)}>取消更换</button>}
  </fieldset>;
}
