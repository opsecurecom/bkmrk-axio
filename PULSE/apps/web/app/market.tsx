import { useState, useEffect } from "react";
import { tabs, windows } from "../../../config/filters";
import { explorers } from "../../../config/chains";
import { SlidersHorizontal, Bell, RefreshCw } from "lucide-react";
import {
  useData,
  change,
  set,
  useUI,
  money,
  pct,
  date,
  ago,
  Avatar,
  LinkOut,
  SearchBox,
  Save,
  Identity,
  Drawer,
  CopyText,
  Chart,
  Spark,
  Empty,
  Icon,
  notify,
} from "./shared";
const columns: Record<string, string> = {
  symbol: "Token",
  chain: "Chain",
  price: "Price",
  cap: "Market cap",
  liquidity: "Liquidity",
  volume: "Vol 1h",
  delta: "Change",
  kols: "KOLs",
  mentions: "Mentions",
  score: "Momentum",
  first: "First seen",
  spark: "History",
};
export function Markets({ compact = false, watch = false }: any) {
  const text = useUI((s) => s.query),
    [term, search] = useState(""),
    [marketTab, select] = useState("Trending"),
    [window, time] = useState("1h"),
    [sort, order] = useState("score"),
    [dir, reverse] = useState(-1),
    [chain, network] = useState(""),
    [min, floor] = useState(""),
    [hidden, hide] = useState<string[]>([]),
    [filters, toggle] = useState(false);
  const tab = watch ? "Watchlist" : marketTab;
  const prefs = useData("settings").data;
  useEffect(() => {
    if (prefs?.columns) hide(JSON.parse(prefs.columns));
  }, [prefs?.columns]);
  useEffect(() => {
    const id = setTimeout(() => search(text.trim().replace(/^\$/, "")), 480);
    return () => clearTimeout(id);
  }, [text]);
  const q = useData(
    (term
      ? "tokens/search?q=" + encodeURIComponent(term) + "&"
      : tab === "Watchlist"
        ? "tokens?"
        : "discover?") +
      "minutes=" +
      windows[window as keyof typeof windows],
  );
  const saved = useData("watchlists").data || [];
  const rows = (q.data || [])
    .map((t: any) => ({
      ...t,
      delta: t.raw.priceChange?.[window.slice(-1) + window.slice(0, -1)],
      created: t.raw.pairCreatedAt,
    }))
    .filter(
      (t: any) =>
        (!chain || t.chain === chain) &&
        (!min || t.liquidity >= +min) &&
        (tab !== "Watchlist" || saved.some((w: any) => w.id === t.id)) &&
        (tab !== "Newly Mentioned" ||
          (t.first &&
            t.first >
              Date.now() - windows[window as keyof typeof windows] * 60000)) &&
        (tab !== "KOL Consensus" || t.kols >= 2) &&
        (tab !== "Rising Mentions" || t.acceleration > 0) &&
        (tab !== "New Pairs" || t.created),
    )
    .sort((a: any, b: any) =>
      typeof a[sort] === "string"
        ? dir * a[sort].localeCompare(b[sort])
        : dir * ((a[sort] ?? -1) - (b[sort] ?? -1)),
    );
  function switchTab(v: string) {
    select(v);
    order(
      [
        "score",
        "first",
        "kols",
        "acceleration",
        "created",
        "score",
        "volume",
        "time",
      ][tabs.indexOf(v)],
    );
    reverse(-1);
  }
  return (
    <div className="markets stack">
      <SearchBox value={text} update={(query: string) => set({ query })} />
      {!compact && (
        <>
          <div className="tabs">
            {tabs.map((v) => (
              <button
                key={v}
                className={v === tab ? "active" : ""}
                onClick={() => switchTab(v)}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="row">
            <div className="chips">
              {Object.keys(windows).map((w) => (
                <button
                  key={w}
                  className={w === window ? "active" : ""}
                  onClick={() => time(w)}
                >
                  {w}
                </button>
              ))}
            </div>
            <div className="flex">
              <Icon title="Refresh" click={() => q.refetch()}>
                <RefreshCw />
              </Icon>
              <button onClick={() => toggle(!filters)}>
                <SlidersHorizontal size={14} /> Filters
              </button>
            </div>
          </div>
          {filters && (
            <div className="wrap">
              <select
                aria-label="Chain"
                value={chain}
                onChange={(e) => network(e.target.value)}
              >
                <option value="">All chains</option>
                {Object.keys(explorers).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <input
                placeholder="Min liquidity USD"
                type="number"
                value={min}
                onChange={(e) => floor(e.target.value)}
              />
              {Object.entries(columns)
                .slice(1)
                .map(([k, v]) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={!hidden.includes(k)}
                      onChange={() =>
                        hide(
                          hidden.includes(k)
                            ? hidden.filter((x) => x !== k)
                            : [...hidden, k],
                        )
                      }
                    />
                    {v}
                  </label>
                ))}
              <button
                onClick={() =>
                  change(
                    "settings",
                    {
                      columns: JSON.stringify(hidden),
                      filters: JSON.stringify({ chain, min, window, tab }),
                    },
                    "PATCH",
                  ).then((ok) => ok && notify("Filters saved"))
                }
              >
                Save view
              </button>
              {prefs?.filters && (
                <button
                  onClick={() => {
                    const s = JSON.parse(prefs.filters);
                    network(s.chain);
                    floor(s.min);
                    time(s.window);
                    switchTab(s.tab);
                  }}
                >
                  Restore
                </button>
              )}
            </div>
          )}
        </>
      )}
      {!rows.length ? (
        <Empty query={q}>
          {watch
            ? term
              ? "No saved tokens match this search."
              : "Star a token in Discover to follow it here."
            : "No matches in the current data. Try another filter."}
        </Empty>
      ) : compact ? (
        rows.map((t: any) => (
          <div key={t.id} className="row line">
            <Identity t={t} />
            <span>
              {money(t.price)}
              <small>{t.chain}</small>
            </span>
            <Save id={t.id} />
          </div>
        ))
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                {Object.entries(columns)
                  .filter(([k]) => !hidden.includes(k))
                  .map(([k, v]) => (
                    <th key={k}>
                      <button
                        onClick={() => {
                          reverse(k === sort ? -dir : -1);
                          order(k);
                        }}
                      >
                        {v}
                        {sort === k ? (dir === 1 ? " ↑" : " ↓") : ""}
                      </button>
                    </th>
                  ))}
                <th>Save</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t: any, i: number) => (
                <tr key={t.id}>
                  <td>{i + 1}</td>
                  {Object.keys(columns)
                    .filter((k) => !hidden.includes(k))
                    .map((k) => (
                      <td key={k}>
                        {k === "symbol" ? (
                          <>
                            <Identity t={t} />
                            {t.raw.boosts?.active > 0 && (
                              <small>Paid boost</small>
                            )}
                          </>
                        ) : k === "spark" ? (
                          <Spark values={t.spark} />
                        ) : k === "delta" ? (
                          <span className={t.delta < 0 ? "red" : "green"}>
                            {pct(t.delta)}
                          </span>
                        ) : k === "first" ? (
                          ago(t.first)
                        ) : k === "score" ? (
                          <button
                            className="accent"
                            onClick={() => set({ token: t.id })}
                          >
                            {t.score}/100
                          </button>
                        ) : ["cap", "volume", "liquidity", "price"].includes(
                            k,
                          ) ? (
                          money(t[k], k !== "price")
                        ) : (
                          t[k]
                        )}
                      </td>
                    ))}
                  <td>
                    <Save id={t.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!compact && (
        <small>
          DEX Screener · Includes profile listings and search results. Boosts
          marked where reported. Mentions count unique authors per window.
          Missing intervals show —.
        </small>
      )}
    </div>
  );
}
export function Research({ id }: { id: string }) {
  const path = "tokens/" + id.replace(":", "/"),
    q = useData(path),
    t = q.data,
    mentions = useData(path + "/mentions").data || [],
    chart = useData(path + "/chart");
  return (
    <Drawer
      title={t?.name || "Token research"}
      close={() => set({ token: "" })}
    >
      {!t ? (
        <Empty query={q} />
      ) : (
        <div className="stack">
          <div className="row">
            <Identity t={t} />
            <Save id={id} />
            <button onClick={() => set({ token: "", rule: id })}>
              <Bell size={14} /> Create alert
            </button>
          </div>
          <div className="wrap mono">
            {id}
            <CopyText value={t.address} />
          </div>
          <h2>{money(t.price)}</h2>
          <small>
            5m candles · GeckoTerminal · Chart by{" "}
            <LinkOut href="https://www.tradingview.com/">TradingView</LinkOut>
          </small>
          <Chart
            rows={chart.data}
            loading={chart.isFetching}
            retry={() => chart.refetch()}
          />
          <h3>Market overview</h3>
          {Object.entries({
            "Market cap": money(t.cap),
            FDV: money(t.raw.fdv),
            Liquidity: money(t.liquidity),
            "Volume · 1h": money(t.volume),
            "Buys / sells · 1h":
              (t.raw.txns?.h1?.buys ?? "—") +
              " / " +
              (t.raw.txns?.h1?.sells ?? "—"),
            "Change · 1h": pct(t.raw.priceChange?.h1),
            DEX: t.raw.dexId,
            Pair: t.symbol + " / " + t.raw.quoteToken?.symbol,
            "Pair created": date(t.raw.pairCreatedAt),
            "Active boosts": t.raw.boosts?.active ?? "Unknown",
            Updated: date(t.time),
          }).map(([k, v]) => (
            <div className="row" key={k}>
              <small>{k}</small>
              {String(v)}
            </div>
          ))}
          <div className="wrap">
            <LinkOut href={t.raw.url}>Chart</LinkOut>
            <LinkOut href={"https://" + explorers[t.chain] + "/" + t.address}>
              Explorer
            </LinkOut>
            {[
              ...(t.raw.info?.websites || []),
              ...(t.raw.info?.socials || []),
            ].map((s: any, i: number) => (
              <LinkOut key={i} href={s.url}>
                {s.label || s.type || "Link"}
              </LinkOut>
            ))}
          </div>
          <h3>Momentum · {t.score}/100</h3>
          <small>
            15 minutes · Activity only. Market data from DEX Screener.
          </small>
          {t.points.map((v: any) => (
            <div key={v.name} className="row">
              <span>
                {v.name} · {Number(v.value.toFixed(2))}
              </span>
              <meter max={v.weight} value={v.points} />
              {v.points}/{v.weight}
            </div>
          ))}
          <p>{t.warnings.join(" · ")}</p>
          {["price", "liquidity", "score"].map((k) => (
            <div key={k} className="row">
              {k} history
              <Spark values={t.samples.map((s: any) => s[k])} />
            </div>
          ))}
          <h3>On-chain indicators</h3>
          <small>{t.risk.source || "No RPC evidence available"}</small>
          {[
            "mintAuthority",
            "freezeAuthority",
            "supply",
            "largestAccount",
            "bytecode",
            "ownership",
            "contractVerification",
            "liquidityConcentration",
          ].map((k) => (
            <div className="row" key={k}>
              {k}
              <span className="mono">{String(t.risk[k] ?? "Unknown")}</span>
            </div>
          ))}
          <h3>First mention · {date(t.first)}</h3>
          {mentions.map((p: any) => (
            <div key={p.id} className="line">
              <LinkOut href={p.url}>
                @{p.handle} · {date(p.time)}
              </LinkOut>
              <p>{p.text}</p>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
