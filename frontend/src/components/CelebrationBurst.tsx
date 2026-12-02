import { useEffect } from 'react';

interface CelebrationBurstProps {
  active: boolean;
  onDone: () => void;
}

const PARTICLES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * 360;
  const distance = 90 + (i % 4) * 35;
  const dx = Math.round(Math.cos((angle * Math.PI) / 180) * distance);
  const dy = Math.round(Math.sin((angle * Math.PI) / 180) * distance - 20);
  const colors = ['#F5C451', '#34D399', '#FDE68A', '#10B981', '#D8AE48'];
  return {
    id: i,
    dx,
    dy,
    color: colors[i % colors.length],
    delayMs: (i % 5) * 35,
    size: i % 2 === 0 ? 8 : 6,
  };
});

export function CelebrationBurst({ active, onDone }: CelebrationBurstProps) {
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(onDone, 1500);
    return () => window.clearTimeout(timer);
  }, [active, onDone]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center overflow-hidden"
    >
      <div className="relative h-4 w-4">
        {PARTICLES.map((p) => (
          <span
            key={p.id}
            className="celebration-particle absolute top-0 left-0 rounded-full"
            style={
              {
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                animationDelay: `${p.delayMs}ms`,
                '--tx': `${p.dx}px`,
                '--ty': `${p.dy}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
