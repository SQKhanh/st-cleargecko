import QRCode from "qrcode";
import { generateSolanaPayReference } from "@/adapters/solana";
import { buildSolanaPayUri } from "@/domain/pay/pay-policy";
import { isValidSolanaAddress } from "@/domain/validation/solana-address";

export async function buildPayReferenceQr(params: {
  safetyBlocked: boolean;
  recipientAddress: string;
  tokenAmount: number;
  payTokenMint: string;
  payTokenDecimals: number;
  memoNote: string;
  reference?: string;
}): Promise<{
  reference: string | null;
  solanaPayUri: string;
  qrDataUrl: string;
}> {
  if (params.safetyBlocked) {
    return { reference: null, solanaPayUri: "", qrDataUrl: "" };
  }

  const candidateRef = params.reference?.trim();
  const reference =
    candidateRef && isValidSolanaAddress(candidateRef)
      ? candidateRef
      : await generateSolanaPayReference();

  const solanaPayUri = buildSolanaPayUri({
    safetyBlocked: false,
    recipientAddress: params.recipientAddress,
    tokenAmount: params.tokenAmount,
    payTokenMint: params.payTokenMint,
    payTokenDecimals: params.payTokenDecimals,
    memoNote: params.memoNote,
    reference,
  });

  if (!solanaPayUri) {
    throw new Error(
      "Invalid payment amount: invoice converts to zero smallest units or unsupported precision."
    );
  }

  const qrDataUrl = await QRCode.toDataURL(solanaPayUri, {
    width: 320,
    margin: 2,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });

  return { reference, solanaPayUri, qrDataUrl };
}
