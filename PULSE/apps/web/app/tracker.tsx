import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  Bell,
  Bookmark,
  Volume2,
  VolumeX,
  Settings as Gear,
  Minus,
  X,
  Pause,
  Play,
  Pin,
  ArrowUp,
  Radio,
  GripVertical,
} from "lucide-react";
import { Markets } from "./market";
import { Following } from "./following";
import { Settings, Alerts } from "./manage";
import {
  Logo,
  Icon,
  useData,
  change,
  set,
  SearchBox,
  LinkOut,
  Avatar,
  ago,
  money,
  pct,
  Chart,
  CopyText,
  Empty,
  Identity,
  Save,
  date,
} from "./shared";
function Message({ p, a, prefs, tokens }: any) {
  const pin = prefs.pins || [],
    saved = prefs.saved || [];
  function toggle(k: string, values: string[]) {
    change(
      "settings",
      {
        [k]: values.includes(p.id)
          ? values.filter((id) => id !== p.id)
          : [p.id, ...values],
      },
      "PATCH",
    );
  }
  return (
    <article
      style={{
        borderLeft: a?.color ? "2px solid " + a.color : "",
        fontSize: prefs.font || 14,
      }}
      className={prefs.compact ? "dense" : ""}
    >
      <div className="row">
        <Avatar url={p.avatar} name={p.name} />
        <span className="grow">
          <b style={{ color: a?.color }}>{a?.name || p.name}</b> {a?.label}
          <small>
            @{p.handle} · {p.room || p.kind}
          </small>
        </span>
        <LinkOut href={p.url}>
          {p.source} · {ago(p.time)}
        </LinkOut>
      </div>
      <p>
        {p.text
          .split(/(\$\w+|0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})/g)
          .map((w: string, i: number) =>
            i % 2 ? (
              <a key={i} href={"/premium?q=" + encodeURIComponent(w)}>
                {w}
              </a>
            ) : (
              w
            ),
          )}
      </p>
      {prefs.images !== false &&
        p.media
          .filter((u: string) =>
            /^https:\/\/(?:pbs\.twimg\.com|cdn\.discordapp\.com|media\.discordapp\.net)\//.test(
              u,
            ),
          )
          .map((u: string) => <img key={u} alt="Post attachment" src={u} />)}
      {p.tokens.map((id: string) => {
        const t = tokens.find((t: any) => t.id === id);
        return (
          <details key={id}>
            <summary>
              {t?.symbol || id} · {money(t?.price)}
            </summary>
            <div className="wrap">
              <CopyText value={id.split(":")[1]} />
              <Save id={id} />
              <LinkOut href={t?.raw.url}>Chart</LinkOut>
              <button onClick={() => set({ token: id })}>
                Research & mentions
              </button>
            </div>
          </details>
        );
      })}
      {p.addresses.length > 0 && !p.tokens.length && (
        <small>Unconfirmed address</small>
      )}
      <div className="row">
        <small>
          {p.engagement != null ? p.engagement + " interactions" : ""}
        </small>
        <div className="flex">
          <Icon
            active={pin.includes(p.id)}
            title="Pin"
            click={() => toggle("pins", pin)}
          >
            <Pin />
          </Icon>
          <Icon
            title="Save post"
            active={saved.includes(p.id)}
            click={() => toggle("saved", saved)}
          >
            <Bookmark />
          </Icon>
        </div>
      </div>
    </article>
  );
}
export function Feed({ paused, unread, latest, savedOnly = false }: any) {
  const q = useData("feed"),
    accounts = useData("kols?limit=1000").data || [],
    prefs = useData("settings").data || {},
    tokens = useData("tokens").data || [];
  const [filter, pick] = useState(savedOnly ? "Saved" : "All"),
    [query, search] = useState(""),
    [rows, show] = useState<any[]>([]),
    [away, scroll] = useState(false),
    ref = useRef<HTMLDivElement>(null),
    chips = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = chips.current;
    const current = bar?.querySelector<HTMLElement>(".active");
    if (!bar || !current) return;
    const left =
      current.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    if (left < 0 || left + current.offsetWidth > bar.clientWidth - 14)
      bar.scrollLeft += left - 12;
  }, [filter]);
  useEffect(() => {
    if (!paused && !away && q.data) show(q.data);
  }, [paused, away, q.data]);
  const items = rows
    .map((p) => ({
      p,
      a:
        p.source === "X"
          ? accounts.find((k: any) => k.id === p.handle.toLowerCase())
          : null,
    }))
    .filter(
      ({ p, a }) =>
        !a?.muted &&
        !(
          (prefs.replies === false && p.kind === "reply") ||
          (prefs.reposts === false && p.kind === "repost")
        ) &&
        [p.text, p.handle, p.name, p.room, ...p.tokens]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().replace(/^@/, "")) &&
        (
          {
            All: true,
            X: p.source === "X",
            Discord: p.source === "Discord",
            KOLs: a,
            CA: p.addresses.length,
            News: a?.category === "News accounts",
            Dev: a?.category === "Developers",
            Mentions: p.tags.length || p.tokens.length,
            Favorites: a?.favorite,
            Saved: prefs.saved?.includes(p.id),
          } as any
        )[filter],
    )
    .sort(
      (a, b) =>
        Number(!!prefs.pins?.includes(b.p.id)) -
        Number(!!prefs.pins?.includes(a.p.id)),
    );
  return (
    <>
      <SearchBox
        value={query}
        update={search}
        searchLabel="Search feed"
        placeholder="Search posts, accounts, $tokens…"
      />
      <div className="chips" ref={chips}>
        {"All X KOLs CA News Dev Mentions Favorites Saved"
          .split(" ")
          .map((v) => (
            <button
              key={v}
              aria-pressed={v === filter}
              onClick={() => pick(v)}
              className={v === filter ? "active" : ""}
            >
              {v}
            </button>
          ))}
      </div>
      {(away || unread > 0) && (
        <button
          onClick={() => {
            ref.current?.scrollTo(0, 0);
            scroll(false);
            latest();
          }}
        >
          <ArrowUp size={13} /> Jump to latest{unread > 0 ? " · " + unread : ""}
        </button>
      )}
      <div
        ref={ref}
        onScroll={(e) => scroll(e.currentTarget.scrollTop > 24)}
        className="stream"
      >
        {items.length ? (
          items.map(({ p, a }, i) => (
            <div key={p.id}>
              <Message {...{ p, a, prefs, tokens }} />
              {i + 1 === unread && (
                <small className="accent">Earlier posts</small>
              )}
            </div>
          ))
        ) : (
          <Empty query={q}>
            <Radio />
            <h3>
              {filter === "Saved" && !query
                ? "No saved posts here"
                : rows.length
                  ? "No matching posts"
                  : "Waiting for posts"}
            </h3>
            <p>
              {filter === "Saved" && !query
                ? "Use the bookmark icon on a post to find it here."
                : rows.length
                  ? "Try a different search or filter."
                  : "Open Following to connect your X account and read your own timeline."}
            </p>
          </Empty>
        )}
      </div>
    </>
  );
}
export function Tracker({ floating = false, preview = false }: any) {
  const view =
    !preview && typeof window !== "undefined"
      ? new URLSearchParams(location.search).get("view")
      : null;
  const [tab, go] = useState(() => {
      switch (view) {
        case "following":
          return "Following";
        case "posts":
        case "saved":
          return "Feed";
        case "alerts":
          return "Alerts";
        case "watchlist":
          return "Watchlist";
        default:
          return "Discover";
      }
    }),
    [paused, pause] = useState(false),
    [mini, minimize] = useState(false),
    [closed, close] = useState(false),
    [unread, count] = useState(0);
  const prefs = useData("settings", !preview).data || {},
    data = useData("public").data;
  const states = data?.states || [],
    online =
      states.some((s: any) => s.id === "Worker" && s.state === "Connected") &&
      states.some(
        (s: any) =>
          (preview
            ? s.id === "DEX Screener"
            : ["X", "DEX Screener"].includes(s.id)) && s.state === "Connected",
      );
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const add = () => count((n) => n + 1);
    window.addEventListener("new-post", add);
    return () => window.removeEventListener("new-post", add);
  }, []);
  if (closed)
    return (
      <button className="restore" onClick={() => close(false)}>
        Restore PULSE
      </button>
    );
  return (
    <motion.div
      drag={floating}
      dragMomentum={false}
      dragListener={false}
      ref={ref}
      className={
        "tracker " + (floating ? "floating " : "") + (mini ? "mini" : "")
      }
    >
      <div
        className="row handle"
        onPointerDown={(e) => {
          if (!floating || (e.target as HTMLElement).closest("button,a"))
            return;
          const panel = ref.current!,
            bar = e.currentTarget,
            rect = panel.getBoundingClientRect(),
            x = e.clientX - rect.x,
            y = e.clientY - rect.y;
          bar.setPointerCapture(e.pointerId);
          bar.onpointermove = (v) => {
            const box = panel.parentElement!.getBoundingClientRect();
            panel.style.left =
              Math.max(
                0,
                Math.min(box.width - panel.offsetWidth, v.clientX - box.x - x),
              ) + "px";
            panel.style.top =
              Math.max(
                0,
                Math.min(
                  box.height - panel.offsetHeight,
                  v.clientY - box.y - y,
                ),
              ) + "px";
          };
          bar.onlostpointercapture = () => {
            bar.onpointermove = null;
          };
        }}
      >
        {floating && <GripVertical className="drag-grip" size={15} />}
        <Logo />
        <i className={online ? "dot" : "dot off"} />
        <small className="grow">{unread || ""}</small>
        {!preview && (
          <>
            {tab === "Feed" && (
              <Icon
                title={paused ? "Resume" : "Pause"}
                click={() => pause(!paused)}
              >
                {paused ? <Play /> : <Pause />}
              </Icon>
            )}
            <Icon
              title="Sound"
              click={() => change("settings", { sound: !prefs.sound }, "PATCH")}
            >
              {prefs.sound ? <Volume2 /> : <VolumeX />}
            </Icon>
            <Icon title="Settings" click={() => go("Settings")}>
              <Gear />
            </Icon>
          </>
        )}
        <Icon title="Minimize or restore" click={() => minimize(!mini)}>
          <Minus />
        </Icon>
        <Icon
          title="Close"
          click={() => {
            if (preview) close(true);
            else location.href = "/";
          }}
        >
          <X />
        </Icon>
      </div>
      {!mini && (
        <>
          <div className="tabs">
            {[
              "Discover",
              "Feed",
              ...(!preview ? ["Following"] : []),
              "Watchlist",
              "Alerts",
            ].map((v) => (
              <button
                key={v}
                aria-pressed={v === tab}
                onClick={() => {
                  set({ query: "" });
                  go(v);
                }}
                className={v === tab ? "active" : ""}
              >
                {v}
              </button>
            ))}
          </div>
          {preview ? (
            <Preview tab={tab} data={data} />
          ) : tab === "Following" ? (
            <Following />
          ) : tab === "Feed" ? (
            <Feed
              savedOnly={view === "saved"}
              paused={paused}
              unread={unread}
              latest={() => {
                pause(false);
                count(0);
              }}
            />
          ) : (
            <div className="stream">
              {tab === "Settings" ? (
                <Settings />
              ) : tab === "Alerts" ? (
                <Alerts />
              ) : (
                <Markets compact watch={tab === "Watchlist"} />
              )}
            </div>
          )}
          {tab !== "Following" && (
            <div className="connections">
              {["X", "DEX Screener"].map((k) => (
                <span key={k}>
                  {k === "X" ? "Shared X" : k} ·{" "}
                  {states.find((s: any) => s.id === k)?.state || "Offline"}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </motion.div>
  );
}
function Preview({ tab, data }: any) {
  const [text, search] = useState(""),
    [chain, filter] = useState("All");
  const markets = useData("public/markets");
  const tokens = markets.data || [data?.token].filter(Boolean);
  const matches = tokens.filter(
    (t: any) =>
      (chain === "All" || t.chain === chain) &&
      [t.symbol, t.name, t.address]
        .join(" ")
        .toLowerCase()
        .includes(text.trim().toLowerCase().replace(/^\$/, "")),
  );
  return (
    <div className="stream stack market-preview">
      {tab === "Discover" ? (
        <>
          <SearchBox
            value={text}
            update={search}
            placeholder="Search markets…"
          />
          <div className="chips">
            {["All", "solana", "ethereum", "base", "bsc"].map((c) => (
              <button
                key={c}
                className={chain === c ? "active" : ""}
                onClick={() => filter(c)}
              >
                {c}
              </button>
            ))}
          </div>
          {!matches.length && (
            <Empty query={markets}>
              {text || chain !== "All" ? (
                <>
                  <p>No matching markets</p>
                  <button
                    onClick={() => {
                      search("");
                      filter("All");
                    }}
                  >
                    Clear filters
                  </button>
                </>
              ) : (
                "Waiting for market data"
              )}
            </Empty>
          )}
          {matches.map((t: any) => (
            <div className="row line" key={t.id}>
              <a
                href={"/premium?q=" + encodeURIComponent(t.address)}
                className="identity"
              >
                <Avatar name={t.symbol} url={t.raw.info?.imageUrl} />
                <span>
                  <b>{t.symbol}</b>
                  <small>
                    {t.chain}
                    {t.raw.boosts?.active ? " · Paid boost" : ""}
                  </small>
                </span>
              </a>
              <span>
                {money(t.price)}
                <small className={t.raw.priceChange?.h1 < 0 ? "red" : "green"}>
                  {pct(t.raw.priceChange?.h1)} · 1h
                </small>
              </span>
            </div>
          ))}
          <a href={"/premium?q=" + encodeURIComponent(text)}>
            Explore markets →
          </a>
        </>
      ) : (
        <Empty>
          <Radio />
          {tab === "Feed"
            ? "Social connections shown below."
            : "Private workspace"}
          <a
            href={
              "/premium?view=" + (tab === "Feed" ? "posts" : tab.toLowerCase())
            }
          >
            Open {tab} →
          </a>
        </Empty>
      )}
    </div>
  );
}
export function Terminal({ preview = false }) {
  const q = useData("public"),
    t = q.data?.token,
    chart = useData("public/chart", !!t);
  return (
    <div className={"terminal " + (preview ? "preview" : "")}>
      <div className="tape">
        <div className="wrap">
          <Avatar name="SOL" url={t?.raw.info?.imageUrl} />
          <b>SOL / {t?.raw.quoteToken?.symbol || "USD"}</b>
          <span>{money(t?.price)}</span>
          <span className={t?.raw.priceChange?.h24 < 0 ? "red" : "green"}>
            {pct(t?.raw.priceChange?.h24)} <small>24h</small>
          </span>
        </div>
        <div className="wrap muted">
          <span>5m</span> Volume · 1h {money(t?.volume, true)}
        </div>
      </div>
      <div className="plot">
        <Chart
          rows={chart.data}
          loading={chart.isFetching || (!t && q.isFetching)}
          retry={() => (t ? chart.refetch() : q.refetch())}
        />
        <small>
          {t ? "DEX Screener · " + date(t.time) : "Waiting for market data"} ·
          GeckoTerminal ·{" "}
          <LinkOut href="https://www.tradingview.com/">TradingView</LinkOut>
        </small>
      </div>
      <Tracker floating preview={preview} />
    </div>
  );
}
