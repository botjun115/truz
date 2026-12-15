"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  deletePrivatePhoto,
  listPrivatePhotos,
  savePrivatePhoto,
} from "@/lib/privateArchiveStorage";

export interface PrivateArchiveItem {
  id: string;
  url: string;
  createdAt: number;
}

export interface UsePrivateArchiveResult {
  items: PrivateArchiveItem[];
  loading: boolean;
  saving: boolean;
  message: string | null;
  addFiles: (files: File[]) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

function revokeUrls(urls: string[]) {
  for (const url of urls) URL.revokeObjectURL(url);
}

export function usePrivateArchive(): UsePrivateArchiveResult {
  const [items, setItems] = useState<PrivateArchiveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const urlsRef = useRef<string[]>([]);
  const mountedRef = useRef(true);

  const replaceItems = useCallback((next: PrivateArchiveItem[]) => {
    revokeUrls(urlsRef.current);
    urlsRef.current = next.map((item) => item.url);
    setItems(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    mountedRef.current = true;

    listPrivatePhotos()
      .then((photos) => {
        if (cancelled) return;
        const next = photos.map((photo) => ({
          id: photo.id,
          url: URL.createObjectURL(photo.blob),
          createdAt: photo.createdAt,
        }));
        if (cancelled) {
          revokeUrls(next.map((item) => item.url));
          return;
        }
        urlsRef.current = next.map((item) => item.url);
        setItems(next);
      })
      .catch(() => {
        if (!cancelled) {
          setMessage("保存済みの写真を読み込めませんでした。");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      mountedRef.current = false;
      revokeUrls(urlsRef.current);
      urlsRef.current = [];
    };
  }, []);

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0 || saving) return;
      setSaving(true);
      setMessage(null);

      let saved = 0;
      let duplicates = 0;
      let rejected = 0;
      let failed = 0;
      let quota = false;
      const base = Date.now();

      try {
        for (let index = 0; index < files.length; index += 1) {
          const createdAt = base + (files.length - index);
          const result = await savePrivatePhoto(files[index], createdAt);
          if (result.status === "saved") saved += 1;
          else if (result.status === "duplicate") duplicates += 1;
          else if (result.status === "rejected") rejected += 1;
          else {
            failed += 1;
            quota = quota || result.quota;
          }
        }

        const photos = await listPrivatePhotos();
        if (!mountedRef.current) return;
        replaceItems(
          photos.map((photo) => ({
            id: photo.id,
            url: URL.createObjectURL(photo.blob),
            createdAt: photo.createdAt,
          })),
        );

        if (quota) {
          setMessage(
            "この端末の保存容量が不足しているため、追加できなかった写真があります。保存済みの写真はそのまま残っています。",
          );
        } else if (failed > 0) {
          setMessage(
            `${saved}枚を保存しました。${failed}枚は保存できませんでした。保存済みの写真はそのまま残っています。`,
          );
        } else if (duplicates > 0 && saved === 0 && rejected === 0) {
          setMessage("同じ写真は追加していません。");
        } else if (duplicates > 0) {
          setMessage(`${saved}枚を保存しました。同じ写真 ${duplicates}枚は追加していません。`);
        } else if (rejected > 0 && saved === 0) {
          setMessage("画像ファイルだけを保存できます。");
        } else if (saved > 0) {
          setMessage(null);
        }
      } catch {
        setMessage("写真の保存中に問題が起きました。保存済みの写真はそのまま残っています。");
      } finally {
        setSaving(false);
      }
    },
    [replaceItems, saving],
  );

  const remove = useCallback(
    async (id: string) => {
      setMessage(null);
      try {
        await deletePrivatePhoto(id);
        const target = items.find((item) => item.id === id);
        if (target) {
          URL.revokeObjectURL(target.url);
          urlsRef.current = urlsRef.current.filter((url) => url !== target.url);
        }
        setItems((current) => current.filter((item) => item.id !== id));
      } catch {
        setMessage("この写真を削除できませんでした。ほかの写真はそのまま残っています。");
      }
    },
    [items],
  );

  return { items, loading, saving, message, addFiles, remove };
}
