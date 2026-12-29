
"use client";

import { Image as ImageIcon } from "lucide-react";

export interface ProfileGridItem {
  id: string;
  label: string;
  startUri: string | null;
  endUri: string | null;
  startDate?: string;
  endDate?: string;
}

export interface ProfilePostGridProps {
  items: ProfileGridItem[];
  onSelect?: (postId: string) => void;
}

export function ProfilePostGrid({ items, onSelect }: ProfilePostGridProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <ImageIcon size={30} className="text-faint" strokeWidth={1.6} />
        <p className="text-sm text-soft">No posts yet.</p>
        <p className="text-xs text-faint">Complete a quest to see it here.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-1">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-label={item.label}
          onClick={() => onSelect?.(item.id)}
          className="relative aspect-[9/16] overflow-hidden rounded-media bg-surface-2"
        >
          {item.startUri && item.endUri ? (
            <span className="absolute inset-0 grid grid-cols-2">
              <span className="relative h-full w-full">
                <img
                  src={item.startUri}
                  alt={`${item.label} START`}
                  className="h-full w-full object-cover"
                />
                {item.startDate ? (
                  <span className="absolute bottom-1 left-1 font-mono text-[9px] font-semibold text-white drop-shadow">
                    {item.startDate}
                  </span>
                ) : null}
              </span>
              <span className="relative h-full w-full">
                <img
                  src={item.endUri}
                  alt={`${item.label} END`}
                  className="h-full w-full object-cover"
                />
                {item.endDate ? (
                  <span className="absolute bottom-1 left-1 font-mono text-[9px] font-semibold text-white drop-shadow">
                    {item.endDate}
                  </span>
                ) : null}
              </span>
            </span>
          ) : item.startUri ? (
            <>
              <img
                src={item.startUri}
                alt={item.label}
                className="absolute inset-0 h-full w-full object-cover"
              />
              {item.startDate ? (
                <span className="absolute bottom-1 left-1 font-mono text-[9px] font-semibold text-white drop-shadow">
                  {item.startDate}
                </span>
              ) : null}
            </>
          ) : (
            <span className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] leading-4 text-soft">
              {item.label}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
