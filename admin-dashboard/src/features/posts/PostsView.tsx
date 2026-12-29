"use client";

import React, { useMemo, useState } from "react";
import { Pencil, FileText, Check, Trash2 } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { slugify } from "@/data/seed";
import { Badge, Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { WpPost } from "@/types/admin";

export type PostsTab = "list" | "form" | "terms";

export function PostsView({
  tab,
  onTabChange,
}: {
  tab: PostsTab;
  onTabChange: (t: PostsTab) => void;
}) {
  const { state, setState, isLive, wpPostsWriteEnabled, notify, confirmAction } =
    useAdminStore();

  const [statusFilter, setStatusFilter] = useState<"all" | "publish" | "draft">("all");
  const [catFilter, setCatFilter] = useState<string>("");
  const [search, setSearch] = useState("");

  // Post form state
  const [editId, setEditId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [tagIds, setTagIds] = useState<number[]>([]);

  // Terms (Categories / Tags) state
  const [termKind, setTermKind] = useState<"categories" | "tags">("categories");
  const [termEditId, setTermEditId] = useState<number | null>(null);
  const [termName, setTermName] = useState("");
  const [termSlug, setTermSlug] = useState("");
  const [termDesc, setTermDesc] = useState("");
  const [termSearch, setTermSearch] = useState("");

  const catById = useMemo(
    () => new Map(state.postCategories.map((c) => [c.id, c.name])),
    [state.postCategories],
  );
  const tagById = useMemo(
    () => new Map(state.postTags.map((t) => [t.id, t.name])),
    [state.postTags],
  );

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.posts.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (catFilter && !p.categoryIds.includes(Number(catFilter))) return false;
      if (q && !`${p.title} ${p.excerpt} ${p.author}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.posts, statusFilter, catFilter, search]);

  const resetPostForm = () => {
    setEditId(null);
    setTitle("");
    setSlug("");
    setExcerpt("");
    setContent("");
    setCategoryIds([]);
    setTagIds([]);
  };

  const openEditPost = (p: WpPost) => {
    setEditId(p.id);
    setTitle(p.title);
    setSlug(p.slug);
    setExcerpt(p.excerpt);
    setContent(p.content);
    setCategoryIds([...p.categoryIds]);
    setTagIds([...p.tagIds]);
    onTabChange("form");
  };

  const savePost = (status: "publish" | "draft") => {
    if (!title.trim()) {
      notify("Enter a post title.");
      return;
    }
    const snap = {
      editId,
      title: title.trim(),
      slug: slug.trim() || slugify(title),
      excerpt: excerpt.trim(),
      content: content.trim(),
      status,
      categoryIds,
      tagIds,
    };

    confirmAction({
      title: snap.editId ? "Update Post?" : status === "publish" ? "Publish Post?" : "Save Post Draft?",
      message: `Are you sure you want to ${snap.editId ? "update" : status === "publish" ? "publish" : "save as draft"} "${snap.title}"?`,
      confirmLabel: status === "publish" ? "Publish" : "Save Draft",
      onConfirm: async () => {
        let savedId = snap.editId ?? Date.now();
        if (isLive) {
          const endpoint = snap.editId ? `/api/posts/${snap.editId}` : "/api/posts";
          const res = await fetch(endpoint, {
            method: snap.editId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(snap),
          });
          const json = (await res.json()) as { id?: number; error?: string };
          if (!res.ok) throw new Error(json.error || "Failed to save post.");
          if (json.id) savedId = json.id;
        }

        const item: WpPost = {
          id: savedId,
          title: snap.title,
          slug: snap.slug,
          excerpt: snap.excerpt,
          content: snap.content,
          status: snap.status,
          date: "Today",
          author: "Admin",
          featuredImage: "",
          categoryIds: snap.categoryIds,
          tagIds: snap.tagIds,
        };
        setState((prev) => ({
          ...prev,
          posts: snap.editId
            ? prev.posts.map((x) => (x.id === snap.editId ? { ...x, ...item } : x))
            : [item, ...prev.posts],
        }));
        notify(status === "publish" ? "Post published." : "Post saved as draft.");
        resetPostForm();
        onTabChange("list");
      },
    });
  };

  const resetTermForm = (nextKind = termKind) => {
    setTermKind(nextKind);
    setTermEditId(null);
    setTermName("");
    setTermSlug("");
    setTermDesc("");
  };

  const saveTerm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termName.trim()) {
      notify("Enter a name.");
      return;
    }
    const cleanName = termName.trim();
    const cleanSlug = termSlug.trim() || slugify(cleanName);
    const label = termKind === "categories" ? "Category" : "Tag";
    const key = termKind === "categories" ? "postCategories" : "postTags";

    confirmAction({
      title: termEditId ? `Update Post ${label}?` : `Add Post ${label}?`,
      message: `Are you sure you want to ${termEditId ? "update" : "create"} "${cleanName}"?`,
      confirmLabel: termEditId ? "Update" : "Add",
      onConfirm: async () => {
        let savedId = termEditId ?? Date.now();
        if (isLive) {
          const endpoint = termEditId
            ? `/api/post-terms/${termKind}/${termEditId}`
            : `/api/post-terms/${termKind}`;
          const res = await fetch(endpoint, {
            method: termEditId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: cleanName, slug: cleanSlug, description: termDesc.trim() }),
          });
          const json = (await res.json()) as { id?: number; error?: string };
          if (!res.ok) throw new Error(json.error || `Failed to save ${label.toLowerCase()}.`);
          if (json.id) savedId = json.id;
        }
        const item = { id: savedId, name: cleanName, slug: cleanSlug, description: termDesc.trim(), count: 0 };
        setState((prev) => ({
          ...prev,
          [key]: termEditId
            ? prev[key].map((x) => (x.id === termEditId ? { ...x, ...item } : x))
            : [...prev[key], item],
        }));
        notify(termEditId ? `${label} updated.` : `${label} added.`);
        resetTermForm();
      },
    });
  };

  const termList = (termKind === "categories" ? state.postCategories : state.postTags).filter(
    (t) =>
      !termSearch.trim() ||
      t.name.toLowerCase().includes(termSearch.trim().toLowerCase()) ||
      t.slug.toLowerCase().includes(termSearch.trim().toLowerCase()),
  );

  const postsPager = usePagination(filteredPosts, 10);
  const termsPager = usePagination(termList, 10);

  const toggleId = (list: number[], id: number, setter: (next: number[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="flex flex-col gap-4">
      {isLive && !wpPostsWriteEnabled ? (
        <div className="rounded-[8px] border border-brand-soft bg-brand-tint px-4 py-2.5 text-xs text-brand-accent">
          Live WordPress posts are loaded. Add <code>WP_USERNAME</code> and{" "}
          <code>WP_APP_PASSWORD</code> to <code>admin-dashboard/.env.local</code> to create, edit, or delete posts.
        </div>
      ) : null}

      <div className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] bg-brand-primary-dark/8 p-1">
        {(
          [
            { id: "list", label: "All Posts" },
            { id: "form", label: editId ? "Edit Post" : "Add Post" },
            { id: "terms", label: "Categories & Tags" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              if (t.id === "form" && tab !== "form") resetPostForm();
              onTabChange(t.id);
            }}
            className={`rounded-[8px] px-4 py-2 text-[13.5px] font-bold transition ${
              tab === t.id
                ? "bg-brand-primary text-white"
                : "text-brand-primary-dark hover:bg-white/60"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. ALL POSTS */}
      {tab === "list" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-brand-primary-dark/14 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "publish" | "draft")}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3 text-sm outline-none focus:border-brand-accent"
              >
                <option value="all">All ({state.posts.length})</option>
                <option value="publish">
                  Published ({state.posts.filter((p) => p.status === "publish").length})
                </option>
                <option value="draft">
                  Drafts ({state.posts.filter((p) => p.status === "draft").length})
                </option>
              </select>

              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3 text-sm outline-none focus:border-brand-accent"
              >
                <option value="">All categories</option>
                {state.postCategories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search posts..."
              className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                  <th className="px-4 py-3">Post</th>
                  <th className="px-4 py-3">Categories &amp; Tags</th>
                  <th className="px-4 py-3">Author / Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-primary-dark/10">
                {postsPager.pageItems.map((p) => (
                  <tr key={p.id} className="hover:bg-brand-tint/35">
                    <td className="px-4 py-3">
                      <div className="flex min-w-[240px] items-center gap-3">
                        <div className="grid h-11 w-14 shrink-0 place-items-center overflow-hidden rounded-[8px] border border-brand-primary-dark/14 bg-brand-cream text-[10px] font-bold text-brand-primary">
                          {p.featuredImage ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={p.featuredImage} alt={p.title} className="h-full w-full object-cover" />
                          ) : (
                            "POST"
                          )}
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openEditPost(p)}
                            className="text-left font-bold text-brand-primary-dark hover:text-brand-primary hover:underline"
                          >
                            {p.title}
                          </button>
                          <div className="truncate text-xs text-brand-grey">{p.excerpt || p.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.categoryIds.map((id) => (
                          <span key={`c-${id}`} className="rounded-[8px] bg-brand-tint px-2 py-0.5 text-[11px] font-bold text-brand-accent">
                            {catById.get(id) || `#${id}`}
                          </span>
                        ))}
                        {p.tagIds.map((id) => (
                          <span key={`t-${id}`} className="rounded-[8px] bg-brand-cream px-2 py-0.5 text-[11px] text-brand-primary-dark">
                            {tagById.get(id) || `#${id}`}
                          </span>
                        ))}
                        {p.categoryIds.length === 0 && p.tagIds.length === 0 ? (
                          <span className="text-xs text-brand-grey">—</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-brand-primary-dark">{p.author}</div>
                      <div className="text-xs text-brand-grey">{p.date}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={p.status === "publish" ? "success" : "warning"}>
                        {p.status === "publish" ? "Published" : "Draft"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditPost(p)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus = p.status === "publish" ? "draft" : "publish";
                            confirmAction({
                              title: nextStatus === "draft" ? "Move Post to Draft?" : "Publish Post?",
                              message: `Change status of "${p.title}" to ${nextStatus === "draft" ? "Draft" : "Published"}?`,
                              confirmLabel: nextStatus === "draft" ? "Draft" : "Publish",
                              onConfirm: async () => {
                                if (isLive) {
                                  const res = await fetch(`/api/posts/${p.id}`, {
                                    method: "PUT",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ status: nextStatus }),
                                  });
                                  const json = (await res.json()) as { error?: string };
                                  if (!res.ok) throw new Error(json.error || "Failed to update post.");
                                }
                                setState((prev) => ({
                                  ...prev,
                                  posts: prev.posts.map((x) =>
                                    x.id === p.id ? { ...x, status: nextStatus } : x,
                                  ),
                                }));
                                notify("Post updated.");
                              },
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                        >
                          {p.status === "publish" ? <><FileText size={13} /> Draft</> : <><Check size={13} /> Publish</>}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            confirmAction({
                              title: "Delete Post?",
                              message: `Are you sure you want to delete "${p.title}"?`,
                              confirmLabel: "Delete",
                              tone: "danger",
                              onConfirm: async () => {
                                if (isLive) {
                                  const res = await fetch(`/api/posts/${p.id}`, { method: "DELETE" });
                                  const json = (await res.json()) as { error?: string };
                                  if (!res.ok) throw new Error(json.error || "Failed to delete post.");
                                }
                                setState((prev) => ({
                                  ...prev,
                                  posts: prev.posts.filter((x) => x.id !== p.id),
                                }));
                                notify("Post deleted.");
                              },
                            })
                          }
                          className="rounded-[8px] border border-[#a42b2b]/25 p-1.5 text-[#a42b2b] hover:bg-[#fcebeb]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredPosts.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-brand-grey">No posts found.</div>
            ) : null}
          </div>
          <Pagination
            page={postsPager.page}
            pageSize={postsPager.pageSize}
            totalItems={postsPager.totalItems}
            onPageChange={postsPager.setPage}
            onPageSizeChange={postsPager.setPageSize}
            pageSizeOptions={[10, 25, 50]}
          />
        </Card>
      ) : null}

      {/* 2. ADD / EDIT POST */}
      {tab === "form" ? (
        <div className="grid items-start gap-5 lg:grid-cols-[1.55fr_1fr]">
          <Card className="flex flex-col gap-3 p-5">
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Title *
              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!editId) setSlug(slugify(e.target.value));
                }}
                placeholder="Post title"
                className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Slug
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Excerpt
              <textarea
                rows={2}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Content
              <textarea
                rows={8}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
          </Card>

          <div className="flex flex-col gap-4">
            <Card className="p-5">
              <h2 className="mb-2.5 text-[15px] font-bold text-brand-primary-dark">Categories</h2>
              <div className="flex flex-wrap gap-1.5">
                {state.postCategories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleId(categoryIds, c.id, setCategoryIds)}
                    className={`rounded-[8px] border px-3 py-1 text-xs ${
                      categoryIds.includes(c.id)
                        ? "border-brand-primary bg-brand-primary font-bold text-white"
                        : "border-brand-primary-dark/15 bg-brand-cream text-brand-primary-dark"
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-2.5 text-[15px] font-bold text-brand-primary-dark">Tags</h2>
              <div className="flex flex-wrap gap-1.5">
                {state.postTags.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleId(tagIds, t.id, setTagIds)}
                    className={`rounded-[8px] border px-3 py-1 text-xs ${
                      tagIds.includes(t.id)
                        ? "border-brand-accent bg-brand-accent font-bold text-white"
                        : "border-brand-primary-dark/15 bg-brand-tint text-brand-accent"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </Card>

            <Card className="flex flex-col gap-2.5 p-5">
              <button
                type="button"
                onClick={() => savePost("publish")}
                className="h-10 rounded-[8px] bg-brand-gold text-sm font-bold text-brand-primary-dark hover:bg-[#c19f3e]"
              >
                Publish
              </button>
              <button
                type="button"
                onClick={() => savePost("draft")}
                className="h-10 rounded-[8px] border border-brand-primary-dark/20 text-sm font-bold text-brand-primary-dark hover:bg-brand-tint"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  resetPostForm();
                  onTabChange("list");
                }}
                className="text-xs text-brand-grey underline"
              >
                Cancel
              </button>
            </Card>
          </div>
        </div>
      ) : null}

      {/* 3. POST CATEGORIES & TAGS */}
      {tab === "terms" ? (
        <div className="flex flex-col gap-4">
          <div className="inline-flex w-fit gap-1 rounded-[8px] bg-white p-1 shadow-xs">
            {(["categories", "tags"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => resetTermForm(k)}
                className={`rounded-[8px] px-3.5 py-1.5 text-[13px] capitalize ${
                  termKind === k ? "bg-brand-primary font-bold text-white" : "text-brand-grey"
                }`}
              >
                Post {k}
              </button>
            ))}
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[310px_1fr]">
            <Card className="p-5">
              <form onSubmit={saveTerm} className="flex flex-col gap-3">
                <h2 className="text-[15px] font-bold text-brand-primary-dark">
                  {termEditId ? "Edit" : "Add"} {termKind === "categories" ? "Category" : "Tag"}
                </h2>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Name *
                  <input
                    value={termName}
                    onChange={(e) => {
                      setTermName(e.target.value);
                      if (!termEditId) setTermSlug(slugify(e.target.value));
                    }}
                    className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Slug
                  <input
                    value={termSlug}
                    onChange={(e) => setTermSlug(e.target.value)}
                    className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Description
                  <textarea
                    rows={2}
                    value={termDesc}
                    onChange={(e) => setTermDesc(e.target.value)}
                    className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="h-9 flex-1 rounded-[8px] bg-brand-primary text-sm font-bold text-white hover:bg-brand-primary-dark"
                  >
                    {termEditId ? "Update" : "Add"}
                  </button>
                  {termEditId ? (
                    <button
                      type="button"
                      onClick={() => resetTermForm()}
                      className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-xs font-bold text-brand-primary-dark"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-brand-primary-dark/14 px-4 py-3">
                <input
                  value={termSearch}
                  onChange={(e) => setTermSearch(e.target.value)}
                  placeholder={`Search post ${termKind}...`}
                  className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
                />
                <span className="text-xs text-brand-grey">{termList.length} items</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Slug</th>
                      <th className="px-4 py-3">Posts</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-primary-dark/10">
                    {termsPager.pageItems.map((t) => (
                      <tr key={t.id} className="hover:bg-brand-tint/35">
                        <td className="px-4 py-3 font-bold text-brand-primary-dark">{t.name}</td>
                        <td className="px-4 py-3 text-xs text-brand-grey">{t.slug}</td>
                        <td className="px-4 py-3">{t.count}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setTermEditId(t.id);
                                setTermName(t.name);
                                setTermSlug(t.slug);
                                setTermDesc(t.description);
                              }}
                              className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmAction({
                                  title: "Delete Term?",
                                  message: `Delete "${t.name}"?`,
                                  confirmLabel: "Delete",
                                  tone: "danger",
                                  onConfirm: async () => {
                                    if (isLive) {
                                      const res = await fetch(
                                        `/api/post-terms/${termKind}/${t.id}`,
                                        { method: "DELETE" },
                                      );
                                      const json = (await res.json()) as { error?: string };
                                      if (!res.ok) throw new Error(json.error || "Failed to delete.");
                                    }
                                    const key =
                                      termKind === "categories" ? "postCategories" : "postTags";
                                    setState((prev) => ({
                                      ...prev,
                                      [key]: prev[key].filter((x) => x.id !== t.id),
                                    }));
                                    notify("Deleted.");
                                  },
                                })
                              }
                              className="rounded-[8px] border border-[#a42b2b]/25 p-1.5 text-[#a42b2b] hover:bg-[#fcebeb]"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={termsPager.page}
                pageSize={termsPager.pageSize}
                totalItems={termsPager.totalItems}
                onPageChange={termsPager.setPage}
                onPageSizeChange={termsPager.setPageSize}
                pageSizeOptions={[10, 25, 50]}
              />
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
