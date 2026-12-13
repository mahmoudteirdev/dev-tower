/** 1.4 GiB, 612.0 MiB, 220 B: mono-friendly sizes for tables and logs. */
export function formatBytes(n: number) {
  const units = ["B", "KiB", "MiB", "GiB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${i ? n.toFixed(1) : n} ${units[i]}`;
}
