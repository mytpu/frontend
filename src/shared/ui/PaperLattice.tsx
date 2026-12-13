import { useRef } from 'react';
import type { CSSProperties, PointerEvent } from 'react';

import './lattice-bg.css';

type TileRole = 'core' | 'arm' | 'corner';

/* Крест из accent-плиток (центр + четыре луча) и графитовые углы. */
function roleOf(index: number): TileRole {
  if (index === 4) return 'core';
  return index % 2 === 1 ? 'arm' : 'corner';
}

/* Чем ближе к центру, тем выше плитка: отсюда объём без честной геометрии. */
const DEPTH: Record<TileRole, number> = { core: 34, arm: 18, corner: 0 };

/** 3D-логотип: изометрическая решётка 3×3, реагирует на курсор, но не на касание. */
export function PaperLattice() {
  const root = useRef<HTMLDivElement>(null);

  function track(event: PointerEvent<HTMLDivElement>) {
    const element = root.current;
    if (!element || event.pointerType === 'touch') return;

    const rect = element.getBoundingClientRect();
    element.style.setProperty('--lx', ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3));
    element.style.setProperty('--ly', ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3));
  }

  function reset() {
    root.current?.style.removeProperty('--lx');
    root.current?.style.removeProperty('--ly');
  }

  return (
    <div className="lattice-logo" ref={root} onPointerMove={track} onPointerLeave={reset} aria-hidden="true">
      <span className="lattice-logo__shadow" />
      <div className="lattice-logo__float">
        <div className="lattice-logo__plane">
          {Array.from({ length: 9 }, (_, index) => {
            const role = roleOf(index);
            return (
              <span
                key={index}
                className="lattice-logo__tile"
                data-role={role}
                style={{ '--z': `${DEPTH[role]}px` } as CSSProperties}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
