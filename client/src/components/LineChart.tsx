// A minimal, dependency-free SVG line chart for progression charts (/kehitys).
// Repo has no chart library and the food page already lazy-loads a 500kB
// barcode scanner only on demand to keep the bundle lean — pulling in a
// charting library for two small line charts isn't worth that tradeoff.
export function LineChart({
  values,
  labels,
  height = 140,
  color = '#34d399',
}: {
  values: number[];
  labels?: string[];
  height?: number;
  color?: string;
}) {
  if (values.length === 0) {
    return <p className="text-sm text-slate-500">Ei dataa.</p>;
  }

  const width = 300;
  const padding = 10;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = values.map((v, i) => {
    const x = values.length === 1 ? width / 2 : padding + (i / (values.length - 1)) * (width - padding * 2);
    const y = height - padding - ((v - min) / range) * (height - padding * 2);
    return { x, y };
  });

  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" preserveAspectRatio="none" style={{ height }}>
        <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={2.5} fill={color} />
        ))}
      </svg>
      {labels && labels.length > 0 && (
        <div className="mt-1 flex justify-between text-[10px] text-slate-500">
          <span>{labels[0]}</span>
          {labels.length > 1 && <span>{labels[labels.length - 1]}</span>}
        </div>
      )}
    </div>
  );
}
