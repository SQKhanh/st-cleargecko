import { SOLANA_ACTION_HEADERS } from "@/domain/actions/solana-actions";
import { jsonMissingApiParam } from "@/infra/security";

export function GET() {
  return jsonMissingApiParam("Missing required mint or wallet parameter for Action quote.", true);
}

export function POST() {
  return jsonMissingApiParam("Missing required mint or wallet parameter for Action quote.", true);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: SOLANA_ACTION_HEADERS });
}
