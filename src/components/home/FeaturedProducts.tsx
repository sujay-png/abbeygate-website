import { Container } from "../ui/Container";
import { ProductCard } from "../ui/ProductCard";
import { Button } from "../ui/Button";
import { ArrowIcon } from "../ui/ArrowIcon";
import { ProductScroller } from "./ProductScroller";
import { getFeaturedStoreProducts } from "@/features/products/services/store-products";
import { getProductPriceRangeMap } from "@/features/products/services/pricing";
import { ListingPrice } from "@/features/products/components/ListingPrice";
import { toListingProduct } from "@/features/products/services/filter-helpers";
import { getListingPrices, stripHtml } from "@/features/products/utils/product-helpers";

export const FeaturedProducts = async ({ title = "Best Sellers" }: { title?: string }) => {
  let products: Awaited<ReturnType<typeof getFeaturedStoreProducts>> = [];

  try {
    products = await getFeaturedStoreProducts(6);
    if (products.length > 0) {
      const priceRanges = await getProductPriceRangeMap();
      products = products.map((p) => ({ ...p, base_price_range: priceRanges[p.id] }));
    }
  } catch {
    // Fallback to empty if API unavailable
  }

  return (
    <section className="pt-14 md:pt-16 bg-brand-cream">
      <Container>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-10 gap-5">
          <div className="relative inline-flex items-center gap-1.5">
            <h2 className="font-josefin text-[26px] font-bold tracking-tight text-brand-primary-dark lg:text-[32px]">
              {title}
            </h2>
            <div className="relative -ml-1 translate-y-2.5 w-10 h-10 sm:w-12 sm:h-12 select-none pointer-events-none">
              <ArrowIcon className="w-full h-full object-contain" />
            </div>
          </div>

          <Button href="/collection/best-sellers" variant="primary" className="self-start sm:self-auto">
            Shop Bestsellers
          </Button>
        </div>

        {products.length > 0 ? (
          <ProductScroller>
            {products.map((product) => (
              <div
                key={product.id}
                className="flex-none w-[78%] sm:w-[46%] md:w-[31%] lg:w-[23.5%] min-w-[230px] snap-start flex flex-col"
              >
                <ProductCard
                  title={product.name}
                  description={stripHtml(product.short_description)}
                  price={<ListingPrice product={toListingProduct(product)} />}
                  standardAmount={getListingPrices(product).standardAmount}
                  imageUrl={product.images[0]?.thumbnail || product.images[0]?.src}
                  href={`/product/${product.slug}`}
                />
              </div>
            ))}
          </ProductScroller>
        ) : (
          <p className="text-center text-gray-500 py-8">
            Check back soon for our latest featured products!
          </p>
        )}

        {/* 1px Divider in #713680 */}
        <div className="mt-8 md:mt-10 border-b border-[#713680]" />
      </Container>
    </section>
  );
};
