import { formatCompactFiat, formatFiatValue } from "@/domain/format/fiat";
import type { FiatCurrency, TokenShieldReport } from "@/domain/types";

export function MarketContext({ report, currency }: { report: TokenShieldReport; currency: FiatCurrency }) {
  const buyVol = report.tradesSummary.buyVolumeUsd;
  const sellVol = report.tradesSummary.sellVolumeUsd;
  const totalVol = buyVol + sellVol;
  const buyVolPct = totalVol > 0 ? (buyVol / totalVol) * 100 : 0;

  return (
    <section className="cg-surface p-4 sm:p-5">
      <h2 className="text-xl font-semibold tracking-tight text-slate-900">Market activity from CoinGecko</h2>
      {totalVol > 0 && (
        <div className="mt-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="font-medium text-slate-500">
              Recent activity ({report.tradesSummary.sampleCount} trades · {report.tradesSummary.buyRatioPct}% buy orders)
            </span>
            <span className="text-slate-700">
              <strong className="text-emerald-700">{buyVolPct.toFixed(0)}% bought</strong>{" "}
              ({report.tradesSummary.buys} txns · {formatCompactFiat(buyVol, currency, report.fiatRates)}) vs{" "}
              <strong className="text-rose-600">{(100 - buyVolPct).toFixed(0)}% sold</strong>{" "}
              ({report.tradesSummary.sells} txns · {formatCompactFiat(sellVol, currency, report.fiatRates)})
            </span>
          </div>
          <div className="cg-track flex h-1.5 w-full overflow-hidden rounded">
            <div className="cg-bar-safe" style={{ width: `${buyVolPct}%` }} />
            <div className="cg-bar-risk" style={{ width: `${100 - buyVolPct}%` }} />
          </div>
        </div>
      )}

      {report.coinProfile && (
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-500 tabular-nums">
          {report.coinProfile.marketCapRank && (
            <span>
              CoinGecko Rank <strong className="text-slate-900">#{report.coinProfile.marketCapRank}</strong>
            </span>
          )}
          {report.coinProfile.athUsd && (
            <span title="CoinGecko All-Time High price" className="cursor-help">
              ATH <strong className="text-slate-900">{formatFiatValue(report.coinProfile.athUsd, currency, report.fiatRates)}</strong>
              {report.coinProfile.athChangePct !== null && (
                <span className="ml-1 text-rose-600">({report.coinProfile.athChangePct.toFixed(1)}%)</span>
              )}
            </span>
          )}
          {report.coinProfile.change7dPct !== null && (
            <span>
              7D{" "}
              <strong className={report.coinProfile.change7dPct >= 0 ? "text-emerald-700" : "text-rose-600"}>
                {report.coinProfile.change7dPct >= 0 ? "+" : ""}
                {report.coinProfile.change7dPct.toFixed(1)}%
              </strong>
            </span>
          )}
          {report.coinProfile.sentimentUpPct !== null && (
            <span>
              Sentiment <strong className="text-emerald-700">{report.coinProfile.sentimentUpPct.toFixed(0)}% bullish</strong>
            </span>
          )}
        </div>
      )}

      <h3 className="mt-3 border-t border-slate-100 pt-2 text-xs font-semibold text-slate-700">Jupiter buy impact at report time</h3>
      {report.slippageTiers.length === 0 && <p className="cg-ink-warn text-xs">Quotes unavailable</p>}
      <div className="mt-2 flex flex-wrap gap-x-8 gap-y-2 text-xs">
        {report.slippageTiers.map((tier) => (
          <div key={tier.usdAmount} className="flex flex-wrap items-baseline gap-x-2 text-slate-600 tabular-nums">
            <span>{formatFiatValue(tier.usdAmount, currency, report.fiatRates)} </span>
            <strong>{tier.priceImpactPct == null ? "Unavailable" : tier.priceImpactPct.toFixed(2) + "%"}</strong>
            <div className="text-slate-500">{tier.routeSummary}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
