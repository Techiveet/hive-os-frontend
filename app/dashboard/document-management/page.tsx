import type { Metadata } from "next";
import { DocumentRegister } from "./register";

export const metadata: Metadata = {
  title: "Document and Letter Management | Hive ERP",
};

export default async function DocumentManagementPage({
  searchParams,
}: {
  searchParams: Promise<{
    record?: string;
    source?: string;
    reference?: string;
  }>;
}) {
  const { record, source, reference } = await searchParams;
  return (
    <DocumentRegister
      initialRecord={
        typeof record === "string" && /^[1-9]\d*$/.test(record)
          ? Number(record)
          : null
      }
      initialSource={typeof source === "string" ? source : ""}
      initialReference={
        typeof reference === "string" ? reference.slice(0, 255) : ""
      }
    />
  );
}
