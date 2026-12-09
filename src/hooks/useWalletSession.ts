"use client";

import { useCallback, useState } from "react";

interface InjectedSolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{
    publicKey?: { toString: () => string };
  }>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (tx: unknown) => Promise<{ signature?: string }>;
}

function getInjectedProvider(): {
  provider: InjectedSolanaProvider | null;
  label: string;
} {
  if (typeof window === "undefined") return { provider: null, label: "" };
  const w = window as unknown as {
    solana?: InjectedSolanaProvider;
    solflare?: InjectedSolanaProvider;
  };
  if (w.solana?.connect) return { provider: w.solana, label: "Phantom" };
  if (w.solflare?.connect) return { provider: w.solflare, label: "Solflare" };
  return { provider: null, label: "" };
}

export function useWalletSession() {
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const connectWallet = useCallback(async (): Promise<string | null> => {
    setWalletNotice(null);
    const { provider, label } = getInjectedProvider();
    if (!provider) {
      setWalletNotice(
        "No Phantom/Solflare extension found in this browser — paste any Solana address in My Wallet or Pay Token to audit live."
      );
      return null;
    }
    try {
      const resp = await provider.connect();
      const pub = resp?.publicKey?.toString();
      if (pub) {
        setConnectedWallet(pub);
        setWalletNotice(`Connected ${label} wallet (${pub.slice(0, 4)}..${pub.slice(-4)}).`);
        return pub;
      }
      return null;
    } catch {
      setWalletNotice("Wallet connection was cancelled.");
      return null;
    }
  }, []);

  const disconnectWallet = useCallback(async () => {
    const { provider } = getInjectedProvider();
    try {
      await provider?.disconnect?.();
    } catch {
      // ignore disconnect noise
    }
    setConnectedWallet(null);
    setWalletNotice("Disconnected browser wallet.");
  }, []);

  const signAndSendBase64Tx = useCallback(async (txBase64: string): Promise<string> => {
    const { provider } = getInjectedProvider();
    if (!provider?.signAndSendTransaction) {
      throw new Error(
        "Connected wallet does not support in-browser signAndSendTransaction. Copy unsigned transaction instead."
      );
    }
    const { Transaction, VersionedTransaction } = await import("@solana/web3.js");
    const raw = Uint8Array.from(atob(txBase64), (c) => c.charCodeAt(0));
    let txObj: unknown;
    try {
      txObj = VersionedTransaction.deserialize(raw);
    } catch {
      txObj = Transaction.from(raw);
    }
    const res = await provider.signAndSendTransaction(txObj);
    if (!res?.signature) {
      throw new Error("Wallet closed without returning transaction signature.");
    }
    return res.signature;
  }, []);

  return {
    connectedWallet,
    walletNotice,
    dismissWalletNotice: () => setWalletNotice(null),
    connectWallet,
    disconnectWallet,
    signAndSendBase64Tx,
  };
}
