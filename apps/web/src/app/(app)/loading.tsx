import { OrOffline } from "@/components/Offline";
import { Skeleton, SkeletonRows } from "@/components/ui";

/** While an app page's data loads: title and rows at their real sizes, inside the shell. */
export default function Loading() {
  return (
    <OrOffline>
      <span className="ui-sr-only" role="status">Loading…</span>
      <div className="ui-col" style={{ gap: 6 }}>
        <Skeleton width={200} height={26} />
        <Skeleton width={280} height={14} />
      </div>
      <SkeletonRows />
      <SkeletonRows rows={3} />
    </OrOffline>
  );
}
