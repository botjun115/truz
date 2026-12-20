"use client";

import { useRef } from "react";
import { Image as ImageIcon, X } from "lucide-react";
import { ZoomablePhoto } from "@/components/Media/PhotoLightbox";
import { usePrivateArchive } from "@/hooks/usePrivateArchive";

export function PrivateArchive() {
  const inputRef = useRef<HTMLInputElement>(null);
  const archive = usePrivateArchive();

  const openPicker = () => {
    inputRef.current?.click();
  };

  return (
    <section className="relative">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-widest text-soft">
          Private Archive
        </h2>
        <button
          type="button"
          onClick={openPicker}
          disabled={archive.saving}
          className="rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-50"
        >
          {archive.saving ? "保存中…" : "写真を追加"}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="pointer-events-none absolute h-px w-px overflow-hidden opacity-0"
        onChange={(event) => {
          const selected = Array.from(event.target.files ?? []);
          event.target.value = "";
          void archive.addFiles(selected);
        }}
      />

      <p className="mb-3 text-xs leading-5 text-faint">
        この端末の中だけに保存します。フィードには出ません。Safariのサイトデータを消すと、このアルバムも消えます。
      </p>

      {archive.message ? (
        <p className="mb-3 text-sm leading-5 text-soft" role="status">
          {archive.message}
        </p>
      ) : null}

      {archive.loading ? (
        <p className="py-8 text-center text-sm text-soft">読み込み中…</p>
      ) : archive.items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <ImageIcon size={30} className="text-faint" strokeWidth={1.6} />
          <p className="text-sm text-soft">まだ写真がありません。</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {archive.items.map((item) => (
            <div
              key={item.id}
              className="relative aspect-square overflow-hidden rounded-media bg-surface-2"
            >
              <ZoomablePhoto
                src={item.url}
                alt="Private archive photo"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => void archive.remove(item.id)}
                aria-label="この写真を削除"
                className="absolute right-1 top-1 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
