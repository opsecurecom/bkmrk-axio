const $ = (id) => document.getElementById(id);
const ownerBase = location.pathname.split("/")[1] === "admin" ? "/admin" : "";
const settingsPath = ownerBase + "/settings";
function tag(type, value = "", cls = "") {
  const el = document.createElement(type);
  el.textContent = value;
  if (cls) el.className = cls;
  return el;
}
const box = (cls, ...children) => {
  const el = tag("div", "", cls);
  el.append(...children);
  return el;
};
const date = (t) =>
  t
    ? new Date(t).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const time = (t) => new Date(t).toLocaleTimeString("en-GB");
let key = "",
  state,
  selected,
  notice,
  pair,
  poll,
  generation = 0;
function toast(message) {
  clearTimeout(notice);
  $("toast").textContent = message;
  $("toast").hidden = false;
  notice = setTimeout(() => ($("toast").hidden = true), 4800);
}
async function request(path, data, method = data ? "POST" : "GET") {
  const headers = { Authorization: "Bearer " + key };
  if (data) headers["Content-Type"] = "application/json";
  const response = await fetch(ownerBase + "/" + path, {
    method,
    headers,
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(24000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Owner API unavailable.");
  return result;
}
function status(i) {
  return i.revoked
    ? "Revoked"
    : i.milestones[2]
      ? "Launched"
      : i.milestones[3]
        ? "Saved"
        : i.milestones[0]
          ? "Claimed"
          : "Unclaimed";
}
function badge(i) {
  const s = status(i);
  return tag(
    "span",
    s,
    "state" + (i.revoked ? " bad" : s === "Unclaimed" ? "" : " good"),
  );
}
function metrics(id, values) {
  $(id).replaceChildren(
    ...Object.entries(values).map(([label, count]) =>
      box("", tag("small", label), tag("b", count)),
    ),
  );
}
function renderInvites() {
  const { invites, activity } = state;
  const count = (s) => invites.filter((i) => status(i) === s).length;
  metrics("summary", {
    "Total invites": invites.length,
    Unclaimed: count("Unclaimed"),
    "Claimed or saved": count("Claimed") + count("Saved"),
    Launched: count("Launched"),
  });
  const query = $("search").value.trim().toLowerCase();
  const items = invites.filter(
    (i) =>
      (!$("state").selectedIndex || status(i) === $("state").value) &&
      (i.label + " " + i.reference).toLowerCase().includes(query),
  );
  const rows = items.map((i) => {
    const row = tag("a", "", "invite");
    row.href = "#invite/" + i.id;
    const who = tag("span");
    who.append(tag("strong", i.label), tag("small", i.reference));
    const recent = activity.find((a) => a.member === i.id);
    row.append(
      box(
        "who",
        box("ticket", document.querySelector(".brand svg").cloneNode(true)),
        who,
      ),
      badge(i),
      tag("time", date(i.created)),
      tag("time", date(recent?.time)),
      tag("span", "›"),
    );
    return row;
  });
  const labels = ["Invitation", "Status", "Issued", "Last activity", ""].map(
    (v) => tag("span", v),
  );
  $("members").replaceChildren(box("invite caps", ...labels), ...rows);
  if (!rows.length)
    $("members").append(
      tag(
        "p",
        invites.length
          ? "No matching invitations."
          : "Create your first invite to get started.",
        "empty",
      ),
    );
}
const descriptions = {
  "Invite used": "claimed their invitation",
  "Signed in": "signed in to Premium",
  "Signed out": "signed out of Premium",
  "Premium opened": "opened Premium",
  "Bookmark launched": "opened Premium from the bookmark link",
  "Bookmark added": "saved Pulse using the browser helper",
  "Bookmark drag started": "started dragging the bookmark. Save unconfirmed",
  "Bookmark URL copied": "copied the bookmark URL. Save unconfirmed",
  "Token saved": "added a token to the watchlist",
  "Token removed": "removed a token from the watchlist",
  "Post saved": "saved a post",
  "Post removed": "removed a saved post",
  "Alert created": "created a price or activity alert",
  "Alert changed": "edited an alert",
  "Alert removed": "deleted an alert",
};
function describeEvent(event) {
  return (
    (event.label || "Visitor") +
    " " +
    (descriptions[event.action] || event.action)
  );
}
function announceEvents(before, after) {
  if (!before || !$("activityNotices").checked || $("paused").checked) return;
  const known = new Set(before.map((item) => item.id));
  const recent = after.filter((item) => !known.has(item.id));
  if (!recent.length) return;
  const batch = recent.slice(0, 3).map(describeEvent);
  if (recent.length > 3)
    batch.push("+" + (recent.length - 3) + " more in Activity");
  toast(batch.join("\n"));
}
function timeline(id, items) {
  const target = $(id),
    scroll = target.scrollTop;
  const previous = target.dataset.latest;
  const rows = items.map((a) => {
    const fail = ["Failed", "Throttled"].includes(a.delivery);
    const good = [
      "Invite used",
      "Bookmark added",
      "Bookmark launched",
    ].includes(a.action);
    const info = box(
      "",
      tag("b", a.action === "Invite used" ? "Invitation claimed" : a.action),
    );
    if (a.id) info.append(tag("small", describeEvent(a), "event-summary"));
    if (a.detail) info.append(tag("small", a.detail));
    if (a.delivery)
      info.append(
        tag(
          "small",
          "Telegram · " + a.delivery + (a.reason ? " · " + a.reason : ""),
          fail ? "error" : "",
        ),
      );
    const el = box(
      "entry",
      tag("time", date(a.time)),
      tag(
        "span",
        fail ? "!" : good ? "✓" : a.action === "Invitation issued" ? "+" : "↗",
        "marker" + (fail ? " bad" : good ? " good" : ""),
      ),
      info,
    );
    if (a.id && a.id === items[0].id && a.id !== previous && previous)
      el.classList.add("arrived");
    if (id === "feed") {
      const link = tag(a.member ? "a" : "small", a.label);
      if (a.member) link.href = "#invite/" + a.member;
      el.append(link);
    }
    return el;
  });
  target.replaceChildren(
    ...(rows.length ? rows : [tag("p", "No events to show.", "empty")]),
  );
  target.dataset.latest = items[0]?.id || "";
  target.scrollTop = scroll;
}
function rule(title, info) {
  return box("rule", tag("b", title), tag("small", info));
}
function detail(i) {
  const events = state.activity.filter((a) => a.member === i.id);
  const [claimed, , launched, added] = i.milestones;
  $("reference").textContent = i.reference;
  $("label").textContent = i.label;
  $("status").replaceChildren(badge(i));
  $("last").textContent = events.length
    ? "Last event " + date(events[0].time)
    : "Issued " + date(i.created);
  $("copy").hidden = !i.canCopy;
  $("revoke").hidden = !!i.revoked;
  $("accessState").textContent = i.revoked
    ? "Access revoked " + date(i.revoked)
    : "Revoking signs out all sessions for this code.";
  const count = events.filter((a) => a.action === "Bookmark launched").length;
  $("launchCount").textContent =
    count + " recent launch" + (count === 1 ? "" : "es");
  const attempt = events.find((a) =>
    ["Bookmark URL copied", "Bookmark drag started"].includes(a.action),
  );
  const stages = [
    ["Invite claimed", claimed],
    ["Latest attempt", attempt?.time],
    ["Save reported", added],
    ["Bookmark launched", launched],
  ];
  $("steps").replaceChildren(
    ...stages.map(([label, at]) =>
      box(
        "step" + (at ? " done" : ""),
        tag("span", at ? "✓" : "·"),
        tag("b", label),
        tag("small", at ? date(at) : "—"),
      ),
    ),
  );
  const d = i.connection;
  $("sharedAt").textContent = d ? date(d.at) : "";
  $("facts").hidden = !d;
  $("privacy").textContent = d
    ? "Country is estimated from the network. Browser and device are reported by the client."
    : claimed
      ? "No shared device details for this invite. Members can opt in at sign-in."
      : "Waiting for the first sign-in.";
  if (d)
    $("facts").replaceChildren(
      ...Object.entries({
        "IP address": d.ip,
        Country: d.country,
        Device: d.device,
        "Operating system": d.os,
        Browser: d.browser,
      }).map(([k, v]) => box("", tag("dt", k), tag("dd", v))),
    );
  else $("facts").replaceChildren();
  const hours = Array(24).fill(0);
  for (const a of events) {
    const age = Math.floor((state.checked - a.time) / 3600000);
    if (age >= 0 && age < 24) hours[23 - age]++;
  }
  const total = hours.reduce((a, b) => a + b, 0);
  $("eventCount").textContent = total + " event" + (total === 1 ? "" : "s");
  $("spark").setAttribute("aria-label", total + " events in the last 24 hours");
  const peak = Math.max(1, ...hours);
  const data = hours.join(",");
  if ($("spark").dataset.bars !== data) {
    $("spark").dataset.bars = data;
    $("spark").replaceChildren(
      ...hours.map((n, index) => {
        const col = tag("i", "", n ? "filled" : "");
        col.title =
          time(state.checked - (24 - index) * 3600000).slice(0, 5) +
          " · " +
          n +
          " events";
        const fill = tag("span");
        fill.style.height = Math.max(4, (n * 100) / peak) + "%";
        fill.style.animationDelay = index * 15 + "ms";
        col.append(fill);
        return col;
      }),
    );
  }
  $("saves").replaceChildren(
    rule(
      "Watchlist · " + i.watch.length,
      i.watch.join(" · ") || "No tokens saved",
    ),
    rule("Posts · " + i.posts.length, i.posts.join(" · ") || "No posts saved"),
  );
  events.push({
    time: i.created,
    action: "Invitation issued",
    detail: i.label,
  });
  if (i.revoked) events.push({ time: i.revoked, action: "Access revoked" });
  timeline(
    "events",
    events.sort((a, b) => b.time - a.time),
  );
}
function feed() {
  const who = $("who").value,
    filter = $("filter").value;
  $("who").replaceChildren(
    new Option("All invites", ""),
    new Option("Visitors", "visitor"),
    ...state.invites.map(
      (i) => new Option(i.label + " · " + i.reference, i.id),
    ),
  );
  $("who").value = who;
  timeline(
    "feed",
    state.activity.filter(
      (e) =>
        (!who || (e.member || "visitor") === who) &&
        (filter === "Failed"
          ? e.delivery === "Failed"
          : e.action.includes(filter)),
    ),
  );
}
function stats() {
  const { invites, activity } = state;
  const claimed = invites.filter((i) => i.milestones[0]).length;
  metrics("totals", {
    "Invites issued": invites.length,
    "Ever claimed": claimed,
    "Ever launched": invites.filter((i) => i.milestones[2]).length,
    "Claim rate": invites.length
      ? Math.round((100 * claimed) / invites.length) + "%"
      : "—",
  });
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return d;
  });
  const counts = days.map(
    (d) =>
      activity.filter(
        (a) => new Date(a.time).toDateString() === d.toDateString(),
      ).length,
  );
  $("chart").replaceChildren(
    ...days.map((d, i) => {
      const track = tag("i"),
        fill = tag("span");
      fill.style.width = (counts[i] / Math.max(1, ...counts)) * 100 + "%";
      track.append(fill);
      return box(
        "bar",
        tag("small", d.toLocaleDateString("en-GB", { weekday: "short" })),
        track,
        tag("b", counts[i]),
      );
    }),
  );
  $("delivery").replaceChildren(
    ...["Sent", "Pending", "Failed", "Throttled", "Off"].map((s) =>
      rule(
        s + " · " + activity.filter((a) => a.delivery === s).length,
        s === "Throttled" ? "Limited to 15 alerts per minute." : "",
      ),
    ),
  );
}
function showTelegram() {
  const tg = state.telegram;
  $("connection").textContent = tg ? "Connected" : "Disconnected";
  $("connection").className = "pill" + (tg ? " good" : "");
  $("current").hidden = !tg;
  $("tgTitle").textContent = tg ? "Connected bot" : "Connect your bot";
  $("connectedTo").textContent = tg
    ? [
        tg.username ? "@" + tg.username : "Telegram",
        "Chat ending " + tg.chatEnding,
        tg.verified ? "Verified " + date(tg.verified) : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  $("telegramForm").hidden = !!pair || !!tg;
  $("pairing").hidden = !pair;
}
function hideCode() {
  $("output").textContent = "";
  $("created").hidden = true;
}
function render() {
  if (!state) return;
  const [hash, id] = (
    location.hash.slice(1) ||
    (location.pathname === settingsPath ? "settings" : "invites")
  ).split("/");
  const current = hash === "invite" && state.invites.find((i) => i.id === id);
  const view = current
    ? "detail"
    : ["activity", "stats", "telegram", "settings"].includes(hash)
      ? hash
      : "invites";
  if (selected?.id !== current?.id || current?.revoked) hideCode();
  selected = current || null;
  for (const section of $("console").children)
    section.hidden = section.id !== view;
  for (const link of $("nav").children)
    link.classList.toggle(
      "active",
      link.id === "settingsLink"
        ? view === "settings"
        : link.hash === "#" + (current ? "invites" : view),
    );
  if (current) detail(current);
  else if (view === "invites") renderInvites();
  else if (view === "activity") feed();
  else if (view === "stats") stats();
  else if (view === "settings") {
    $("buildVersion").textContent = state.bookmarkVersion
      ? "v" + state.bookmarkVersion
      : "Unavailable";
    $("settingsTelegram").textContent = state.connected
      ? "Connected · managed separately"
      : "Disconnected";
    $("checkedAt").textContent = "Last refresh " + time(state.checked);
  } else showTelegram();
}
async function refresh() {
  const version = ++generation;
  try {
    const result = await request("overview");
    if (version !== generation) return;
    announceEvents(state?.activity, result.activity);
    state = result;

    health(streaming);
    render();
  } catch (err) {
    $("health").className = "pill bad";
    $("health").textContent = "Offline";
    throw err;
  }
}
$("login").onsubmit = async (e) => {
  e.preventDefault();
  key = $("login").querySelector("input").value.trim();
  try {
    await refresh();
    $("login").reset();
    void listen();
    $("gate").hidden = true;
    for (const id of ["nav", "tools", "console"]) $(id).hidden = false;
  } catch (err) {
    key = "";
    toast(err.message);
  }
};
$("lock").onclick = () => {
  key = "";
  watch?.abort();
  $("telegramForm").reset();
  location.reload();
};
$("clock").textContent = time(Date.now());
setInterval(() => ($("clock").textContent = time(Date.now())), 1000);
let streaming = false,
  timer,
  watch;
function health(live) {
  if ($("paused").checked) {
    $("health").textContent = "Paused";
    $("health").className = "pill";
    return;
  }
  $("health").className = live ? "pill good" : "pill";
  $("health").textContent = live ? "Live" : "Syncing";
}
function queueRefresh() {
  if (timer || $("paused").checked) return;
  timer = setTimeout(() => {
    timer = undefined;
    if ($("paused").checked) return;
    refresh().catch(() => {});
  }, 350);
}
async function listen() {
  while (key) {
    const controller = new AbortController();
    watch = controller;
    let timeout;
    try {
      health(false);
      const keepAlive = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => controller.abort(), 35000);
      };
      keepAlive();
      const response = await fetch(ownerBase + "/changes", {
        headers: { Authorization: "Bearer " + key },
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw Error();
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (key) {
        const { value, done } = await reader.read();
        if (done) break;
        keepAlive();
        streaming = true;
        health(true);
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop();
        if (frames.some((s) => s.includes("data: refresh"))) queueRefresh();
      }
    } catch {
      /* reconnect below */
    } finally {
      clearTimeout(timeout);
      controller.abort();
      streaming = false;
      health(false);
    }
    if (key) {
      queueRefresh();
      await new Promise((r) => setTimeout(r, 4500));
    }
  }
}
setInterval(() => {
  if (key && state && !document.hidden) queueRefresh();
}, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && key && state) queueRefresh();
});
$("rename").onclick = () => {
  $("editForm").elements.alias.value = selected.label;
  $("edit").showModal();
  $("editForm").elements.alias.select();
};
$("never").onclick = () => $("edit").close();
$("editForm").onsubmit = async (e) => {
  e.preventDefault();
  const label = $("editForm").elements.alias.value.trim();
  if (!label) return;
  try {
    await request("rename", { id: selected.id, label });
    $("edit").close();
    await refresh();
    if ($("confirmations").checked) toast("Invite renamed");
  } catch (err) {
    $("edit").close();
    toast(err.message);
  }
};
window.addEventListener("popstate", () => {
  render();
  window.scrollTo(0, 0);
  if (state && !$("paused").checked) refresh().catch(() => {});
});
$("search").oninput = $("state").onchange = renderInvites;
$("who").onchange = $("filter").onchange = feed;
$("createShow").onclick = () => $("new").showModal();
$("dismiss").onclick = () => $("new").close();
$("create").onsubmit = async (e) => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  try {
    const result = await request("invite", {
      label: $("create").elements.label.value,
    });
    $("new").close();
    $("create").reset();
    await refresh();
    location.hash = "invite/" + result.id;
    render();
    $("output").textContent = result.code;
    $("created").hidden = false;
  } catch (err) {
    $("new").close();
    toast(err.message);
  } finally {
    button.disabled = false;
  }
};
$("hideCode").onclick = hideCode;
$("copy").onclick = async () => {
  const id = selected.id;
  try {
    const { code } = await request("code", { id });
    if (selected?.id !== id) return;
    try {
      await navigator.clipboard.writeText(code);
      if ($("confirmations").checked) toast("Invitation code copied");
    } catch {
      $("output").textContent = code;
      $("created").hidden = false;
      toast("Select and copy the code below.");
    }
  } catch (err) {
    toast(err.message);
  }
};
$("revoke").onclick = async () => {
  if (
    !confirm("Revoke " + selected.label + "’s access and invalidate this code?")
  )
    return;
  try {
    await request("revoke", { id: selected.id });
    hideCode();
    await refresh();
    if ($("confirmations").checked) toast("Access revoked");
  } catch (err) {
    toast(err.message);
  }
};
function feedback(message, error = false) {
  $("feedback").textContent = message;
  $("feedback").className = error ? "bad" : "";
}
function endPair() {
  clearTimeout(poll);
  pair = null;
  $("start").removeAttribute("href");
  showTelegram();
}
$("toggle").onclick = () => {
  const manual = $("manualFields").hidden;
  $("manualFields").hidden = !manual;
  $("telegramForm").elements.chat.required = manual;
  $("toggle").textContent = manual
    ? "Pair automatically"
    : "Enter chat ID manually";
  $("connect").textContent = manual
    ? "Send test and connect"
    : "Connect via Telegram";
  feedback("");
};
async function connected() {
  endPair();
  $("telegramForm").reset();
  feedback("Telegram confirmed delivery. Notifications are on.");
  await refresh();
}
async function checkPair() {
  clearTimeout(poll);
  const active = pair;
  if (!active || $("check").disabled) return;
  $("check").disabled = $("cancel").disabled = true;
  try {
    const result = await request("telegram/check", { nonce: active.nonce });
    if (result.waiting) {
      feedback("Waiting for Start in @" + pair.username + "…");
      poll = setTimeout(checkPair, 4000);
    } else await connected();
  } catch (err) {
    endPair();
    feedback(err.message, true);
  } finally {
    $("check").disabled = $("cancel").disabled = false;
  }
}
$("check").onclick = checkPair;
$("cancel").onclick = () => {
  endPair();
  feedback("Pairing cancelled.");
};
$("telegramForm").onsubmit = async (e) => {
  e.preventDefault();
  const fields = $("telegramForm").elements;
  const token = fields.token.value.trim();
  $("connect").disabled = $("toggle").disabled = true;
  feedback("Checking with Telegram…");
  try {
    if (!$("manualFields").hidden) {
      await request("telegram", { token, chat: fields.chat.value.trim() });
      await connected();
    } else {
      const result = await request("telegram/pair", { token });
      if (new URL(result.url).origin !== "https://t.me")
        throw Error("Invalid pairing link.");
      pair = result;
      $("start").href = pair.url;
      showTelegram();
      feedback("Waiting for Start in @" + pair.username + "…");
      poll = setTimeout(checkPair, 3500);
    }
  } catch (err) {
    feedback(err.message, true);
  } finally {
    fields.token.value = "";
    $("connect").disabled = $("toggle").disabled = false;
  }
};
async function manageBot(remove) {
  if (remove && !confirm("Disconnect Telegram and remove the saved token?"))
    return;
  $("test").disabled = $("disconnect").disabled = true;
  try {
    feedback(remove ? "Disconnecting…" : "Sending…");
    if (remove) await request("telegram", undefined, "DELETE");
    else await request("telegram/test", {});
    feedback(
      remove ? "Telegram disconnected." : "Telegram confirmed test delivery.",
    );
    await refresh();
  } catch (err) {
    feedback(err.message, true);
  } finally {
    $("test").disabled = $("disconnect").disabled = false;
  }
}
$("test").onclick = () => manageBot(false);
$("disconnect").onclick = () => manageBot(true);

const preferencesKey = "pulse.console.appearance.v1";
const colors = Array.from(document.querySelectorAll("#swatches input"));
function applyPreferences(prefs = {}) {
  const choice =
    colors.find((input) => input.value === prefs?.theme) || colors[0];
  choice.checked = true;
  document.documentElement.dataset.theme = choice.value;
  $("reduce").checked = prefs?.reduce === true;
  document.documentElement.classList.toggle("noMotion", $("reduce").checked);
  $("confirmations").checked = prefs?.confirmations !== false;
  $("activityNotices").checked = prefs?.activityNotices !== false;
}
function savePreferences() {
  const prefs = {
    theme: colors.find((input) => input.checked).value,
    reduce: $("reduce").checked,
    confirmations: $("confirmations").checked,
    activityNotices: $("activityNotices").checked,
  };
  applyPreferences(prefs);
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(prefs));
    $("prefMessage").textContent = "Preferences saved in this browser.";
  } catch {
    $("prefMessage").textContent =
      "Storage unavailable. Changes apply to this tab only.";
  }
}
try {
  applyPreferences(JSON.parse(localStorage.getItem(preferencesKey) || "{}"));
} catch {
  applyPreferences();
}
for (const input of [
  ...colors,
  $("reduce"),
  $("confirmations"),
  $("activityNotices"),
])
  input.onchange = savePreferences;
$("resetPrefs").onclick = () => {
  applyPreferences();
  savePreferences();
  if ($("paused").checked) $("paused").click();
};
$("paused").onchange = () => {
  health(streaming);
  if (!$("paused").checked) queueRefresh();
};
$("manualRefresh").onclick = async () => {
  $("manualRefresh").disabled = true;
  try {
    await refresh();
  } catch (e) {
    toast(e.message);
  } finally {
    $("manualRefresh").disabled = false;
  }
};
$("settingsLink").onclick = (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0)
    return;
  e.preventDefault();
  if (location.pathname !== settingsPath || location.hash)
    history.pushState(null, "", settingsPath);
  render();
  window.scrollTo(0, 0);
};
// Return from the settings page without dropping the in-memory owner session.
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (
    location.pathname !== settingsPath ||
    !link ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  e.preventDefault();
  history.pushState(null, "", (ownerBase || "/") + link.hash);
  render();
  window.scrollTo(0, 0);
});