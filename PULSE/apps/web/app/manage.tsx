import { useState } from "react";
import Papa from "papaparse";
import { triggers } from "../../../config/notifications";
import { categories } from "../../../config/filters";
import { account } from "../../../packages/types";
import { Plus, Star, Settings2, Trash2 } from "lucide-react";
import {
  useData,
  change,
  set,
  api,
  client,
  date,
  ago,
  pct,
  Avatar,
  SearchBox,
  Drawer,
  Empty,
  Icon,
  notify,
} from "./shared";
const sounds = ["", "Bell", "Click", "Chime", "Silent"];
function Field({ label, value, update, choices, type = "text" }: any) {
  return (
    <label className="field">
      {label}
      {choices ? (
        <select value={value || ""} onChange={(e) => update(e.target.value)}>
          {choices.map((v: string) => (
            <option key={v} value={v}>
              {v || "Default"}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={type}
          value={value ?? ""}
          onChange={(e) =>
            update(type === "number" ? +e.target.value : e.target.value)
          }
        />
      )}
    </label>
  );
}
function AccountDialog({ data, close }: any) {
  const [a, edit] = useState(data),
    stats = useData("kols/" + a.id + "/analytics").data;
  return (
    <Drawer title={"@" + a.handle} close={close}>
      <div className="stack">
        <p>
          {a.profile?.description ||
            "Activate tracking to resolve this profile with the X API."}
        </p>
        {[
          "name",
          "group",
          "label",
          "color",
          "priority",
          "category",
          "notes",
          "sound",
        ].map((k) => (
          <Field
            key={k}
            label={k}
            type={k === "color" ? "color" : "text"}
            choices={
              k === "category"
                ? ["", ...categories]
                : k === "priority"
                  ? ["", "Low", "Normal", "High"]
                  : k === "sound"
                    ? sounds
                    : null
            }
            value={a[k]}
            update={(v: string) => edit({ ...a, [k]: v })}
          />
        ))}
        <div className="wrap">
          {["active", "favorite", "muted"].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={!!a[k]}
                onChange={() => edit({ ...a, [k]: !a[k] })}
              />
              {k}
            </label>
          ))}
        </div>
        <div className="row">
          <button
            className="primary"
            onClick={async () => {
              if (await change("kols/" + a.id, account.parse(a), "PATCH"))
                close();
            }}
          >
            Save changes
          </button>
          <button
            onClick={async () => {
              if (
                confirm("Remove @" + a.handle + "?") &&
                (await change("kols/" + a.id, undefined, "DELETE"))
              )
                close();
            }}
          >
            Remove
          </button>
        </div>
        <h3>Observed activity</h3>
        {stats?.posts ? (
          <>
            <small>
              {date(stats.first)} – {date(stats.last)}
            </small>
            <p>
              {stats.posts} posts · {stats.perDay.toFixed(2)}/day ·{" "}
              {stats.average?.toFixed(1) ?? "—"} avg. interactions
            </p>
            <p>
              {stats.mentions} mentions · {stats.tokens.length} distinct tokens
            </p>
            {stats.tokens.map(([token, n]: any) => (
              <button
                key={token}
                onClick={() => {
                  close();
                  set({ token });
                }}
              >
                {token.slice(0, 22)}… × {n}
              </button>
            ))}
            {Object.entries(stats.byDate).map(([d, n]) => (
              <small key={d}>
                {d} · {String(n)} mentions
              </small>
            ))}
            <h3>Observed movement</h3>
            <small>
              Matched price observations only. Mentions do not imply trades or
              endorsements.
            </small>
            {stats.intervals.map((v: any) => (
              <div className="line" key={v.minutes}>
                {v.minutes}m · n={v.n} · {v.missing} missing
                <small>
                  Median {pct(v.median)} · Up {pct(v.positive)} · Down{" "}
                  {pct(v.negative)} · Max drawdown {pct(v.drawdown)}
                </small>
              </div>
            ))}
          </>
        ) : (
          <p>No posts observed.</p>
        )}
      </div>
    </Drawer>
  );
}
export function Kols({ watch = false }: any) {
  const q = useData("kols?limit=1000"),
    posts = useData("feed").data || [],
    [text, search] = useState(""),
    [editing, edit] = useState<any>(),
    [input, update] = useState(""),
    [selection, select] = useState<string[]>([]),
    [group, assign] = useState("");
  const rows = (q.data || []).filter(
    (a: any) =>
      (!watch || a.active) &&
      [a.handle, a.group, a.category, a.label, a.name]
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase()),
  );
  async function add(raw: string) {
    try {
      const values = raw.trim().startsWith("[")
        ? JSON.parse(raw)
        : /^handle,/i.test(raw.trim())
          ? Papa.parse(raw.trim(), { header: true, skipEmptyLines: true }).data
          : raw.trim().split(/[\s,]+/);
      let count = 0;
      for (const item of values.slice(0, 100)) {
        const handle = String(item.handle || item)
          .trim()
          .replace(/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\//i, "")
          .replace(/^@/, "")
          .split(/[/?#]/)[0];
        const parsed = account.safeParse({
          ...(typeof item === "object" ? item : {}),
          handle,
          active: false,
          favorite: item.favorite === true || item.favorite === "true",
          muted: item.muted === true || item.muted === "true",
        });
        if (!parsed.success) continue;
        try {
          await api("kols", parsed.data);
          count++;
        } catch {
          continue;
        }
      }
      notify(
        count +
          " accounts added inactive · " +
          (values.length - count) +
          " skipped",
      );
      update("");
      client.invalidateQueries();
    } catch {
      notify("Use JSON, CSV with a handle column, or usernames");
    }
  }
  async function bulk(patch: any) {
    for (const id of selection) await api("kols/" + id, patch, "PATCH");
    select([]);
    client.invalidateQueries();
  }
  return (
    <div className="stack">
      <div className="wrap">
        <SearchBox
          placeholder="Filter by name, label or group"
          value={text}
          update={search}
        />
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([JSON.stringify(q.data, null, 2)]),
            );
            a.download = "pulse-kols.json";
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          Export JSON
        </button>
      </div>
      {!watch && (
        <div className="wrap">
          <input
            className="grow"
            placeholder="@username, profile URL or list"
            value={input}
            onChange={(e) => update(e.target.value)}
          />
          <button className="primary" onClick={() => add(input)}>
            <Plus size={16} /> Add accounts
          </button>
          <label className="button">
            Import CSV / JSON
            <input
              className="sr-only"
              type="file"
              accept=".csv,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await add(await file.text());
              }}
            />
          </label>
        </div>
      )}
      {selection.length > 0 && (
        <div className="wrap">
          {selection.length} selected
          <input
            placeholder="Group name"
            value={group}
            onChange={(e) => assign(e.target.value)}
          />
          <button onClick={() => bulk({ group })}>Assign</button>
          <button onClick={() => bulk({ active: true })}>Track selected</button>
          <button onClick={() => bulk({ active: false })}>Stop tracking</button>
        </div>
      )}
      {!rows.length && (
        <Empty query={q}>
          No matching accounts. <a href="/kols">Manage KOLs</a>
        </Empty>
      )}
      {rows.map((a: any) => {
        const recent = posts.filter(
          (p: any) => p.source === "X" && p.handle.toLowerCase() === a.id,
        );
        return (
          <div key={a.id} className="row line">
            <input
              aria-label={"Select " + a.handle}
              type="checkbox"
              checked={selection.includes(a.id)}
              onChange={() =>
                select(
                  selection.includes(a.id)
                    ? selection.filter((k) => k !== a.id)
                    : [...selection, a.id],
                )
              }
            />
            <button className="identity grow" onClick={() => edit(a)}>
              <Avatar url={a.profile?.profile_image_url} name={a.handle} />
              <span>
                <b style={{ color: a.color }}>
                  {a.name || a.profile?.name || "@" + a.handle}
                </b>
                <small>
                  {a.profile
                    ? "@" +
                      a.handle +
                      " · " +
                      a.profile.public_metrics?.followers_count +
                      " followers"
                    : "Unverified"}{" "}
                  · {a.label || a.category}
                </small>
              </span>
            </button>
            <small className="wide">
              {a.group} · {a.priority || "Normal"} ·{" "}
              {a.muted ? "Muted" : a.sound || "Default"}
              <br />
              Last post {ago(recent[0]?.time)} {recent[0]?.tags.join(" ")}
            </small>
            <Icon
              title="Favorite"
              active={a.favorite}
              click={() =>
                change("kols/" + a.id, { favorite: !a.favorite }, "PATCH")
              }
            >
              <Star />
            </Icon>
            <button
              className={a.active ? "active" : ""}
              onClick={() =>
                change("kols/" + a.id, { active: !a.active }, "PATCH")
              }
            >
              {a.active ? "Tracking" : "Track"}
            </button>
            <Icon title="Edit account" click={() => edit(a)}>
              <Settings2 />
            </Icon>
          </div>
        );
      })}
      {editing && <AccountDialog data={editing} close={() => edit(null)} />}
    </div>
  );
}
export function RuleEditor({ initial, close }: any) {
  const [item, update] = useState<any>({
    kind: "Consensus",
    target: "",
    threshold: 3,
    minutes: 10,
    cooldown: 5,
    enabled: true,
    ...initial,
  });
  return (
    <Drawer title={item.id ? "Edit alert" : "Create alert"} close={close}>
      <div className="stack">
        {Object.entries({
          kind: "Event",
          target: "KOL username or keyword",
          token: "Token ID (chain:address)",
          threshold: "Threshold",
          minutes: "Window in minutes",
          cooldown: "Cooldown in minutes",
          sound: "Sound",
        }).map(([k, label]) => (
          <Field
            key={k}
            label={label}
            choices={k === "kind" ? triggers : k === "sound" ? sounds : null}
            type={typeof item[k] === "number" ? "number" : "text"}
            value={item[k]}
            update={(v: any) => update({ ...item, [k]: v })}
          />
        ))}
        <small>
          Leave token blank for all tokens. Consensus counts unique tracked X
          authors. Use a negative change for drops. Liquidity and cap thresholds
          use USD.
        </small>
        <button
          className="primary"
          onClick={async () => {
            if (
              await change(
                item.id ? "alerts/" + item.id : "alerts",
                item,
                item.id ? "PATCH" : "POST",
              )
            ) {
              notify("Alert saved");
              close();
            }
          }}
        >
          Save alert
        </button>
      </div>
    </Drawer>
  );
}
export function Alerts() {
  const rules = useData("alerts").data || [],
    history = useData("alerts/history").data || [],
    [editing, edit] = useState<any>();
  return (
    <div className="stack">
      <div className="row">
        <h3>Rules</h3>
        <button className="primary" onClick={() => edit({})}>
          + New alert
        </button>
      </div>
      {rules.map((r: any) => (
        <div key={r.id} className="row line">
          <button onClick={() => edit(r)}>
            {r.kind} {r.target} · {r.threshold}
          </button>
          <button
            onClick={() =>
              change("alerts/" + r.id, { enabled: !r.enabled }, "PATCH")
            }
          >
            {r.enabled ? "Enabled" : "Paused"}
          </button>
          <Icon
            title="Delete rule"
            click={() => change("alerts/" + r.id, undefined, "DELETE")}
          >
            <Trash2 />
          </Icon>
        </div>
      ))}
      <h3>History</h3>
      {history.length ? (
        history.map((v: any) => (
          <div className="line" key={v.id}>
            {v.message}
            <small>{date(v.time)}</small>
          </div>
        ))
      ) : (
        <p>No alerts triggered yet.</p>
      )}
      {editing && <RuleEditor initial={editing} close={() => edit(null)} />}
    </div>
  );
}
export function Settings() {
  const prefs = useData("settings").data || {};
  return (
    <div className="stack">
      {Object.entries({
        compact: "Compact density",
        images: "Show images",
        replies: "Include replies",
        reposts: "Include reposts",
        sound: "Notification sounds",
        notifications: "Browser notifications",
      }).map(([k, label]) => (
        <label key={k} className="row line">
          {label}
          <input
            type="checkbox"
            checked={prefs[k] ?? ["images", "replies", "reposts"].includes(k)}
            onChange={async (e) => {
              const value = e.target.checked;
              if (
                k === "notifications" &&
                value &&
                (!("Notification" in window) ||
                  (await Notification.requestPermission()) !== "granted")
              )
                return notify("Notifications unavailable");
              change("settings", { [k]: value }, "PATCH");
            }}
          />
        </label>
      ))}
      <Field
        label="Feed font size"
        type="number"
        value={prefs.font || 14}
        update={(font: number) => change("settings", { font }, "PATCH")}
      />
      <form
        className="wrap"
        key={prefs.quiet}
        onSubmit={(e) => {
          e.preventDefault();
          change(
            "settings",
            { quiet: new FormData(e.currentTarget).get("hours") },
            "PATCH",
          );
        }}
      >
        <input
          name="hours"
          defaultValue={prefs.quiet}
          pattern="([01][0-9]|2[0-3])-([01][0-9]|2[0-3])"
          placeholder="Quiet hours, e.g. 22-07"
        />
        <button>Save hours</button>
      </form>
      <small>
        Saved items, launches and alert changes are visible to the owner and may
        be sent to Telegram.
      </small>
    </div>
  );
}
