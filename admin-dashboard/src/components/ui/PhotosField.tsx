"use client";

import React, { useEffect, useRef } from "react";
import { ArrowLeft, ImagePlus, X } from "lucide-react";
import { api } from "@/lib/api-client";

const MAX_BYTES = 4 * 1024 * 1024;

/** A photo on the product, or one just chosen that still has to be uploaded. */
export type PhotoItem = { key: string; src: string; id?: number; file?: File };

export const toPhotoItems = (photos: Array<{ id: number; src: string }>): PhotoItem[] =>
  photos.map((p) => ({ key: String(p.id), ...p }));

/** Uploads new photos one at a time, reporting each so that a retry does not upload it again. */
export async function uploadPhotos(
  items: PhotoItem[],
  name: string,
  onUploaded: (key: string, id: number) => void,
): Promise<number[]> {
  const ids: number[] = [];
  for (const item of items) {
    if (item.id) {
      ids.push(item.id);
      continue;
    }
    const { id } = await api<{ id: number }>(`/api/media?name=${encodeURIComponent(name)}`, "POST", item.file);
    onUploaded(item.key, id);
    ids.push(id);
  }
  return ids;
}

export function PhotosField({
  items,
  onChange,
  onError,
}: {
  items: PhotoItem[];
  onChange: (items: PhotoItem[]) => void;
  onError: (message: string) => void;
}) {
  const previews = useRef<string[]>([]);
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const add = (files: File[]) => {
    const good = files.filter(
      (f) => ["image/jpeg", "image/png", "image/webp"].includes(f.type) && f.size <= MAX_BYTES,
    );
    onError(good.length < files.length ? "Photos must be JPG, PNG or WebP, and up to 4 MB each." : "");
    onChange([
      ...items,
      ...good.map((file) => {
        const src = URL.createObjectURL(file);
        previews.current.push(src);
        return { key: src, src, file };
      }),
    ]);
  };

  const moveEarlier = (index: number) => {
    const next = [...items];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onChange(next);
  };

  return (
    <fieldset>
      <legend className="mb-1.5 text-[15px] font-bold text-brand-primary-dark">Photos</legend>
      <ul className="flex flex-wrap gap-3">
        {items.map((item, i) => (
          <li key={item.key} className="w-28">
            <div className="relative size-28 overflow-hidden rounded-sm border border-brand-line bg-brand-page">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.src} alt={`Photo ${i + 1}`} className="size-full object-contain" />
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                title="Remove"
                onClick={() => onChange(items.filter((x) => x.key !== item.key))}
                className="absolute top-1 right-1 grid size-8 place-items-center rounded-sm bg-white/90 text-brand-primary-dark hover:bg-brand-outlet hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            {i === 0 ? (
              <span className="flex min-h-9 items-center justify-center pt-0.5 text-sm font-bold text-brand-primary-dark">
                Main photo
              </span>
            ) : (
              <button
                type="button"
                aria-label={`Move photo ${i + 1} earlier`}
                onClick={() => moveEarlier(i)}
                className="flex min-h-9 w-full items-center justify-center gap-1 text-sm text-brand-primary hover:underline"
              >
                <ArrowLeft size={14} aria-hidden /> <span className="pt-0.5">Move</span>
              </button>
            )}
          </li>
        ))}
        <li>
          <label className="relative grid size-28 cursor-pointer place-items-center content-center gap-1.5 rounded-sm border-2 border-dashed border-brand-field text-[15px] font-bold text-brand-primary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-accent hover:border-brand-primary hover:bg-brand-tint">
            <ImagePlus size={24} aria-hidden />
            Add photos
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                add([...(e.target.files || [])]);
                e.target.value = "";
              }}
            />
          </label>
        </li>
      </ul>
    </fieldset>
  );
}
