import { Files } from "lucide-react";
import type { FrontendModuleDefinition } from "@/modules/types";

export const documentsModule: FrontendModuleDefinition = {
  id: "document-management",
  name: "Document and Letter Management",
  description:
    "Register correspondence, prepare letter templates and review documents.",
  backendModule: "Modules\\DocumentManagement",
  routePrefixes: ["/dashboard/document-management"],
  navItems: [
    {
      moduleId: "document-management",
      placement: "primary",
      translationKey: "nav.document_register",
      fallbackLabel: "Document register",
      href: "/dashboard/document-management",
      icon: Files,
      permissions: [
        "view_document_register",
        "manage_document_register",
        "review_document_register",
      ],
    },
  ],
};
