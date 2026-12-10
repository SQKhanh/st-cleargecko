import type { FiatCurrency } from "./types";

export const APP_VERSION = "13.1.0";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const USDS_MINT = "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA";
export const EURC_MINT = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr";
export const PYUSD_MINT = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
export const BONK_MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
export const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
export const WIF_MINT = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
export const JITOSOL_MINT = "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn";
export const MSOL_MINT = "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So";
export const JLP_MINT = "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4";
export const NVDAX_MINT = "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh";
export const TSLAX_MINT = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";
export const SPYX_MINT = "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W";
export const LIBRA_MINT = "Bo9jh3wsmcC2AjakLWzNmKJ3SgtZmXEcSaW7L2FAvUsU";
export const BERN_MINT = "CKfatsPMUf8SkiURsDXs7eK6GWb4Jsd6UDbs7twMCWxo";
export const CBBTC_MINT = "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij";
export const INF_MINT = "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm";
export const JUPSOL_MINT = "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v";
export const BSOL_MINT = "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1";
export const ORCA_MINT = "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE";
export const RAY_MINT = "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R";
export const DRIFT_MINT = "DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7";
export const PYTH_MINT = "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3";
export const WORMHOLE_ETH_MINT = "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs";
export const WORMHOLE_BTC_MINT = "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh";
export const SPOOF_ETH_DEMO_WALLET = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";

export const LAMPORTS_PER_SOL = 1_000_000_000;
export const LEGACY_ATA_RENT_LAMPORTS = 2_039_280;
export const SIMD437_ATA_RENT_LAMPORTS = 1_488_440;

export interface RegulatedAssetMetadata {
  symbol: string;
  issuer: string;
  kind: "stablecoin" | "tokenized_stock" | "bluechip_wrapped" | "liquid_staking" | "protocol_token";
  displayMode?: "regulated" | "protocol_pool";
}

/**
 * Cryptographic mint-address allowlist for institutional & canonical bridge/pool exemption (INV-03, INV-21, INV-26).
 * Never grant Freeze/Mint/Permanent-Delegate immunity from unverified category labels alone.
 */
export const REGULATED_ASSETS_BY_MINT: Record<string, RegulatedAssetMetadata> = {
  [USDC_MINT]: { symbol: "USDC", issuer: "Circle", kind: "stablecoin" },
  [USDT_MINT]: { symbol: "USDT", issuer: "Tether", kind: "stablecoin" },
  [USDS_MINT]: { symbol: "USDS", issuer: "Sky (MakerDAO)", kind: "stablecoin" },
  [EURC_MINT]: { symbol: "EURC", issuer: "Circle", kind: "stablecoin" },
  [PYUSD_MINT]: { symbol: "PYUSD", issuer: "Paxos / PayPal", kind: "stablecoin" },
  [NVDAX_MINT]: { symbol: "NVDAx", issuer: "Backed xStocks", kind: "tokenized_stock" },
  [TSLAX_MINT]: { symbol: "TSLAx", issuer: "Backed xStocks", kind: "tokenized_stock" },
  [SPYX_MINT]: { symbol: "SPYx", issuer: "Backed xStocks", kind: "tokenized_stock" },
  [CBBTC_MINT]: { symbol: "cbBTC", issuer: "Coinbase Custody", kind: "bluechip_wrapped" },
  [WORMHOLE_ETH_MINT]: { symbol: "wETH", issuer: "Wormhole Portal Bridge", kind: "bluechip_wrapped" },
  [WORMHOLE_BTC_MINT]: { symbol: "wBTC", issuer: "Wormhole Portal Bridge", kind: "bluechip_wrapped" },
  [JITOSOL_MINT]: { symbol: "JitoSOL", issuer: "Jito Stake Pool", kind: "liquid_staking" },
  [MSOL_MINT]: { symbol: "mSOL", issuer: "Marinade Stake Pool", kind: "liquid_staking" },
  [INF_MINT]: { symbol: "INF", issuer: "Sanctum Infinity Stake Pool", kind: "liquid_staking", displayMode: "protocol_pool" },
  [JUPSOL_MINT]: { symbol: "jupSOL", issuer: "Jupiter Staked SOL Pool", kind: "liquid_staking", displayMode: "protocol_pool" },
  [BSOL_MINT]: { symbol: "bSOL", issuer: "BlazeStake Stake Pool", kind: "liquid_staking", displayMode: "protocol_pool" },
  [JLP_MINT]: { symbol: "JLP", issuer: "Jupiter Perps Pool", kind: "liquid_staking" },
  [ORCA_MINT]: { symbol: "ORCA", issuer: "Orca Protocol", kind: "protocol_token", displayMode: "protocol_pool" },
  [RAY_MINT]: { symbol: "RAY", issuer: "Raydium Protocol", kind: "protocol_token", displayMode: "protocol_pool" },
  [DRIFT_MINT]: { symbol: "DRIFT", issuer: "Drift Protocol", kind: "protocol_token", displayMode: "protocol_pool" },
  [PYTH_MINT]: { symbol: "PYTH", issuer: "Pyth Network", kind: "protocol_token", displayMode: "protocol_pool" },
};

export const REGULATED_STABLECOINS: Record<string, { symbol: string; issuer: string }> = {
  [USDC_MINT]: { symbol: "USDC", issuer: "Circle" },
  [USDT_MINT]: { symbol: "USDT", issuer: "Tether" },
  [USDS_MINT]: { symbol: "USDS", issuer: "Sky (MakerDAO)" },
  [EURC_MINT]: { symbol: "EURC", issuer: "Circle" },
  [PYUSD_MINT]: { symbol: "PYUSD", issuer: "Paxos / PayPal" },
};

export function getRegulatedAssetByMint(mint: string): RegulatedAssetMetadata | null {
  return REGULATED_ASSETS_BY_MINT[mint] ?? null;
}

export const CANONICAL_PROTECTED_SYMBOLS: Record<string, string> = {
  SOL: SOL_MINT,
  WSOL: SOL_MINT,
  USDC: USDC_MINT,
  USDT: USDT_MINT,
  USDS: USDS_MINT,
  EURC: EURC_MINT,
  PYUSD: PYUSD_MINT,
  JUP: JUP_MINT,
  JLP: JLP_MINT,
  BONK: BONK_MINT,
  WIF: WIF_MINT,
  JITOSOL: JITOSOL_MINT,
  MSOL: MSOL_MINT,
  INF: INF_MINT,
  JUPSOL: JUPSOL_MINT,
  BSOL: BSOL_MINT,
  ORCA: ORCA_MINT,
  RAY: RAY_MINT,
  DRIFT: DRIFT_MINT,
  PYTH: PYTH_MINT,
  ETH: WORMHOLE_ETH_MINT,
  WETH: WORMHOLE_ETH_MINT,
  BTC: WORMHOLE_BTC_MINT,
  WBTC: WORMHOLE_BTC_MINT,
  CBBTC: CBBTC_MINT,
  NVDAX: NVDAX_MINT,
  TSLAX: TSLAX_MINT,
  SPYX: SPYX_MINT,
};

export const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export const DEFAULT_DEMO_MERCHANT = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
export const DEFAULT_SAMPLE_WALLET = "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg";
export const RUG_TRAP_WALLET = "2bFsDxjvowTmknymHx4y4rriLnW1EYhvmFcLm9jftLeW";
export const TRADER_SAMPLE_WALLET = "AW4jYyLFbstpitrYET5o5KMfvHcXGAJG5ZrEkUaUtyyK";

export const CORE_PRESET_TOKENS = [
  { id: "bonk", label: "BONK", subtitle: "Community Meme", mint: BONK_MINT },
  { id: "jup", label: "JUP", subtitle: "Jupiter DeFi", mint: JUP_MINT },
  { id: "nvdax", label: "NVDAx", subtitle: "Tokenized Stock", mint: NVDAX_MINT },
  { id: "wif", label: "WIF", subtitle: "dogwifhat", mint: WIF_MINT },
] as const;

export const FIAT_CONFIG: Record<
  FiatCurrency,
  { code: string; symbol: string; name: string; decimals: number }
> = {
  usd: { code: "USD", symbol: "$", name: "US Dollar", decimals: 2 },
  vnd: { code: "VND", symbol: "₫", name: "Vietnamese Dong", decimals: 0 },
  eur: { code: "EUR", symbol: "€", name: "Euro", decimals: 2 },
  gbp: { code: "GBP", symbol: "£", name: "British Pound", decimals: 2 },
  cad: { code: "CAD", symbol: "C$", name: "Canadian Dollar", decimals: 2 },
  aud: { code: "AUD", symbol: "A$", name: "Australian Dollar", decimals: 2 },
  php: { code: "PHP", symbol: "₱", name: "Philippine Peso", decimals: 2 },
  jpy: { code: "JPY", symbol: "¥", name: "Japanese Yen", decimals: 0 },
  sgd: { code: "SGD", symbol: "S$", name: "Singapore Dollar", decimals: 2 },
};

export const DEFAULT_FIAT_RATES: Record<FiatCurrency, number> = {
  usd: 1,
  vnd: 25950,
  eur: 0.92,
  gbp: 0.77,
  cad: 1.43,
  aud: 1.52,
  php: 64.2,
  jpy: 154.0,
  sgd: 1.34,
};

export const PAY_TOKEN_OPTIONS = [
  { mint: USDC_MINT, symbol: "USDC", name: "USD Coin", decimals: 6 },
  { mint: SOL_MINT, symbol: "SOL", name: "Solana", decimals: 9 },
  { mint: BONK_MINT, symbol: "BONK", name: "Bonk", decimals: 5 },
  { mint: JUP_MINT, symbol: "JUP", name: "Jupiter", decimals: 6 },
  { mint: NVDAX_MINT, symbol: "NVDAx", name: "NVIDIA xStock", decimals: 8 },
] as const;

export const COINGECKO_ATTRIBUTION = {
  text: "Data powered by CoinGecko API",
  onchainText: "On-chain DEX data by GeckoTerminal",
  apiUrl: "https://www.coingecko.com/en/api",
  geckoterminalUrl: "https://www.geckoterminal.com",
};
