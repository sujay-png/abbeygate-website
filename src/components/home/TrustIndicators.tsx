import Image from "next/image";
import { Container } from "../ui/Container";

const features = [
  {
    title: "Fully Customisable",
    imageUrl: "/images/icons/Fully_customisable.avif",
  },
  {
    title: "Secure Payment",
    imageUrl: "/images/icons/icon-wallet.webp",
  },
  {
    title: "UK Craftsmanship",
    imageUrl: "/images/icons/union-jack_1.webp",
  },
  {
    title: "Eco-friendly Products",
    imageUrl: "/images/icons/icon-leaves.webp",
  },
];

interface TrustIndicatorsProps {
  compact?: boolean;
  noBorders?: boolean;
}

export const TrustIndicators = ({ compact = false, noBorders = false }: TrustIndicatorsProps = {}) => {
  if (compact) {
    return (
      <div
        className={`flex flex-col md:flex-row md:items-center md:justify-between divide-y divide-gray-200 md:divide-y-0 gap-0 md:gap-4 lg:gap-8 py-6 mt-8 ${
          noBorders ? "" : "border-t border-b border-gray-200"
        }`}
      >
        {features.map((feature, idx) => (
          <div
            key={idx}
            className={`flex items-center gap-3 flex-1 justify-start md:justify-center py-4 md:py-0 ${
              idx !== 0 ? "md:border-l md:border-gray-200 pl-0 md:pl-4 lg:pl-8" : ""
            }`}
          >
            <div className="flex-shrink-0 flex items-center justify-center w-10 h-10">
              <Image
                src={feature.imageUrl}
                alt={feature.title}
                width={56}
                height={56}
                className="object-contain max-w-full max-h-full w-auto h-auto"
              />
            </div>
            <h3 className="font-bold tracking-wide text-brand-primary-dark text-sm">
              {feature.title}
            </h3>
          </div>
        ))}
      </div>
    );
  }

  return (
    <section className="bg-[#452451] text-white py-3.5 md:py-4">
      <Container>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3 items-center">
          {features.map((feature, idx) => (
            <div
              key={idx}
              className="flex items-center justify-start lg:justify-center gap-2.5 sm:gap-3"
            >
              <div className="flex-shrink-0 flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7">
                <Image
                  src={feature.imageUrl}
                  alt=""
                  aria-hidden="true"
                  width={28}
                  height={28}
                  className="object-contain max-w-full max-h-full w-auto h-auto brightness-0 invert"
                />
              </div>
              <span className="font-josefin font-semibold uppercase tracking-[0.1em] text-[11px] sm:text-xs text-white leading-tight">
                {feature.title}
              </span>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
};
