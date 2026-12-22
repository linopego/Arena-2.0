import type { ScreenMap } from "@/core/map";
import { EACH, WHOLE } from "@/core/show";

export function targetLabel(target: string): string {
  if (target === WHOLE) return "Tutta l'uscita";
  return target === EACH ? "Ogni schermo" : target;
}

/** Mappa in miniatura con accesi gli schermi su cui va la grafica. */
export function TargetIcon({ map, target }: { map: ScreenMap; target: string }) {
  const everywhere = target === WHOLE || !map.screens.some((s) => s.name === target);
  return (
    <svg viewBox={`0 0 ${map.width} ${map.height}`} className="h-1.5 w-auto shrink-0" role="img" aria-label={targetLabel(target)}>
      {target === WHOLE ? (
        <rect width={map.width} height={map.height} fill="currentColor" />
      ) : (
        map.screens.map((s) => (
          <rect key={s.name} x={s.x} y={s.y} width={s.width} height={s.height} fill="currentColor" opacity={everywhere || s.name === target ? 1 : 0.3} />
        ))
      )}
    </svg>
  );
}
