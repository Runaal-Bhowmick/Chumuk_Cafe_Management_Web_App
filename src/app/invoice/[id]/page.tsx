"use client";

import React from "react";
import { useParams } from "next/navigation";
import { PrintableInvoiceView } from "@/components/PrintableInvoiceView";

export default function PrintableInvoicePage() {
  const params = useParams<{ id?: string | string[] }>();
  const rawId = Array.isArray(params?.id) ? params.id[0] : params?.id;

  return <PrintableInvoiceView overrideId={rawId} />;
}
