import { usedArea, type ScreenMap } from "@/core/map";
import { CANVAS, EACH, WHOLE } from "@/core/show";

export function targetLabel(target: string): string {
  if (target === WHOLE) return "Unica su tutti i ledwall";
  if (target === EACH) return "Ripetuta su ogni ledwall";
  return target === CANVAS ? "Monitor intero, come GrandVJ" : target;
}

/** Mappa in miniatura con accesi gli schermi su cui va la grafica. */
export function TargetIcon({ map, target }: { map: ScreenMap; target: string }) {
  const single = target === WHOLE || target === CANVAS;
  const everywhere = !map.screens.some((s) => s.name === target);
  const area = usedArea(map);
  return (
    <svg viewBox={`${area.x} ${area.y} ${area.width} ${area.height}`} className="h-1.5 w-auto shrink-0" role="img" aria-label={targetLabel(target)}>
      {single ? (
        <rect {...area} fill="currentColor" />
      ) : (
        map.screens.map((s) => (
          <rect key={s.name} x={s.x} y={s.y} width={s.width} height={s.height} fill="currentColor" opacity={everywhere || s.name === target ? 1 : 0.3} />
        ))
      )}
    </svg>
  );
}
