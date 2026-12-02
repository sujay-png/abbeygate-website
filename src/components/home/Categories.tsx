import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { ArrowIcon } from "@/components/ui/ArrowIcon";

const FEATURED_COLLECTIONS = [
  {
    title: "DIARIES",
    // TODO: replace with Drive image 1yCm1C-n2bkoYUPyPtAYp_cstYqjNucMb once shared
    image: "/images/categories/diaries-collection.webp",
    href: "/collection/diaries",
  },
  {
    title: "NOTEBOOKS",
    // TODO: replace with Drive image 1XuG-Eis3CmFqhHGtreFIrYjRRyo7_7PG once shared
    image: "/images/categories/notebooks-journals.webp",
    href: "/collection/notebooks",
  },
  {
    title: "INSPIRATION",
    image: "/images/hero/slide-2.jpeg",
    href: "/bespoke/personalisation",
  },
];

export const Categories = () => {
  return (
    <section className="bg-brand-cream pt-14 md:pt-16">
      <Container>
        <div className="mb-8 md:mb-10">
          <div className="relative inline-flex items-center gap-1.5">
            <h2 className="font-josefin text-[26px] font-bold tracking-tight text-brand-primary-dark lg:text-[32px]">
              Featured Collections
            </h2>
            <div className="relative -ml-1 translate-y-2.5 w-10 h-10 sm:w-12 sm:h-12 select-none pointer-events-none">
              <ArrowIcon className="w-full h-full object-contain" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 md:gap-8 pb-12 md:pb-14">
          {FEATURED_COLLECTIONS.map((collection, idx) => (
            <Link key={collection.title} href={collection.href} className="group block">
              <div className="relative aspect-[16/10] overflow-hidden rounded-sm bg-neutral-100">
                <Image
                  src={collection.image}
                  alt={collection.title}
                  fill
                  quality={80}
                  className="object-cover transition duration-500 group-hover:scale-105"
                  sizes="(max-width: 640px) 100vw, 33vw"
                />
              </div>

              <h3 className="mt-3.5 text-center font-josefin text-xs sm:text-sm font-semibold uppercase tracking-[0.14em] text-brand-primary-dark group-hover:text-brand-primary transition-colors">
                {collection.title}
              </h3>
            </Link>
          ))}
        </div>

        {/* 1px Divider in #713680 */}
        <div className="border-b border-[#713680]" />
      </Container>
    </section>
  );
};
