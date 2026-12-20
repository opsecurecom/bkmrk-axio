"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, KeyRound, LockKeyhole } from "lucide-react";
import { client, useUI, useData, set, api, notify, Logo } from "./shared";
import { Tracker } from "./tracker";
import { Research } from "./market";
import { RuleEditor } from "./manage";
import { Marketing, ShareDevice } from "./landing";
import { BookmarkFeed } from "./bookmark-feed";
import "./premium.css";
import "./bookmark-feed.css";

function Premium({ dismiss }: { dismiss?: () => void }) {
  const [panel, showPanel] = useState(() => {
    if (dismiss) return true;
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(location.search);
    return params.get("launch") === "bookmark" || params.get("view") === "feed";
  });
  const [bookmark, setBookmark] = useState(!!dismiss);
  const [connected, setConnected] = useState(false);
  const { token, rule, locked } = useUI();
  const check = useData("membership"),
    active = !!check.data?.active && !locked;
  const prefs = useData("settings", active).data;
  const [error, warn] = useState(""),
    [pending, busy] = useState(false);
  const opened = useRef(false);
  useEffect(() => {
    if (!active || opened.current) return;
    opened.current = true;
    const params = new URLSearchParams(location.search);
    set({ query: params.get("q") || "" });
    const launch = !!dismiss || params.get("launch") === "bookmark";
    const feed = launch || params.get("view") === "feed";
    setBookmark(feed);
    showPanel(feed);
    if (launch && !dismiss)
      history.replaceState(null, "", "/premium?view=feed");
    void api("activity", { kind: launch ? "launch" : "open" }).catch(() => {});
  }, [active, dismiss]);
  useEffect(() => {
    if (locked || !active) return;
    const source = new EventSource("/api/v1/events");
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = async ({ data }) => {
      const event = JSON.parse(data);
      if (event.type === "revoked") {
        set({ locked: true });
        client.clear();
        return;
      }
      if (event.type === "refresh") {
        client.invalidateQueries({
          predicate: (q) =>
            /^(discover|tokens|feed|membership)/.test(String(q.queryKey[0])),
        });
        return;
      }
      client.invalidateQueries({
        predicate: (q) => {
          const key = String(q.queryKey[0]);
          return (
            event.type === "config.changed" ||
            (event.type.startsWith("social")
              ? /feed|analytics|mentions/.test(key)
              : event.type === "provider.status"
                ? /status|public/.test(key)
                : event.type === "alert.triggered"
                  ? key.startsWith("alerts")
                  : /discover|tokens|^public$/.test(key))
          );
        },
      });
      if (event.type === "social.post.created")
        window.dispatchEvent(new Event("new-post"));
      if (event.type === "alert.triggered") {
        const a = (await api("alerts/history")).find(
          (a: any) => a.id === event.id,
        );
        if (!a) return;
        const [start, end] = (prefs?.quiet || "").split("-").map(Number),
          h = new Date().getHours();
        if (
          prefs?.quiet &&
          (start < end ? h >= start && h < end : h >= start || h < end)
        )
          return;
        notify(a.message);
        if (
          prefs?.notifications &&
          "Notification" in window &&
          Notification.permission === "granted"
        )
          new Notification("PULSE", { body: a.message });
        if (prefs?.sound && a.sound !== "Silent") {
          const c = new AudioContext(),
            o = c.createOscillator(),
            gain = c.createGain();
          o.frequency.value =
            a.sound === "Click" ? 340 : a.sound === "Chime" ? 960 : 660;
          gain.gain.setValueAtTime(0.12, c.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.35);
          o.connect(gain);
          gain.connect(c.destination);
          o.start();
          o.stop(c.currentTime + 0.4);
          o.onended = () => c.close();
        }
      }
    };
    return () => source.close();
  }, [locked, prefs, active]);

  if (dismiss && !active)
    return (
      <div className="bm-link">
        <Logo />
        <p>
          {check.isLoading
            ? "Checking access…"
            : "Sign in to Pulse Premium, then launch your bookmark again."}
        </p>
        <div className="row">
          <button onClick={dismiss}>Dismiss</button>
          <a
            className="button primary"
            href="/premium?launch=bookmark&view=feed"
          >
            Open feed
          </a>
        </div>
      </div>
    );
  if (check.isLoading)
    return (
      <div className="premium">
        <Logo />
        <small>Checking access…</small>
      </div>
    );
  if (!active)
    return (
      <div className="premium">
        <div className="gate">
          <Logo />
          <div className="badge">
            <LockKeyhole size={13} /> Invitation only
          </div>
          <h1>
            Pulse <em>Premium</em>
          </h1>
          <p>
            Enter the invitation code you received to unlock your feed,
            watchlist and alerts.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const code = String(
                new FormData(e.currentTarget).get("code") || "",
              ).trim();
              if (!code || pending) return;
              busy(true);
              warn("");
              try {
                await api("join", {
                  code,
                  share: new FormData(e.currentTarget).has("share"),
                });
                client.clear();
                set({ locked: false, token: "", rule: "" });
                opened.current = false;
                await check.refetch();
              } catch (e) {
                warn((e as Error).message);
              } finally {
                busy(false);
              }
            }}
          >
            <label className="code">
              <KeyRound size={17} />
              <input
                autoComplete="off"
                type="password"
                aria-label="Invitation code"
                name="code"
                placeholder="Invitation code"
                required
                maxLength={128}
              />
            </label>
            <ShareDevice />
            {(error || check.isError) && (
              <p role="alert" className="red">
                {error || "Can’t reach Pulse. Check the server and try again."}
              </p>
            )}
            <button disabled={pending} className="primary">
              {pending ? "Checking…" : "Unlock Premium"}{" "}
              <ArrowRight size={17} />
            </button>
          </form>
          <small>
            When you join, the owner can see sign-ins, launches, saved tokens
            and posts, and alert changes under your invite label. These events
            may be sent to Telegram. Pulse never reads your browser bookmarks.
          </small>
          <a href="/">Back to Pulse</a>
        </div>
      </div>
    );
  const editor = rule && (
    <RuleEditor
      initial={{ token: rule, kind: "Price %" }}
      close={() => set({ rule: "" })}
    />
  );
  if (panel)
    return (
      <>
        <BookmarkFeed
          connected={connected}
          dismiss={dismiss}
          expand={() => showPanel(false)}
        />
        {editor}
      </>
    );
  return (
    <div className="premium">
      <div className="member">
        <div className="row member-bar">
          <span>
            <LockKeyhole size={13} />
            Pulse Premium
          </span>
          {bookmark && (
            <button onClick={() => showPanel(true)}>Back to feed</button>
          )}
          <button
            onClick={async () => {
              try {
                await api("leave", {});
                client.clear();
                location.replace("/premium");
              } catch {
                notify("Sign out failed. Try again.");
              }
            }}
          >
            Sign out
          </button>
        </div>
        <Tracker />
      </div>
      {token && <Research id={token} />}
      {editor}
    </div>
  );
}
export default function App({ page }: { page: string }) {
  const toast = useUI((s) => s.toast);
  const [floating, float] = useState(false);
  useEffect(() => {
    if (page !== "home") return;
    const open = (event: Event) => {
      event.preventDefault();
      if (floating) window.dispatchEvent(new Event("pulse:restore"));
      else float(true);
    };
    window.addEventListener("pulse:open-feed", open);
    return () => window.removeEventListener("pulse:open-feed", open);
  }, [page, floating]);
  return (
    <QueryClientProvider client={client}>
      {page === "home" ? <Marketing page="home" /> : <Premium />}
      {floating && <Premium dismiss={() => float(false)} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </QueryClientProvider>
  );
}
