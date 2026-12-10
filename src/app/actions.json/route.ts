import { NextResponse } from "next/server";
import { SOLANA_ACTION_HEADERS } from "@/domain/actions/solana-actions";

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        { pathPattern: "/shield/*", apiPath: "/api/actions/shield/*" },
        { pathPattern: "/api/actions/shield/*", apiPath: "/api/actions/shield/*" },
      ],
    },
    { status: 200, headers: SOLANA_ACTION_HEADERS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: SOLANA_ACTION_HEADERS });
}
