import React from "react";

export function generateStaticParams() {
  return [{ id: "view" }];
}

export default function InvoiceDynamicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
