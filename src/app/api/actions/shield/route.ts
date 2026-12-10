import { SOLANA_ACTION_HEADERS } from "@/domain/actions/solana-actions";
import { jsonMissingApiParam } from "@/infra/security";

export function GET() {
  return jsonMissingApiParam("Missing required mint parameter for Solana Action.", true);
}

export function POST() {
  return jsonMissingApiParam("Missing required mint parameter for Solana Action.", true);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: SOLANA_ACTION_HEADERS });
}
