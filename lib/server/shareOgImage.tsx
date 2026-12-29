import { ImageResponse } from "next/og";

export const shareOgSize = {
  width: 1200,
  height: 630,
};

export const shareOgContentType = "image/png";

async function readImageDataUrl(url: string): Promise<string | null> {
  if (!url.startsWith("https://")) return null;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "image/jpeg";
    if (!contentType.startsWith("image/")) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > 4_000_000) return null;
    return `data:${contentType};base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function renderShareOgImage(input: {
  title: string;
  description: string;
  imageUrl: string;
}): Promise<ImageResponse> {
  const photo = await readImageDataUrl(input.imageUrl);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0b0b0b",
          color: "#f4f4f4",
        }}
      >
        {photo ? (
          <img
            src={photo}
            alt=""
            width={630}
            height={630}
            style={{ objectFit: "cover" }}
          />
        ) : (
          <div
            style={{
              width: 630,
              height: 630,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#111111",
              fontSize: 72,
              fontWeight: 700,
            }}
          >
            Truz
            <span style={{ color: "#00ff66", marginLeft: 12 }}>•</span>
          </div>
        )}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "56px 48px",
          }}
        >
          <div style={{ fontSize: 28, color: "#00ff66", marginBottom: 18 }}>Truz</div>
          <div
            style={{
              fontSize: 42,
              fontWeight: 700,
              lineHeight: 1.35,
              wordBreak: "break-word",
            }}
          >
            {input.title}
          </div>
          <div
            style={{
              marginTop: 24,
              fontSize: 26,
              color: "#d4d4d4",
              lineHeight: 1.45,
              wordBreak: "break-word",
            }}
          >
            {input.description}
          </div>
        </div>
      </div>
    ),
    shareOgSize,
  );
}
