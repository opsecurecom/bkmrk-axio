"use client";
import { useQuery, QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { useEffect, useRef, useState } from "react";
import { Search, Star, Copy, ExternalLink } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
export const client = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 10000, refetchInterval: 60000 },
  },
});
type State = {
  token: string;
  query: string;
  rule: string;
  toast: string;
  locked: boolean;
};
export const useUI = create<State>(() => ({
  token: "",
  query: "",
  rule: "",
  toast: "",
  locked: false,
}));
export const set = useUI.setState;
let timeout: any;
export function notify(toast: string) {
  set({ toast });
  clearTimeout(timeout);
  timeout = setTimeout(() => set({ toast: "" }), 3800);
}
export async function api(
  path: string,
  body?: any,
  method = body ? "POST" : "GET",
) {
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: body
      ? { "Content-Type": "application/json", "X-Pulse": "1" }
      : { "X-Pulse": "1" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) set({ locked: true });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).error || "Service unavailable",
    );
  return r.json();
}
export function useData(path: string, enabled = true) {
  return useQuery<any>({
    queryKey: [path],
    queryFn: () => api(path),
    enabled: !!path && enabled,
  });
}
export async function change(path: string, body?: any, method?: string) {
  try {
    await api(path, body, method);
    await client.invalidateQueries();
    return true;
  } catch (e) {
    notify((e as Error).message);
    return false;
  }
}
export const money = (x: any, short = false) =>
  x == null
    ? "—"
    : Number(x).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        notation: short ? "compact" : "standard",
        maximumSignificantDigits: short ? 4 : 6,
      });
export const pct = (x: any) =>
  x == null ? "—" : (x > 0 ? "+" : "") + Number(x).toFixed(2) + "%";
export const date = (n: number) => (n ? new Date(n).toLocaleString() : "—");
export const ago = (n: number) => {
  const s = Math.max(0, (Date.now() - n) / 1000);
  return !n
    ? "—"
    : s < 60
      ? "now"
      : s < 3600
        ? Math.floor(s / 60) + "m"
        : s < 86400
          ? Math.floor(s / 3600) + "h"
          : Math.floor(s / 86400) + "d";
};
export const safe = (s?: string) => (s?.startsWith("https://") ? s : undefined);
export function Mark() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden>
      <path
        d="M12.5 4Q16 -2 19.5 4L23 10L29 11Q35 12 30 17L25 22L26 28Q26 33 21 30L16 27L11 30Q6 33 6 28L7 22L2 17Q-3 12 3 11L9 10Z"
        fill="currentColor"
      />
      <path
        d="M12 14v4m8-4v4"
        stroke="#29121e"
        strokeWidth="3.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="PULSE home">
      <Mark />
      Pulse
    </a>
  );
}
export function SearchBox({
  value,
  update,
  searchLabel,
  placeholder = "Search tokens or paste an address",
}: any) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        placeholder={placeholder}
        value={value}
        type={searchLabel ? "search" : "text"}
        aria-label={searchLabel || placeholder}
        onChange={(e) => update(e.target.value)}
      />
    </label>
  );
}
export function Icon({ title, children, click, active }: any) {
  return (
    <button
      type="button"
      className={"icon " + (active ? "active" : "")}
      aria-label={title}
      title={title}
      onClick={click}
    >
      {children}
    </button>
  );
}
export async function copyText(value: string) {
  if (!navigator.clipboard) throw Error("Clipboard unavailable");
  await navigator.clipboard.writeText(value);
}
export function CopyText({ value }: { value: string }) {
  return (
    <Icon
      title="Copy"
      click={() =>
        copyText(value)
          .then(() => notify("Copied"))
          .catch(() => notify("Clipboard unavailable"))
      }
    >
      <Copy />
    </Icon>
  );
}
export function LinkOut({ href, children }: any) {
  return safe(href) ? (
    <a
      className="inline-flex items-center gap-1"
      target="_blank"
      rel="noopener noreferrer"
      href={href}
    >
      {children}
      <ExternalLink size={13} />
    </a>
  ) : null;
}
export function Avatar({ url, name }: any) {
  const [failed, setFailed] = useState<string>();
  return safe(url) && url !== failed ? (
    <img
      className="avatar"
      alt=""
      src={url}
      loading="lazy"
      onError={() => setFailed(url)}
    />
  ) : (
    <span className="avatar">{name?.slice(0, 2).toUpperCase()}</span>
  );
}
export function Identity({ t }: any) {
  return (
    <button className="identity" onClick={() => set({ token: t.id })}>
      <Avatar name={t.symbol} url={t.raw.info?.imageUrl} />
      <span>
        <b>{t.symbol}</b>
        <small>{t.name}</small>
      </span>
    </button>
  );
}
export function Save({ id }: any) {
  const saved = useData("watchlists").data?.some((v: any) => v.id === id);
  return (
    <Icon
      title={saved ? "Remove from watchlist" : "Add to watchlist"}
      active={saved}
      click={() => change("watchlists", { id, saved: !saved })}
    >
      <Star fill={saved ? "currentColor" : "none"} />
    </Icon>
  );
}
export function Drawer({ title, children, close }: any) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content className="drawer" aria-describedby={undefined}>
          <div className="row">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label="Close drawer">×</Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Spark({ values }: { values: number[] }) {
  if (!values || values.filter((v) => v != null).length < 2)
    return <small title="Collecting observations">Collecting…</small>;
  const max = Math.max(...values),
    min = Math.min(...values);
  return (
    <svg viewBox="0 0 120 30" className="spark" preserveAspectRatio="none">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        points={values
          .map((v, i) =>
            [
              (i * 120) / (values.length - 1),
              28 - ((v - min) * 25) / (max - min || 1),
            ].join(","),
          )
          .join(" ")}
      />
    </svg>
  );
}
export function Chart({
  rows,
  loading,
  retry,
}: {
  rows?: number[][];
  loading: boolean;
  retry: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dispose: () => void,
      live = true;
    if (rows?.length)
      import("lightweight-charts").then(
        ({ createChart, CandlestickSeries, HistogramSeries, ColorType }) => {
          if (!ref.current || !live) return;
          const chart = createChart(ref.current, {
            autoSize: true,
            layout: {
              background: { type: ColorType.Solid, color: "transparent" },
              textColor: "#78818F",
              fontSize: 11,
            },
            grid: {
              vertLines: { color: "#181c20" },
              horzLines: { color: "#181c20" },
            },
            timeScale: { timeVisible: true, borderVisible: false },
            rightPriceScale: { borderVisible: false },
          });
          const up = "#42d99b",
            down = "#f87171";
          const price = chart.addSeries(CandlestickSeries, {
            upColor: up,
            downColor: down,
            wickUpColor: up,
            wickDownColor: down,
            borderVisible: false,
            priceFormat: {
              type: "price",
              precision: rows[0][4] > 1 ? 3 : 8,
              minMove: rows[0][4] > 1 ? 0.001 : 0.00000001,
            },
          });
          const ordered = [...rows].sort((a, b) => a[0] - b[0]);
          price.setData(
            ordered.map(([time, open, high, low, close]: any) => ({
              time,
              open,
              high,
              low,
              close,
            })),
          );
          price
            .priceScale()
            .applyOptions({ scaleMargins: { top: 0.1, bottom: 0.25 } });
          const vol = chart.addSeries(HistogramSeries, {
            priceScaleId: "vol",
            priceFormat: { type: "volume" },
            lastValueVisible: false,
            priceLineVisible: false,
          });
          vol
            .priceScale()
            .applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
          vol.setData(
            ordered.map(([time, o, h, l, c, value]: any) => ({
              time,
              value,
              color: (c >= o ? up : down) + "66",
            })),
          );
          chart.timeScale().fitContent();
          dispose = () => chart.remove();
        },
      );
    return () => {
      live = false;
      dispose?.();
    };
  }, [rows]);
  return (
    <div ref={ref} className="chart">
      {!rows?.length && (
        <div className="empty chart-status" role="status">
          {loading ? (
            "Loading price history…"
          ) : (
            <>
              <p>Price history is unavailable from GeckoTerminal.</p>
              <button onClick={retry}>Retry chart</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function Empty({ query, children }: any) {
  return (
    <div className="empty">
      {query?.isLoading ? (
        "Loading…"
      ) : query?.isError ? (
        <>
          <p>Data unavailable</p>
          <button onClick={() => query.refetch()}>Retry</button>
        </>
      ) : (
        children
      )}
    </div>
  );
}
