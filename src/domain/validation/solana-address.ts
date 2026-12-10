const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE58_INDEX = new Map<string, number>(
  [...BASE58_ALPHABET].map((ch, idx) => [ch, idx])
);

/**
 * Decodes a Base58 string into raw bytes, returning null on invalid syntax or length.
 * Used to guarantee exact 32-byte Ed25519 Solana public keys (`INV-17`).
 */
export function decodeBase58Bytes(address: string): Uint8Array | null {
  const clean = address.trim();
  if (clean.length < 32 || clean.length > 44) return null;

  let leadingZeros = 0;
  while (leadingZeros < clean.length && clean[leadingZeros] === "1") {
    leadingZeros++;
  }

  const bytes: number[] = [];
  for (let i = leadingZeros; i < clean.length; i++) {
    const val = BASE58_INDEX.get(clean[i]);
    if (val === undefined) return null;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }

  const totalLen = leadingZeros + bytes.length;
  if (totalLen !== 32) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < bytes.length; i++) {
    out[31 - i] = bytes[i];
  }
  return out;
}

/**
 * Well-known Solana native programs, SPL/Token-2022 programs, burn addresses, and canonical token mints
 * that must NEVER be accepted as payment recipient wallets in Solana Pay (INV-06 / v9.1 MAJOR #1).
 */
const DISALLOWED_PAY_RECIPIENTS = new Set<string>([
  "11111111111111111111111111111111", // System Program
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", // SPL Token Program
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", // Token-2022 Program
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", // Associated Token Account Program
  "ComputeBudget111111111111111111111111111111", // Compute Budget Program
  "Vote111111111111111111111111111111111111111", // Vote Program
  "Stake11111111111111111111111111111111111111", // Stake Program
  "BPFLoaderUpgradeab1e11111111111111111111111", // BPF Loader Upgradeable
  "BPFLoader2111111111111111111111111111111111",
  "Config1111111111111111111111111111111111111",
  "AddressLookupTab1e1111111111111111111111111",
  "Ed25519SigVerify111111111111111111111111111",
  "KeccakSecp256k11111111111111111111111111111",
  "1nc1nerator11111111111111111111111111111111", // Solana Burn Address
  "So11111111111111111111111111111111111111112", // Wrapped SOL Mint
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC Mint
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT Mint
  "SysvarRent111111111111111111111111111111111",
  "SysvarC1ock11111111111111111111111111111111",
  "SysvarRecentB1ockHashes11111111111111111111",
  "SysvarInstructions1111111111111111111111111",
  "SysvarS1otHashes111111111111111111111111111",
  "SysvarEpochSchedu1e111111111111111111111111",
  "SysvarStakeHistory1111111111111111111111111",
  "SysvarRewards111111111111111111111111111111",
]);

export function isValidSolanaAddress(address: string): boolean {
  return decodeBase58Bytes(address) !== null;
}

export function isDisallowedPayRecipient(address: string): string | null {
  const clean = address.trim();
  if (!isValidSolanaAddress(clean)) return null;
  if (DISALLOWED_PAY_RECIPIENTS.has(clean) || /^Sysvar[1-9A-HJ-NP-Za-km-z]{25,}$/.test(clean)) {
    return "Address Safety Block: Cannot send payment to a Solana Program / executable or burn address.";
  }
  return null;
}
