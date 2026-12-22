import { OfferForm } from "@/components/admin/offer-form";

export default async function EditOfferPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  return <OfferForm productId={productId} />;
}
