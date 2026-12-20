import { useEffect, useState } from "react";
import { ArrowUpRight, Pause, Play, X } from "lucide-react";
import { Logo, useUI } from "./shared";
import { Feed } from "./tracker";
import { Following } from "./following";
import { Research } from "./market";

type Props = { connected: boolean; dismiss?: () => void; expand: () => void };
export function BookmarkFeed({ connected, dismiss, expand }: Props) {
  const [unread, setUnread] = useState(0);
  const [personal, setPersonal] = useState(false);
  const [paused, setPaused] = useState(false);
  const token = useUI((s) => s.token);
  useEffect(() => {
    const update = () => setUnread((n) => n + 1);
    window.addEventListener("new-post", update);
    return () => window.removeEventListener("new-post", update);
  }, []);
  function openWorkspace() {
    if (dismiss) location.assign("/premium");
    else expand();
  }
  return (
    <section
      className={"bm-feed tracker" + (dismiss ? " bm-floating" : "")}
      aria-label="Pulse feed"
    >
      <div className="row">
        <Logo />
        <div className="flex items-center gap-2">
          <small role="status" className={connected ? "green" : ""}>
            {connected ? "Connected" : "Reconnecting…"}
          </small>
          <button
            hidden={personal}
            className="icon"
            aria-label={paused ? "Resume feed" : "Pause feed"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play /> : <Pause />}
          </button>
          {dismiss && (
            <button className="icon" aria-label="Close feed" onClick={dismiss}>
              <X />
            </button>
          )}
        </div>
      </div>
      <div className="tabs">
        <button
          aria-pressed={!personal}
          className={!personal ? "active" : ""}
          onClick={() => setPersonal(false)}
        >
          Pulse feed
        </button>
        <button
          aria-pressed={personal}
          className={personal ? "active" : ""}
          onClick={() => setPersonal(true)}
        >
          Following
        </button>
      </div>
      {personal ? (
        <Following />
      ) : (
        <Feed
          paused={paused}
          unread={unread}
          latest={() => {
            setUnread(0);
            setPaused(false);
          }}
        />
      )}
      <button className="primary" onClick={openWorkspace}>
        Open Premium workspace <ArrowUpRight size={16} />
      </button>
      {token && <Research id={token} />}
    </section>
  );
}
