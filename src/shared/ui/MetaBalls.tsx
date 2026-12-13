import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';

import { createMetaBalls } from './meta-balls-engine';
import type { MetaBallsSettings } from './meta-balls-core';

import './MetaBalls.css';

interface MetaBallsProps extends Partial<MetaBallsSettings> {
  className?: string;
  style?: CSSProperties;
}

/** MetaBalls (React Bits): живое поле шаров на WebGL2. Готово к роли фона — реагирует только на свои настройки. */
export function MetaBalls({
  className = '',
  color = '#ffffff',
  cursorBallColor = '#ffffff',
  speed = 0.3,
  enableMouseInteraction = true,
  hoverSmoothness = 0.1,
  animationSize = 30,
  ballCount = 15,
  clumpFactor = 1,
  cursorBallSize = 3,
  enableTransparency = false,
  variant = 'solid',
  motion = 'orbit',
  gooeyness = 0.5,
  stickiness = 0.5,
  stretch = 0.5,
  wobble = 0.5,
  lineWidth = 1.5,
  rings = 4,
  clickBurst = true,
  intro = true,
  paused = false,
  dpr,
  style,
}: MetaBallsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const settings: MetaBallsSettings = {
    color,
    cursorBallColor,
    speed,
    enableMouseInteraction,
    hoverSmoothness,
    animationSize,
    ballCount,
    clumpFactor,
    cursorBallSize,
    enableTransparency,
    variant,
    motion,
    gooeyness,
    stickiness,
    stretch,
    wobble,
    lineWidth,
    rings,
    clickBurst,
    intro,
    paused,
    dpr,
  };
  const settingsRef = useRef<MetaBallsSettings>(settings);
  const engineRef = useRef<ReturnType<typeof createMetaBalls>>(null);

  /* Новые пропсы кладём в ref и просим движок перерисовать кадр — без перезапуска WebGL. */
  useEffect(() => {
    settingsRef.current = settings;
    engineRef.current?.refresh();
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const engine = createMetaBalls(canvas, container, () => settingsRef.current);
    if (!engine) return;
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div ref={containerRef} className={`metaballs-container ${className}`.trim()} style={style}>
      <canvas ref={canvasRef} className="metaballs-canvas" />
    </div>
  );
}
