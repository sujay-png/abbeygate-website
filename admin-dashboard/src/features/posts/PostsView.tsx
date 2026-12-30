"use client";

import React, { useState } from "react";
import { Badge, Button, Card, Dialog, Empty, ErrorText, Field, inputClass } from "@/components/ui";
import { PhotoField, savePhoto, type PhotoChange } from "@/components/ui/PhotoField";
import { SeoFields } from "@/components/ui/SeoFields";
import { useAdminStore } from "@/context/AdminStoreContext";
import { RichText } from "@/features/posts/RichText";
import { api, messageOf } from "@/lib/api-client";
import type { PostInput } from "@/lib/post-payload";
import type { WpPost } from "@/types/admin";

export function PostDialog({ post, onClose }: { post: WpPost | null; onClose: () => void }) {
  const { state, setState, notify, confirmAction } = useAdminStore();
  const [title, setTitle] = useState(post?.title ?? "");
  const [excerpt, setExcerpt] = useState(post?.excerpt ?? "");
  /** null until the body is edited, so an untouched article is never rewritten. */
  const [content, setContent] = useState<string | null>(null);
  const [photo, setPhoto] = useState<PhotoChange>(null);
  const [seo, setSeo] = useState(post?.seo ?? { title: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isLive = post?.status === "publish";
  const canSetSeo = post ? post.seo !== null : state.posts.some((p) => p.seo !== null);

  const save = async (status: "publish" | "draft") => {
    if (!title.trim()) return setError("Enter a title.");
    setBusy(true);
    setError("");
    try {
      const body: PostInput = {};
      if (title.trim() !== post?.title) body.title = title.trim();
      if (excerpt.trim() !== (post?.excerpt ?? "")) body.excerpt = excerpt.trim();
      if (content !== null) body.content = content;
      if (status !== post?.status) body.status = status;
      if (seo.title.trim() !== (post?.seo?.title ?? "")) body.seoTitle = seo.title.trim();
      if (seo.description.trim() !== (post?.seo?.description ?? "")) body.seoDescription = seo.description.trim();
      const photoId = await savePhoto(photo, title);
      if (photoId !== undefined) body.photoId = photoId;
      if (Object.keys(body).length > 0) {
        const saved = post
          ? await api<WpPost>(`/api/posts/${post.id}`, "PUT", body)
          : await api<WpPost>("/api/posts", "POST", body);
        setState((prev) => ({
          ...prev,
          posts: post ? prev.posts.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev.posts],
        }));
      }
      notify(status === "publish" ? (isLive ? "Changes saved." : "Post published.") : isLive ? "Post hidden." : "Draft saved.");
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  const remove = (p: WpPost) =>
    confirmAction({
      title: "Delete this post?",
      message: `“${p.title}” will be removed from the website.`,
      confirmLabel: "Delete post",
      danger: true,
      onConfirm: async () => {
        await api(`/api/posts/${p.id}`, "DELETE");
        setState((prev) => ({ ...prev, posts: prev.posts.filter((x) => x.id !== p.id) }));
        notify("Post deleted.");
        onClose();
      },
    });

  return (
    <Dialog
      title={post ? "Edit post" : "New post"}
      width="max-w-3xl"
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          {post ? (
            <Button variant="danger" className="mr-auto" disabled={busy} onClick={() => remove(post)}>
              Delete
            </Button>
          ) : null}
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={() => void save("draft")}>
            {isLive ? "Hide from website" : "Save draft"}
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save("publish")}>
            {busy ? "Saving…" : isLive ? "Save changes" : "Publish"}
          </Button>
        </>
      }
    >
      <Field label="Title">
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </Field>
      <PhotoField current={post?.image ?? ""} change={photo} onChange={setPhoto} onError={setError} />
      <Field label="Summary" hint="Shown on the blog page.">
        <textarea
          rows={2}
          value={excerpt}
          onChange={(e) => setExcerpt(e.target.value)}
          className={`${inputClass} py-2.5`}
        />
      </Field>
      <div>
        <span className="mb-1.5 block text-[15px] font-bold text-brand-primary-dark">Article</span>
        <RichText
          label="Article"
          initial={post?.content ?? ""}
          readOnly={post?.contentLocked ?? false}
          onChange={setContent}
        />
        {post?.contentLocked ? (
          <p className="mt-1.5 text-sm text-brand-grey">
            This article has a specially designed layout, so its text cannot be edited here. You can still change the
            title, photo and summary.
          </p>
        ) : null}
      </div>
      {canSetSeo ? (
        <SeoFields
          title={seo.title}
          description={seo.description}
          onChange={(title, description) => setSeo({ title, description })}
        />
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}

export function PostsView({ onEdit }: { onEdit: (post: WpPost) => void }) {
  const { state } = useAdminStore();
  return (
    <Card>
      {state.posts.length === 0 ? (
        <Empty>No posts yet.</Empty>
      ) : (
        <ul className="divide-y divide-brand-line">
          {state.posts.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 hover:bg-brand-page">
              {p.image ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={p.image} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-sm object-cover" />
              ) : (
                <span className="grid h-16 w-24 shrink-0 place-items-center rounded-sm bg-brand-cream text-sm text-brand-grey">
                  No photo
                </span>
              )}
              <div className="min-w-0 flex-1 basis-60">
                <strong className="text-brand-primary-dark">{p.title}</strong>
                <div className="mt-0.5 text-sm text-brand-grey">{p.date}</div>
              </div>
              <Badge tone={p.status === "publish" ? "success" : "neutral"}>
                {p.status === "publish" ? "Published" : "Draft"}
              </Badge>
              {state.canEditMedia ? <Button onClick={() => onEdit(p)}>Edit</Button> : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
