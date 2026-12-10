import { jsonMissingApiParam } from "@/infra/security";

export function GET() {
  return jsonMissingApiParam("Missing required Solana wallet address parameter.");
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
