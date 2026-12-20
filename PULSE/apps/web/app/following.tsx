import { useEffect, useState } from "react";
import { ArrowUpRight, LockKeyhole, RefreshCw, Unplug } from "lucide-react";
import { Avatar, SearchBox, ago, api, LinkOut } from "./shared";
import "./following.css";

type Status = { enabled: boolean; origin: string; username: string | null };
type Entry = {
  id: string;
  name: string;
  handle: string;
  text: string;
  time: number;
  avatar?: string;
};
type Timeline = {
  username: string;
  posts: Entry[];
  updated: number;
  error?: string;
};
const messages: Record<string, string> = {
  cancelled: "You cancelled sign-in. Your X account is disconnected.",
  expired: "This sign-in has expired. Start a new connection.",
  failed: "X could not finish sign-in. Try again or check the app’s X access.",
};

export function Following() {
  const [status, setStatus] = useState<Status>();
  const [data, setData] = useState<Timeline>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, search] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    const addr = new URL(location.href);
    const result = addr.searchParams.get("x");
    if (result) {
      if (Object.hasOwn(messages, result)) setNotice(messages[result]);
      addr.searchParams.delete("x");
      history.replaceState(history.state, "", addr);
    }
    let active = true;
    api("x/status")
      .then((r) => {
        if (active) setStatus(r);
      })
      .catch(() => {
        if (active) setNotice("Couldn’t load your X connection.");
      });
    return () => {
      active = false;
    };
  }, [revision]);

  useEffect(() => {
    if (!status?.username) return;
    let active = true,
      running = false;
    const refresh = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const result: Timeline = await api("x/following");
        if (!active) return;
        setData(result);
        setNotice(result.error || "");
      } catch (e) {
        if (!active) return;
        setData(undefined);
        setNotice((e as Error).message);
        const latest = await api("x/status").catch(() => null);
        if (active && latest && latest.username !== status.username)
          setStatus(latest);
      } finally {
        running = false;
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [status?.username, revision]);

  async function connect() {
    setBusy(true);
    setNotice("");
    try {
      const result = await api("x/connect", {});
      const url = new URL(result.url);
      if (
        url.origin !== "https://x.com" ||
        url.pathname !== "/i/oauth2/authorize"
      )
        throw Error("Invalid X authorization address.");
      location.assign(url.href);
    } catch (e) {
      setNotice((e as Error).message);
      setBusy(false);
    }
  }
  async function disconnect() {
    setBusy(true);
    try {
      const { revoked } = await api("x/disconnect", {});
      setStatus((old) => old && { ...old, username: null });
      setData(undefined);
      search("");
      setNotice(
        revoked
          ? "X disconnected."
          : "Disconnected in Pulse. Check your connected apps on X to confirm revocation.",
      );
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!status)
    return (
      <div className="stream x-empty">
        {notice || "Checking your X connection…"}
        {notice && <button onClick={() => reload((v) => v + 1)}>Retry</button>}
      </div>
    );
  if (!status.username)
    return (
      <div className="stream x-empty">
        <div className="x-welcome">
          <div className="x-mark" aria-hidden="true">
            𝕏
          </div>
          <h2>Your Following feed</h2>
          <p>
            Sign in on X to see recent posts from people you follow, newest
            first. We'll refresh them while this tab is open.
          </p>
          {notice && <p role="status">{notice}</p>}
          {!status.enabled ? (
            <>
              <button disabled className="x-login">
                Connect X
              </button>
              <small role="status">
                X sign-in isn’t configured on this server yet.
              </small>
            </>
          ) : location.origin !== status.origin ? (
            <>
              <a
                href={status.origin + "/premium?view=following"}
                className="button x-login"
              >
                Open Premium on {new URL(status.origin).host}{" "}
                <ArrowUpRight size={16} />
              </a>
              <small>
                Sign in to Premium on the registered X callback domain first.
              </small>
            </>
          ) : (
            <button className="x-login" disabled={busy} onClick={connect}>
              {busy ? "Opening X…" : "Connect X"}
              <ArrowUpRight size={16} />
            </button>
          )}
          <div className="x-private">
            <LockKeyhole size={15} />
            <span>
              Read-only access for this Premium session. Your timeline stays out
              of the shared feed, admin panel and Telegram.
            </span>
          </div>
        </div>
      </div>
    );
  const filtered = data?.posts.filter((p) =>
    [p.name, p.handle, p.text]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase().replace(/^@/, "")),
  );
  return (
    <>
      <div className="row x-account">
        <div>
          <b>@{status.username}</b>
          <small>
            {data?.updated
              ? "Updated " + new Date(data.updated).toLocaleTimeString()
              : "Your X account"}
          </small>
        </div>
        <div className="flex items-center gap-1">
          <button
            className="icon"
            title="Refresh Following"
            aria-label="Refresh Following"
            onClick={() => reload((v) => v + 1)}
          >
            <RefreshCw size={15} />
          </button>
          <button disabled={busy} onClick={disconnect}>
            <Unplug size={13} />
            Disconnect
          </button>
        </div>
      </div>
      <SearchBox
        value={query}
        update={search}
        searchLabel="Search Following"
        placeholder="Search posts or people you follow"
      />
      <div className="stream x-posts">
        {notice && <p role="status">{notice}</p>}
        {!notice && !data && <small>Loading posts from X…</small>}
        {!notice && filtered?.length === 0 && (
          <p>{query ? "No matching posts." : "No recent posts from X."}</p>
        )}
        {filtered?.map((p) => (
          <article key={p.id}>
            <div className="row">
              <Avatar name={p.name} url={p.avatar} />
              <span className="grow">
                <b>{p.name}</b>
                <small>@{p.handle}</small>
              </span>
              <LinkOut href={"https://x.com/" + p.handle + "/status/" + p.id}>
                {ago(p.time)}
              </LinkOut>
            </div>
            <p>{p.text}</p>
          </article>
        ))}
      </div>
    </>
  );
}
