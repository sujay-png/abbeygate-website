import { CategoryPage } from '@/features/products/components/CategoryPage';
import { OUTLET_PATH } from '@/features/products/utils/outlet';
import { generateCategoryMetadata } from '@/lib/seo';

export const revalidate = 3600;

export function generateMetadata() {
  return generateCategoryMetadata(OUTLET_PATH);
}

export default function OutletPage() {
  return <CategoryPage path={OUTLET_PATH} />;
}
