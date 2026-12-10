import type { Metadata } from "next";
import { DocumentRegister } from "./register";

export const metadata: Metadata = {
  title: "Document and Letter Management | Hive ERP",
};

export default function DocumentManagementPage() {
  return <DocumentRegister />;
}
