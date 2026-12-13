/* Физика и отрисовка фоновых треугольников: без React и без DOM, чтобы компонент оставался тонким. */

/** Один бумажный треугольник в экранных координатах. */
export interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  phase: number;
  accent: boolean;
  alpha: number;
}

export interface Pointer {
  x: number;
  y: number;
  inside: boolean;
}

/* Радиус отталкивания от курсора. */
const REPEL_RADIUS = 170;
const DRAG_ALPHA = 0.42;

/* Токены темы — это hex, поэтому альфу можно добавить строкой. */
function withAlpha(color: string, alpha: number): string {
  const hex = color.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) return color;
  const [r, g, b] = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function makeShard(width: number, height: number, index: number): Shard {
  const accent = index % 3 === 0;
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    vx: 0,
    vy: 0,
    size: 44 + Math.random() * 76,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.16,
    phase: Math.random() * Math.PI * 2,
    accent,
    alpha: accent ? 0.1 + Math.random() * 0.06 : 0.05 + Math.random() * 0.04,
  };
}

export class Shards {
  width = 0;
  height = 0;
  time = 0;
  grabbed: Shard | null = null;
  /** Цвета из токенов темы; меняются вместе с `data-theme`. */
  accent = '#0b7a37';
  ink = '#1e1e1e';

  private items: Shard[] = [];
  private readonly count: number;

  constructor(count: number) {
    this.count = count;
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    if (this.items.length === 0) {
      this.items = Array.from({ length: this.count }, (_, index) => makeShard(width, height, index));
    }
  }

  /** Ближайший треугольник под курсором; верхний в списке считается ближним к пользователю. */
  hit(x: number, y: number): Shard | null {
    for (let index = this.items.length - 1; index >= 0; index -= 1) {
      const shard = this.items[index];
      if (Math.hypot(shard.x - x, shard.y - y) < shard.size * 0.8) return shard;
    }
    return null;
  }

  step(dt: number, pointer: Pointer) {
    this.time += dt;
    const { width, height } = this;

    for (const shard of this.items) {
      if (shard === this.grabbed) {
        /* Захват пружиной: треугольник тянется к курсору, но не прилипает намертво. */
        shard.vx += (pointer.x - shard.x) * 52 * dt - shard.vx * 6 * dt;
        shard.vy += (pointer.y - shard.y) * 52 * dt - shard.vy * 6 * dt;
      } else {
        /* Плавучесть: медленная волна вверх-вниз и снос в сторону. */
        shard.vy += Math.cos(this.time * 0.33 + shard.phase) * 16 * dt;
        shard.vx += Math.sin(this.time * 0.24 + shard.phase * 1.6) * 11 * dt;

        if (pointer.inside) {
          const dx = shard.x - pointer.x;
          const dy = shard.y - pointer.y;
          const distance = Math.hypot(dx, dy) || 1;
          const edge = REPEL_RADIUS + shard.size * 0.5;
          if (distance < edge) {
            const push = Math.pow(1 - distance / edge, 2) * 900 * dt;
            shard.vx += (dx / distance) * push;
            shard.vy += (dy / distance) * push;
          }
        }

        const damp = Math.exp(-0.85 * dt);
        shard.vx *= damp;
        shard.vy *= damp;
      }

      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.angle += shard.spin * dt;

      const margin = shard.size;
      if (shard.x < -margin) shard.x = width + margin;
      if (shard.x > width + margin) shard.x = -margin;
      if (shard.y < -margin) shard.y = height + margin;
      if (shard.y > height + margin) shard.y = -margin;
    }
  }

  draw(context: CanvasRenderingContext2D) {
    context.clearRect(0, 0, this.width, this.height);
    for (const shard of this.items) {
      const held = shard === this.grabbed;
      const color = shard.accent ? this.accent : this.ink;
      const alpha = held ? DRAG_ALPHA : shard.alpha;
      const size = shard.size;

      context.save();
      context.translate(shard.x, shard.y + Math.sin(this.time * 0.5 + shard.phase) * 10);
      context.rotate(shard.angle);
      context.beginPath();
      context.moveTo(0, -size / 2);
      context.lineTo(size * 0.47, size * 0.38);
      context.lineTo(-size * 0.47, size * 0.38);
      context.closePath();
      context.fillStyle = withAlpha(color, alpha);
      context.fill();
      context.lineWidth = 1;
      context.strokeStyle = withAlpha(color, alpha * 1.7);
      context.stroke();
      context.restore();
    }
  }
}
