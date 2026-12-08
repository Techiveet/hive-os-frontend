import CreateLogisticsQuotationPage from "@/modules/logistics/CreateLogisticsQuotationPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CreateLogisticsQuotationPage quotationId={id} />;
}
