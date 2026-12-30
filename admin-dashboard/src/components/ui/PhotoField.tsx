"use client";

import React, { useEffect, useState } from "react";
import { ImagePlus } from "lucide-react";
import { api } from "@/lib/api-client";

const MAX_BYTES = 4 * 1024 * 1024;

export type PhotoChange = File | "remove" | null;

/** Uploads a newly chosen photo. Returns undefined when the photo was not changed. */
export async function savePhoto(change: PhotoChange, name: string): Promise<number | null | undefined> {
  if (change === null) return undefined;
  if (change === "remove") return null;
  const { id } = await api<{ id: number }>(`/api/media?name=${encodeURIComponent(name)}`, "POST", change);
  return id;
}

export function PhotoField({
  current,
  change,
  onChange,
  onError,
}: {
  current: string;
  change: PhotoChange;
  onChange: (change: PhotoChange) => void;
  onError: (message: string) => void;
}) {
  const [preview, setPreview] = useState("");

  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  const shown = change === "remove" ? "" : change ? preview : current;

  const choose = (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      onError("Choose a JPG, PNG or WebP photo.");
      return;
    }
    if (file.size > MAX_BYTES) {
      onError("That photo is over 4 MB. Choose a smaller one.");
      return;
    }
    onError("");
    setPreview(URL.createObjectURL(file));
    onChange(file);
  };

  return (
    <div>
      <span className="mb-1.5 block text-[15px] font-bold text-brand-primary-dark">Main photo</span>
      <div className="flex items-center gap-4">
        <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-sm border border-brand-line bg-brand-page text-brand-grey">
          {shown ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={shown} alt="Current photo" className="size-full object-contain" />
          ) : (
            <ImagePlus size={26} aria-hidden />
          )}
        </div>
        <div className="flex flex-col items-start gap-1">
          <label className="inline-flex min-h-10 cursor-pointer items-center rounded-sm border border-brand-field bg-white px-4 pt-0.5 text-[15px] font-bold text-brand-primary-dark focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-accent hover:border-brand-primary hover:bg-brand-tint">
            {shown ? "Change photo" : "Choose photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {shown ? (
            <button
              type="button"
              onClick={() => onChange(change instanceof File ? null : "remove")}
              className="min-h-9 text-[15px] text-brand-primary underline underline-offset-4"
            >
              {change instanceof File ? "Undo" : "Remove photo"}
            </button>
          ) : null}
          <span className="text-sm text-brand-grey">JPG, PNG or WebP, up to 4 MB</span>
        </div>
      </div>
    </div>
  );
}
