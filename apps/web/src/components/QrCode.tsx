import { encode } from "uqr";

/** Square QR drawn as one SVG path. Always dark on white, as the spec allows for QR codes. */
export function QrCode({ text, label, size = 168 }: { text: string; label: string; size?: number }) {
  const { data, size: cells } = encode(text, { border: 0 });
  let d = "";
  data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${cells} ${cells}`}
      shapeRendering="crispEdges"
      style={{ width: size, height: size, padding: 12, boxSizing: "border-box", background: "#ffffff", borderRadius: 6, flex: "none" }}
    >
      <path d={d} fill="#14171c" />
    </svg>
  );
}
