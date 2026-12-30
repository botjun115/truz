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

function fallbackMark() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#0b0b0b",
        color: "#f4f4f4",
        fontSize: 72,
        fontWeight: 700,
      }}
    >
      Litras
      <span style={{ color: "#00ff66", marginLeft: 12 }}>•</span>
    </div>
  );
}

export async function renderShareOgImage(input: {
  title: string;
  description: string;
  imageUrl: string;
  imageUrls?: string[];
}): Promise<ImageResponse> {
  const requested = (input.imageUrls?.length ? input.imageUrls : [input.imageUrl]).filter(
    (url) => url && !url.endsWith("/opengraph-image"),
  );
  const photos = (
    await Promise.all(requested.slice(0, 2).map((url) => readImageDataUrl(url)))
  ).filter((photo): photo is string => Boolean(photo));

  if (photos.length >= 2) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            background: "#0b0b0b",
          }}
        >
          <img
            src={photos[0]}
            alt=""
            width={600}
            height={630}
            style={{ objectFit: "cover" }}
          />
          <img
            src={photos[1]}
            alt=""
            width={600}
            height={630}
            style={{ objectFit: "cover" }}
          />
        </div>
      ),
      shareOgSize,
    );
  }

  if (photos.length === 1) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            background: "#0b0b0b",
          }}
        >
          <img
            src={photos[0]}
            alt=""
            width={1200}
            height={630}
            style={{ objectFit: "cover" }}
          />
        </div>
      ),
      shareOgSize,
    );
  }

  return new ImageResponse(fallbackMark(), shareOgSize);
}
