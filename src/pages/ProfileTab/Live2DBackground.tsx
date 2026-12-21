interface Live2DBackgroundProps {
  modelPath: string;
  reducedMotion: boolean;
}

export function Live2DBackground({ modelPath, reducedMotion }: Live2DBackgroundProps) {
  const className = "h-full w-full max-w-[52vh] border-0 [mask-image:linear-gradient(black_80%,transparent)]";

  if (reducedMotion) {
    return (
      <img
        src={modelPath.replace(/rig\.json$/, "preview.png")}
        alt=""
        className={`${className} object-contain object-bottom`}
      />
    );
  }

  return (
    <iframe
      title="白羽 · 点击抛骰"
      className={className}
      src={`/live2d/player.html?rig=${encodeURIComponent(modelPath)}`}
    />
  );
}
