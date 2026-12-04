import LogisticsQuotationPrintPage from "@/modules/logistics/LogisticsQuotationPrintPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LogisticsQuotationPrintPage quotationId={id} />;
}
