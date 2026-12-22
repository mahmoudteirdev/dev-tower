/** A static block where content will be. No shimmer: nothing in Dev Tower loops. */
export function Skeleton({ width = "100%", height = 16 }: { width?: number | string; height?: number }) {
  return <span className="ui-skeleton" aria-hidden style={{ width, height }} />;
}

/** Strips at their real 48px height, so nothing jumps when the data lands. */
export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="ui-skeleton-strips" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ui-skeleton-row">
          <Skeleton width="24%" />
          <Skeleton width="16%" />
          <Skeleton width="32%" />
        </div>
      ))}
    </div>
  );
}
