"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";

export function SourceLetterLink({
  source,
  reference,
}: {
  source: string;
  reference: string;
}) {
  const { hasPermission } = usePermissions();
  if (!hasPermission("manage_document_register") || !reference) return null;

  return (
    <Button variant="outline" size="sm" asChild>
      <Link
        href={{
          pathname: "/dashboard/document-management",
          query: { source, reference },
        }}
      >
        Create related letter
      </Link>
    </Button>
  );
}
