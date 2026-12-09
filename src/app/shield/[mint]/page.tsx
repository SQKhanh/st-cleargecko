import React from "react";
import HomePage from "@/app/page";

export const dynamic = "force-dynamic";

export default async function ShieldMintPage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  const { mint } = await params;
  return <HomePage searchParams={Promise.resolve({ mint })} />;
}
