interface SectionRailProps {
  sections: string[];
  active: string;
}

/**
 * Fixed editorial index — "03 / 07 · Projects". The number rolls vertically
 * (one stacked column per digit position, translated by index).
 */
export function SectionRail({ sections, active }: SectionRailProps) {
  const index = Math.max(sections.indexOf(active), 0);
  const total = String(sections.length).padStart(2, "0");

  return (
    <div className="section-rail" aria-hidden="true">
      <span className="section-rail-num">
        <span className="section-rail-roll" style={{ transform: `translate3d(0, ${-index * 1.3}em, 0)` }}>
          {sections.map((_, i) => (
            <span key={i}>{String(i + 1).padStart(2, "0")}</span>
          ))}
        </span>
      </span>
      <span className="section-rail-total">/ {total}</span>
      <span className="section-rail-bar">
        <span className="section-rail-fill" style={{ transform: `scaleY(${(index + 1) / sections.length})` }} />
      </span>
      <span className="section-rail-name" key={active}>
        {sections[index]}
      </span>
    </div>
  );
}
