import "server-only";

import type { Metadata } from "next";
import { SHARE_PREVIEW_VERSION } from "@/lib/share";
import {
  isShareDocumentId,
  readBooleanField,
  readStringField,
  shareStoreFindUsername,
  shareStoreGet,
} from "@/lib/server/shareFirestore";

const R2_PUBLIC_PREFIX = "https://pub-fe540460f66949e39ed706f73b6a2af5.r2.dev/";
const SITE_DESCRIPTION =
  "Truzは、努力を記録するSNSです。加工なしで挑戦を開始から終了まで残し、日々の努力を共有できます。";

export interface SharePreview {
  title: string;
  description: string;
  url: string;
  imageUrl: string;
  imageUrls: string[];
  type: "article" | "profile" | "website";
}

function publicOrigin(): string {
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS?.trim() === "true") {
    return "http://localhost:3001";
  }
  return "https://www.truz.dev";
}

function defaultImageUrl(): string {
  return `${publicOrigin()}/opengraph-image`;
}

function generatedOgImageUrl(pageUrl: string): string {
  try {
    const pathname = new URL(pageUrl).pathname.replace(/\/$/, "") || "/";
    if (pathname === "/") return defaultImageUrl();
    return `${publicOrigin()}${pathname}/opengraph-image?v=${SHARE_PREVIEW_VERSION}`;
  } catch {
    return defaultImageUrl();
  }
}

function readPublicMediaUrl(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith(R2_PUBLIC_PREFIX) || value.length > 2048) return null;
  return value;
}

function clip(text: string, max: number): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function fallbackPreview(path: string, title = "Truz"): SharePreview {
  return {
    title,
    description: SITE_DESCRIPTION,
    url: `${publicOrigin()}${path}`,
    imageUrl: defaultImageUrl(),
    imageUrls: [],
    type: "website",
  };
}

export function sharePreviewMetadata(preview: SharePreview): Metadata {
  const previewImage = generatedOgImageUrl(preview.url);
  const image = {
    url: previewImage,
    width: 1200,
    height: 630,
    type: "image/png",
    alt: preview.type === "profile" ? "Truzのプロフィール" : "Truzの投稿",
  };
  return {
    title: preview.title,
    description: preview.description,
    openGraph: {
      title: preview.title,
      description: preview.description,
      url: preview.url,
      siteName: "Truz",
      locale: "ja_JP",
      type: preview.type === "profile" ? "profile" : preview.type === "article" ? "article" : "website",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: preview.title,
      description: preview.description,
      images: [previewImage],
    },
  };
}

async function loadAuthorPrivacy(authorId: string): Promise<boolean> {
  const userDoc = await shareStoreGet(`users/${authorId}`);
  return readBooleanField(userDoc?.fields, "isPrivate");
}

async function loadAuthorName(authorId: string, fallback: string | null): Promise<string> {
  const reserved = await shareStoreFindUsername(authorId);
  if (reserved) return reserved;
  if (fallback) return fallback;
  return "ユーザー";
}

async function loadAuthorImage(authorId: string): Promise<string | null> {
  const userDoc = await shareStoreGet(`users/${authorId}`);
  return (
    readPublicMediaUrl(readStringField(userDoc?.fields, "avatarUrl")) ??
    readPublicMediaUrl(readStringField(userDoc?.fields, "coverUrl"))
  );
}

export async function loadPostSharePreview(postId: string): Promise<SharePreview> {
  const path = `/post/${encodeURIComponent(postId)}`;
  if (!isShareDocumentId(postId)) return fallbackPreview(path, "投稿が見つかりません");

  try {
    const postDoc = await shareStoreGet(`feed/${postId}`);
    if (!postDoc?.fields) return fallbackPreview(path, "投稿が見つかりません");

    const authorId = readStringField(postDoc.fields, "authorId");
    const text = readStringField(postDoc.fields, "text");
    if (!authorId || !text) return fallbackPreview(path, "投稿が見つかりません");

    if (await loadAuthorPrivacy(authorId)) {
      return {
        title: "非公開の投稿",
        description: "この投稿は非公開アカウントのものです。",
        url: `${publicOrigin()}${path}`,
        imageUrl: defaultImageUrl(),
        imageUrls: [],
        type: "article",
      };
    }

    const authorName = await loadAuthorName(authorId, readStringField(postDoc.fields, "authorName"));
    const startPhotoUrl = readPublicMediaUrl(readStringField(postDoc.fields, "startPhotoUrl"));
    const endPhotoUrl = readPublicMediaUrl(readStringField(postDoc.fields, "endPhotoUrl"));
    const photoUrl = readPublicMediaUrl(readStringField(postDoc.fields, "photoUrl"));
    const imageUrls = [startPhotoUrl, endPhotoUrl].filter((url): url is string => Boolean(url));
    if (imageUrls.length === 0 && photoUrl) imageUrls.push(photoUrl);
    if (imageUrls.length === 0) {
      const authorImage = await loadAuthorImage(authorId);
      if (authorImage) imageUrls.push(authorImage);
    }
    const imageUrl = imageUrls[0] ?? defaultImageUrl();

    return {
      title: `${authorName}の投稿`,
      description: clip(text, 80),
      url: `${publicOrigin()}${path}`,
      imageUrl,
      imageUrls,
      type: "article",
    };
  } catch {
    return fallbackPreview(path);
  }
}

export async function loadProfileSharePreview(userId: string): Promise<SharePreview> {
  const path = `/profile/${encodeURIComponent(userId)}`;
  if (!isShareDocumentId(userId)) return fallbackPreview(path, "プロフィールが見つかりません");

  try {
    const userDoc = await shareStoreGet(`users/${userId}`);
    const isPrivate = readBooleanField(userDoc?.fields, "isPrivate");
    const authorName = await loadAuthorName(userId, null);
    const imageUrl =
      readPublicMediaUrl(readStringField(userDoc?.fields, "avatarUrl")) ??
      readPublicMediaUrl(readStringField(userDoc?.fields, "coverUrl")) ??
      defaultImageUrl();

    return {
      title: authorName,
      description: isPrivate ? "非公開アカウント · Truz" : "プロフィール · Truz",
      url: `${publicOrigin()}${path}`,
      imageUrl,
      imageUrls: imageUrl === defaultImageUrl() ? [] : [imageUrl],
      type: "profile",
    };
  } catch {
    return fallbackPreview(path);
  }
}
