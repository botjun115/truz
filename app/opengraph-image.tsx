import { ImageResponse } from "next/og";

export const alt = "TRUZ（トゥルーズ）｜努力と挑戦を記録・共有するSNS";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "#0b0b0b",
          color: "#f4f4f4",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            fontSize: 96,
            fontWeight: 700,
            letterSpacing: 8,
          }}
        >
          TRUZ
          <span style={{ color: "#00ff66", marginLeft: 16 }}>•</span>
        </div>
        <div
          style={{
            marginTop: 28,
            fontSize: 36,
            color: "#d4d4d4",
          }}
        >
          努力と挑戦を記録・共有するSNS
        </div>
      </div>
    ),
    size,
  );
}
