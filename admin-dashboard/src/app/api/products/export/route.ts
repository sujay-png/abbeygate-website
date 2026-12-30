import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { type LiveProduct } from "@/lib/import/product-import";
import { productDetails } from "@/lib/import/product-list";
import { wcFetch } from "@/lib/woocommerce";

export const maxDuration = 60;

/** The longer details of every product, read only when someone downloads the list. */
export async function GET(req: Request) {
  try {
    const bin = new URL(req.url).searchParams.get("bin") === "1";
    const load = (page: number) =>
      wcFetch<LiveProduct[]>("/products", {
        params: {
          per_page: 100,
          page,
          status: bin ? "trash" : "any",
          orderby: "id",
          order: "asc",
          _fields: "id,sku,name,weight,description,short_description,meta_data",
        },
      });
    const together = bin ? 1 : 3;
    const pages = await Promise.all(Array.from({ length: together }, (_, i) => load(i + 1)));
    for (let page = together + 1; page <= 20 && pages[pages.length - 1].length === 100; page += 1) {
      pages.push(await load(page));
    }
    return NextResponse.json(pages.flat().map(productDetails));
  } catch (err) {
    return errorResponse(err, "The list could not be downloaded. Please try again.");
  }
}
