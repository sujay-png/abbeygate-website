import { COLLECTIONS } from "@/lib/collections";
import type { Category } from "@/types/admin";

export type CategoryRow = Category & { path: string; depth: number };

/** Parents followed by their children, each with a full path such as "Diaries › A5 Diaries". */
export function categoryTree(categories: Category[]): CategoryRow[] {
  const rows: CategoryRow[] = [];
  const add = (parentId: number, prefix: string, depth: number) => {
    categories
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((c) => {
        const path = prefix ? `${prefix} › ${c.name}` : c.name;
        rows.push({ ...c, path, depth });
        if (depth < 5) add(c.id, path, depth + 1);
      });
  };
  add(0, "", 0);
  return rows;
}

const special: string[] = Object.values(COLLECTIONS).map((c) => c.slug);

/** Outlet and Best Sellers have their own switches, and the old Outlet category has no page on the website. */
export function pickableCategories(categories: Category[]): CategoryRow[] {
  return categoryTree(categories).filter(
    (c) => !special.includes(c.slug) && c.slug !== "diaries-notebooks-sale" && !c.path.startsWith("Outlet ›"),
  );
}
