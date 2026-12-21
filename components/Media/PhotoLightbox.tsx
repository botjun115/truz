"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function PhotoLightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
    >
      <button
        type="button"
        aria-label="閉じる"
        className="absolute inset-0"
        onClick={onClose}
      />
      <img
        src={src}
        alt={alt}
        className="relative z-10 max-h-[100dvh] max-w-full object-contain"
      />
      <button
        type="button"
        aria-label="閉じる"
        onClick={onClose}
        className="absolute right-4 top-[calc(env(safe-area-inset-top)+16px)] z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white"
      >
        <X size={20} />
      </button>
    </div>,
    document.body,
  );
}

export function VideoLightbox({
  src,
  poster,
  alt,
  onClose,
}: {
  src: string;
  poster?: string | null;
  alt: string;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    const video = videoRef.current;
    if (video) {
      video.muted = false;
      void video.play().catch(() => {
        video.muted = true;
        void video.play().catch(() => undefined);
      });
    }
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, src]);

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={alt}
    >
      <button
        type="button"
        aria-label="閉じる"
        className="absolute inset-0"
        onClick={onClose}
      />
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        className="relative z-10 max-h-[100dvh] max-w-full object-contain"
        playsInline
        autoPlay
        controls
      />
      <button
        type="button"
        aria-label="閉じる"
        onClick={onClose}
        className="absolute right-4 top-[calc(env(safe-area-inset-top)+16px)] z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white"
      >
        <X size={20} />
      </button>
    </div>,
    document.body,
  );
}

export function ZoomablePhoto({
  src,
  alt,
  className,
  buttonClassName = "absolute inset-0",
}: {
  src: string;
  alt: string;
  className?: string;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={`${alt}を拡大`}
        onClick={() => setOpen(true)}
        className={buttonClassName}
      >
        <img src={src} alt={alt} className={className} />
      </button>
      {open ? (
        <PhotoLightbox src={src} alt={alt} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}
