import { useRef } from 'react';
import type { CSSProperties, PointerEvent } from 'react';

import './lattice-bg.css';

/** Изометрическая решётка 3×3 из бумажных плиток: реагирует на курсор, но не на касание. */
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
    <div className="lattice" ref={root} onPointerMove={track} onPointerLeave={reset} aria-hidden="true">
      <div className="lattice__plane">
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} className="lattice__tile" style={{ '--i': index } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}
