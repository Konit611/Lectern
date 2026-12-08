// 한 번만 돌려 public/에 PNG 아이콘을 만든다: pnpm tsx scripts/make-icons.tsx
// 검정 바탕에 노란 독서대(lectern): 기울어진 판 + 기둥 + 받침 (S8 디자인)
import { writeFileSync } from "node:fs";
import { ImageResponse } from "next/og";

function Icon({ size }: { size: number }) {
  const u = size / 100;
  return (
    <div style={{ width: size, height: size, display: "flex", background: "#111111", position: "relative" }}>
      {/* 판 */}
      <div
        style={{
          position: "absolute",
          left: 22 * u,
          top: 24 * u,
          width: 56 * u,
          height: 14 * u,
          background: "#ffc72c",
          borderRadius: 3 * u,
          transform: "rotate(-12deg)",
        }}
      />
      {/* 펼친 책 */}
      <div
        style={{
          position: "absolute",
          left: 30 * u,
          top: 18 * u,
          width: 40 * u,
          height: 8 * u,
          background: "#ffffff",
          borderRadius: 2 * u,
          transform: "rotate(-12deg)",
        }}
      />
      {/* 기둥 */}
      <div style={{ position: "absolute", left: 46 * u, top: 40 * u, width: 8 * u, height: 36 * u, background: "#ffc72c" }} />
      {/* 받침 */}
      <div
        style={{ position: "absolute", left: 30 * u, top: 74 * u, width: 40 * u, height: 7 * u, background: "#ffc72c", borderRadius: 2 * u }}
      />
    </div>
  );
}

async function main() {
  for (const [name, size] of [
    ["icon-192.png", 192],
    ["icon-512.png", 512],
    ["apple-touch-icon.png", 180],
  ] as const) {
    const res = new ImageResponse(<Icon size={size} />, { width: size, height: size });
    writeFileSync(`public/${name}`, Buffer.from(await res.arrayBuffer()));
    console.log(`public/${name}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
