import { memo, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Hand,
  Bookmark,
  PanelTop,
  ChevronRight,
  Menu,
  X,
  AudioLines,
  Layers,
  ScanLine,
  Star,
} from "lucide-react";
import { Logo, notify, Mark, api, copyText } from "./shared";
import { Terminal } from "./tracker";
const Ripples = memo(function Ripples() {
  return (
    <svg
      className="ripples"
      aria-hidden
      viewBox="0 0 1600 1080"
      preserveAspectRatio="xMidYMin slice"
    >
      {Array.from({ length: 28 }, (_, i) => {
        const points = Array.from({ length: 321 }, (_, j) => {
          const a = (j * Math.PI) / 160;
          const r =
            130 +
            i * 35 +
            Math.sin(5 * a + i * 0.14) * 24 +
            Math.cos(3 * a - i * 0.11) * 28 +
            Math.sin(8 * a - i * 0.18) * 12;
          return [
            (800 + 1.12 * r * Math.cos(a)).toFixed(1),
            (370 + r * 0.84 * Math.sin(a)).toFixed(1),
          ].join(",");
        });
        return <polygon key={i} points={points.join(" ")} />;
      })}
    </svg>
  );
});
function Scout() {
  return (
    <svg className="scout" viewBox="0 0 136 100" aria-hidden>
      <g fill="#ffb5c8">
        <path d="M12 38q1 10 9 10-8 1-9 10-1-9-9-10 8 0 9-10M118 13q1 12 10 13-9 1-10 12-1-11-10-12 9-1 10-13" />
        <circle cx="128" cy="50" r="2.6" />
        <circle cx="25" cy="23" r="2.4" />
      </g>
      <g
        stroke="#270e1b"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path fill="#ff5480" d="M68 8C92 8 109 26 109 56H27C27 26 44 8 68 8Z" />
        <path
          fill="#422039"
          d="M68 15C89 15 101 32 102 53H34C35 32 47 15 68 15Z"
        />
        <path
          fill="#ff809e"
          d="M60 26Q68 12 76 26L84 39L101 41Q116 43 106 55L94 68L97 85Q98 99 84 92L68 83L52 92Q38 99 39 85L42 68L30 55Q20 43 35 41L52 39Z"
        />
        <path
          fill="#ffd7df"
          stroke="none"
          d="M38 61C38 38 98 38 98 61C98 90 38 90 38 61Z"
        />
        <g fill="#35162a">
          <rect
            x="22"
            y="46"
            width="17"
            height="31"
            rx="8"
            transform="rotate(-9 30 62)"
          />
          <rect
            x="97"
            y="46"
            width="17"
            height="31"
            rx="8"
            transform="rotate(9 106 62)"
          />
        </g>
        <path stroke="#ff5d89" d="M29 55l2 13m76-13-2 13" />
        <path d="M55 56v5m26-5v5" strokeWidth="6" />
        <path d="M63 64q5 7 10 0" fill="none" strokeWidth="3" />
        <path stroke="#ff879b" strokeWidth="5" d="M46 66h4m36 0h4" />
        <path
          fill="#ffb1c2"
          d="M33 87c0-15 25-15 25 0 0 12-25 12-25 0Zm45 0c0-15 25-15 25 0 0 12-25 12-25 0Z"
        />
      </g>
    </svg>
  );
}
function LinkInvite() {
  const [active, setActive] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    function check() {
      api("membership")
        .then((r) => setActive(!!r.active))
        .catch(() => setActive(false));
    }
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, []);
  if (active)
    return (
      <div className="install-profile">
        <b>✓ Premium invite linked</b>
        <small>
          Bookmark attempts, saves through the optional helper and launches
          appear under this invite and may trigger Telegram alerts.
        </small>
        <div id="pulse-save" />
      </div>
    );
  return (
    <details className="install-profile">
      <summary>Have an invite? Link it before installing</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            await api("join", {
              code: String(form.get("code")).trim(),
              share: form.has("share"),
            });
            setActive(true);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <small>
          Pulse links your sign-in, bookmark attempts, launches, saved items and
          alerts to this invite. The owner sees these events and may receive
          them on Telegram.
        </small>
        <input
          type="password"
          name="code"
          required
          placeholder="Invitation code"
          aria-label="Link invitation code"
          maxLength={128}
          autoComplete="off"
        />
        <ShareDevice />
        {error && <small role="alert">{error}</small>}
        <button type="submit" disabled={busy}>
          {busy ? "Checking…" : "Link invite"}
        </button>
      </form>
    </details>
  );
}
export function ShareDevice() {
  return (
    <label className="share-device">
      <input type="checkbox" name="share" />{" "}
      <span>
        Optional · Share this sign-in’s IP, approximate country, device, OS and
        browser with the Pulse owner for 7 days. These details stay out of
        Telegram.
      </span>
    </label>
  );
}
export function Marketing({ page }: { page: string }) {
  const [open, menu] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function closeOutside(event: Event) {
      if (!header.current?.contains(event.target as Node)) menu(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        menu(false);
        toggle.current?.focus();
      }
    }
    header.current
      ?.querySelector<HTMLAnchorElement>("nav a")
      ?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, retry] = useState(0);
  const [src, load] = useState<any>(),
    [href, link] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/launch.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (typeof data.enabled !== "boolean" || (data.enabled && !data.source))
          throw Error();
        load(data);
        link(
          "javascript:" +
            encodeURIComponent(
              "(" +
                data.source +
                ")(" +
                JSON.stringify(data.origin || location.origin) +
                ")",
            ),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, [attempt]);
  function drag(title: string) {
    if (unavailable)
      return (
        <button
          className="primary"
          onClick={() => {
            setUnavailable(false);
            retry((n) => n + 1);
          }}
        >
          Retry loading bookmark
        </button>
      );
    if (!src)
      return (
        <button className="primary drag" disabled aria-busy="true">
          {title}
        </button>
      );
    return src?.enabled === false ? (
      <a className="primary" href="/premium">
        Open tracker
      </a>
    ) : (
      <a
        className="primary drag"
        onDragStart={() => {
          void api("activity", { kind: "drag" }).catch(() => {});
        }}
        draggable
        ref={(a) => {
          if (a && href) {
            a.setAttribute("href", href);
            a.setAttribute("title", "PULSE");
          }
        }}
        onClick={(e) => {
          e.preventDefault();
          if (title !== "Drag PULSE") location.hash = "install";
          else
            notify(
              "Drag this button up to your bookmarks bar or copy the link.",
            );
        }}
      >
        <Hand size={18} fill="currentColor" />
        {title}
        {page === "home" && title === "Drag to bookmarks" && (
          <span className="bookmark-chip">
            <Mark />
            Pulse
          </span>
        )}
      </a>
    );
  }
  return (
    <div className={"site " + page}>
      <Ripples />
      <header ref={header}>
        <Logo />
        <nav
          id="site-nav"
          className={open ? "shown" : ""}
          onClick={() => menu(false)}
        >
          <a href="/#features">Features</a>
          <a href="#install">How it works</a>
          {src?.github && <a href={src.github}>GitHub ↗</a>}
        </nav>
        <a className="navcta" href="/premium">
          Pulse Premium <ArrowUpRight size={16} />
        </a>
        <button
          ref={toggle}
          className="menu-toggle"
          aria-controls="site-nav"
          onClick={() => menu(!open)}
          aria-label="Toggle navigation"
          aria-expanded={open}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </header>
      <>
        <section className="hero">
          <div className="intro">
            <a className="eyebrow" href="/#features">
              <i className="dot" />
              Real-time social intelligence <ChevronRight size={14} />
            </a>
            <h1>
              Every signal.
              <br />
              <em>One feed.</em>
            </h1>
            <p>
              Follow X, spot new tokens, and track the accounts that move the
              market. All right over your chart.
            </p>
            <div className="wrap">
              {drag("Drag to bookmarks")}
              <a className="button" href="#preview">
                <PanelTop size={17} />
                See preview
              </a>
            </div>
            <small>
              Invite only <i>·</i> No extension required <i>·</i> Read-only
            </small>
          </div>
        </section>
        <section
          id="preview"
          className="showcase"
          aria-label="Interactive preview"
        >
          <Scout />
          <div className="preview-bar">
            <div className="lights">
              <i />
              <i />
              <i />
            </div>
            <span>
              <Mark />
              Pulse workspace
            </span>
            <a href="/premium">
              Pulse Premium <ArrowUpRight size={14} />
            </a>
          </div>
          <Terminal preview />
        </section>
        <section id="features" className="band">
          <div>
            <span className="eyebrow">01 / FEATURES</span>
            <h2>
              Follow the conversation
              <br />
              behind the chart.
            </h2>
          </div>
          <div className="stack">
            {[
              [
                AudioLines,
                "Social feed",
                "Find posts from tracked X accounts by name, token or keyword.",
                "posts",
              ],
              [
                ScanLine,
                "Token research",
                "Inspect contract matches, liquidity and independent mentions.",
                "discover",
              ],
              [
                Star,
                "Saved posts",
                "Follow the activity of tracked accounts and save their posts.",
                "saved",
              ],
              [
                Layers,
                "Smart alerts",
                "Set a threshold for price, volume or social activity.",
                "alerts",
              ],
            ].map(([Icon, title, desc, path]: any) => (
              <a key={title} className="feature" href={"/premium?view=" + path}>
                <Icon />
                <span>
                  <b>{title}</b>
                  <p>{desc}</p>
                </span>
                <ArrowUpRight />
              </a>
            ))}
          </div>
        </section>
      </>
      <section id="install" className="installation">
        <span className="eyebrow">BOOKMARKLET / v2.1</span>
        <h2>Three steps. One click.</h2>
        <p className="install-note">
          Already installed? Replace your old bookmark with this version. Pulse
          Premium opens in a compact window and requires an invitation code.
        </p>
        <div className="band">
          <div className="steps">
            <h3>01　 Show your bookmarks bar</h3>
            <div className="wrap">
              Windows <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>
            </div>
            <div className="wrap">
              macOS <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>B</kbd>
            </div>
            <LinkInvite />
            <h3>02　 Drag PULSE into your bookmarks bar</h3>
            {drag("Drag PULSE")}
            <small className="install-note">
              Pulse records bookmark drags and copies as installation attempts.
              The owner may receive Telegram notifications. Your browser
              bookmarks stay private.
            </small>
            <div className="wrap">
              {src?.enabled && (
                <button
                  onClick={() =>
                    copyText(href)
                      .then(() => {
                        notify("Bookmark URL copied");
                        void api("activity", { kind: "copy" }).catch(() => {});
                      })
                      .catch(() => notify("Clipboard unavailable"))
                  }
                >
                  Copy bookmark URL
                </button>
              )}
              <a href="/launcher.js" target="_blank">
                View source ↗
              </a>
            </div>
            <h3>03　 Launch your feed</h3>
            <p>
              Click the bookmark and enter your invitation code if prompted. On
              mobile, open Premium directly and bookmark that page.
            </p>
            <a className="button" href="/premium">
              Open Premium <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="browser">
            <div>
              ●　●　●　 <span>pulse / install</span>
            </div>
            <div>
              <Bookmark size={14} /> Bookmarks{" "}
              <span className="target">Drop here</span>
            </div>
            <div className="fly">
              <Logo />
              <span>↖</span>
            </div>
          </div>
        </div>
        <details>
          <summary>Installation help & compatibility</summary>
          <p>
            Show the bookmarks bar with the keys above. If dragging fails, add a
            bookmark named PULSE and paste the copied javascript: URL into its
            location. Replace that URL to update. Delete the bookmark to
            uninstall.
          </p>
          <p>
            If your browser blocks the window, use the Open Pulse Premium link.
            On restricted pages or mobile, open <a href="/premium">Premium</a>{" "}
            directly. A bookmark pointing at localhost only works on this
            computer.
          </p>
        </details>
      </section>
      <footer>
        <Logo />
        <a href="#features">Features</a>
        <a href="#install">Install</a>
        <a href="/premium">Pulse Premium</a>
      </footer>
    </div>
  );
}
