import type { AdminState, Product } from "@/types/admin";

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function formatGBP(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return `£${value.toFixed(2)}`;
}

export function getStockMeta(product: Pick<Product, "stockQty" | "lowStockAt">) {
  if (product.stockQty === null) {
    return { key: "untracked" as const, label: "Stock not tracked", tone: "neutral" as const };
  }
  const qty = Number(product.stockQty ?? 0);
  const low = Number(product.lowStockAt ?? 10);
  if (qty <= 0) return { key: "out" as const, label: "Out of stock", tone: "danger" as const };
  if (qty <= low) return { key: "low" as const, label: "Low stock", tone: "warning" as const };
  return { key: "ok" as const, label: "In stock", tone: "success" as const };
}

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function makeSeedState(): AdminState {
  return {
    products: [
      {
        id: 6688,
        name: "Richmond Quarto 2027 Desk Diary, Day Per Page, Green",
        sku: "FG-GN-P-082-1",
        price: 15.21,
        stockQty: 42,
        lowStockAt: 10,
        category: "Diaries",
        brand: "Richmond",
        tags: ["2027", "Desk Diary"],
        attributes: {
          "Diary Size": ["Quarto"],
          Layout: ["Day Per Page"],
          "Cover Colour": ["Green"],
        },
        status: "publish",
        description: "Classic fine grain desk diary with day-per-page 2027 layout.",
        image: "/images/products/featured-notebook-green.webp",
      },
      {
        id: 6671,
        name: "Abbeygate A5 Hardback Corporate Notebook, Black",
        sku: "AB-NB-A5-BLK",
        price: 9.95,
        stockQty: 6,
        lowStockAt: 12,
        category: "Notebooks",
        brand: "Abbeygate",
        tags: ["Corporate", "A5"],
        attributes: {
          "Diary Size": ["A5"],
          Layout: ["Lined"],
          "Cover Colour": ["Black"],
        },
        status: "publish",
        description: "Smart hardback corporate notebook ready for foil blocking.",
        image: "/images/products/featured-notebook-black.png",
      },
      {
        id: 6654,
        name: "Heritage Pocket 2027 Notebook, Grey",
        sku: "HR-PK-27-GRY",
        price: 7.4,
        stockQty: 85,
        lowStockAt: 15,
        category: "Notebooks",
        brand: "Heritage",
        tags: ["2027", "Pocket"],
        attributes: { "Diary Size": ["Pocket"], "Cover Colour": ["Grey"] },
        status: "publish",
        description: "Compact pocket companion with subtle textured cover.",
        image: "/images/products/featured-notebook-grey.jpg",
      },
      {
        id: 6640,
        name: "Executive Gift Edition Notebook, Red",
        sku: "EX-NB-RED-04",
        price: 18.5,
        stockQty: 0,
        lowStockAt: 10,
        category: "Custom Gifts",
        brand: "Abbeygate",
        tags: ["Gift Set"],
        attributes: { "Diary Size": ["A5"], "Cover Colour": ["Red"] },
        status: "publish",
        description: "Rich red presentation notebook for executive gifting.",
        image: "/images/products/featured-notebook-red.webp",
      },
      {
        id: 6692,
        name: "Dorchester Document Folder with Gusset",
        sku: "DOR-FLD-01",
        price: 24.5,
        stockQty: 18,
        lowStockAt: 5,
        category: "Folders",
        brand: "Dorchester",
        tags: ["Folder"],
        attributes: { "Diary Size": ["A4"], "Cover Colour": ["Black"] },
        status: "draft",
        description: "Structured document folder with expandable gusset.",
        image: "",
      },
    ],
    categories: [
      { id: "c-1", name: "Diaries", slug: "diaries", parent: "", image: "" },
      { id: "c-2", name: "Notebooks", slug: "notebooks", parent: "", image: "" },
      { id: "c-3", name: "Folders", slug: "folders", parent: "", image: "" },
      { id: "c-4", name: "Custom Gifts", slug: "custom-gifts", parent: "", image: "" },
    ],
    brands: [
      { id: "b-1", name: "Abbeygate", slug: "abbeygate", image: "" },
      { id: "b-2", name: "Richmond", slug: "richmond", image: "" },
      { id: "b-3", name: "Heritage", slug: "heritage", image: "" },
      { id: "b-4", name: "Dorchester", slug: "dorchester", image: "" },
    ],
    attributes: [
      { id: "a-1", name: "Diary Size", slug: "diary-size", terms: ["Quarto", "A5", "A4", "Pocket"] },
      { id: "a-2", name: "Layout", slug: "layout", terms: ["Day Per Page", "Week to View", "Lined"] },
      {
        id: "a-3",
        name: "Cover Colour",
        slug: "cover-colour",
        terms: ["Green", "Black", "Grey", "Red", "Navy", "Plum"],
      },
    ],
    tags: [
      { id: "t-1", name: "2027", slug: "2027" },
      { id: "t-2", name: "Corporate", slug: "corporate" },
      { id: "t-3", name: "Desk Diary", slug: "desk-diary" },
      { id: "t-4", name: "Gift Set", slug: "gift-set" },
    ],
    orders: [
      {
        id: "4824",
        customer: "Harbour & Co. Solicitors",
        email: "orders@harbour-co.uk",
        date: "23 Dec 2026",
        items: 50,
        total: 497.5,
        status: "with-sales",
        carrier: "",
        trackingNumber: "",
        shippedDate: "",
      },
      {
        id: "4823",
        customer: "Westbridge Legal LLP",
        email: "studio@westbridge.uk",
        date: "22 Dec 2026",
        items: 120,
        total: 1188.0,
        status: "awaiting-artwork",
        carrier: "",
        trackingNumber: "",
        shippedDate: "",
      },
      {
        id: "4822",
        customer: "Meadows & Partners",
        email: "buying@meadows.uk",
        date: "21 Dec 2026",
        items: 75,
        total: 825.0,
        status: "in-production",
        carrier: "",
        trackingNumber: "",
        shippedDate: "",
      },
      {
        id: "4821",
        customer: "Alder & Sons",
        email: "studio@alder.uk",
        date: "20 Dec 2026",
        items: 12,
        total: 222.0,
        status: "awaiting-despatch",
        carrier: "",
        trackingNumber: "",
        shippedDate: "",
      },
      {
        id: "4820",
        customer: "Northbridge Estates",
        email: "buying@northbridge.uk",
        date: "19 Dec 2026",
        items: 25,
        total: 380.25,
        status: "shipped-tracking",
        carrier: "DPD",
        trackingNumber: "DPD-98431207",
        shippedDate: "22 Dec 2026",
      },
      {
        id: "4819",
        customer: "Kestrel Financial Ltd",
        email: "admin@kestrel.uk",
        date: "17 Dec 2026",
        items: 100,
        total: 740.0,
        status: "completed",
        carrier: "Royal Mail",
        trackingNumber: "RM-442198810GB",
        shippedDate: "18 Dec 2026",
      },
    ],
    coupons: [
      {
        id: "cp-1",
        code: "EARLY2027",
        type: "percent",
        value: 10,
        minSpend: 100,
        assignType: "category",
        assignTarget: "Diaries",
        usageLimit: 100,
        usedCount: 12,
        expiry: "2027-02-28",
        active: true,
      },
      {
        id: "cp-2",
        code: "BULK50",
        type: "fixed",
        value: 50,
        minSpend: 500,
        assignType: "all",
        assignTarget: "All customers",
        usageLimit: 50,
        usedCount: 5,
        expiry: "2027-06-30",
        active: true,
      },
    ],
    enquiries: [
      {
        id: "e-1",
        name: "Sarah Jenkins",
        company: "Harbour & Co.",
        email: "sarah@harbour-co.uk",
        topic: "Bespoke 2027 Quarto Diaries",
        qty: 250,
        status: "new",
        date: "22 Dec 2026",
        notes: "Gold foil logo on front cover.",
      },
      {
        id: "e-2",
        name: "Mark Davies",
        company: "Northbridge Estates",
        email: "mark@northbridge.uk",
        topic: "Embossed A5 Notebooks",
        qty: 100,
        status: "in-progress",
        date: "20 Dec 2026",
        notes: "Waiting for swatch confirmation.",
      },
      {
        id: "e-3",
        name: "Olivia Grant",
        company: "Kestrel Financial",
        email: "olivia@kestrel.uk",
        topic: "Executive Gift Sets",
        qty: 60,
        status: "replied",
        date: "17 Dec 2026",
        notes: "Quote sent & accepted.",
      },
    ],
    tickets: [
      {
        id: "T-104",
        subject: "Artwork foil placement check",
        customer: "Harbour & Co.",
        priority: "High",
        status: "open",
        date: "23 Dec 2026",
        note: "Confirm 12mm offset from bottom edge.",
      },
      {
        id: "T-103",
        subject: "Bulk delivery date request",
        customer: "Northbridge Estates",
        priority: "Normal",
        status: "resolved",
        date: "19 Dec 2026",
        note: "Delivery confirmed for 10 Jan.",
      },
    ],
    posts: [
      {
        id: 101,
        title: "Choosing the Right Corporate Diary Size for 2027",
        slug: "choosing-corporate-diary-size-2027",
        excerpt: "Compare Quarto, A5, A4, and Pocket sizes for your team.",
        content: "A concise guide to selecting the best diary format.",
        status: "publish",
        date: "18 Dec 2026",
        author: "Abbeygate Team",
        featuredImage: "",
        categoryIds: [1],
        tagIds: [1],
      },
    ],
    postCategories: [
      { id: 1, name: "Guides", slug: "guides", description: "", count: 1 },
      { id: 2, name: "News", slug: "news", description: "", count: 0 },
    ],
    postTags: [
      { id: 1, name: "2027", slug: "2027", description: "", count: 1 },
      { id: 2, name: "Corporate", slug: "corporate", description: "", count: 0 },
    ],
  };
}
