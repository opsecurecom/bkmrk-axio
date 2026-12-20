import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { get, put, drop } from "../../packages/database";
import { randomBytes } from "node:crypto";

class TelegramError extends Error {}
export function explain(error: unknown) {
  return error instanceof TelegramError
    ? error.message
    : "Could not read the saved connection. Pair the bot again.";
}
async function call(
  token: string,
  method: string,
  params: Record<string, unknown> = {},
) {
  let response: Response, data: any;
  try {
    response = await fetch(
      "https://api.telegram.org/bot" + token + "/" + method,
      {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(10000),
      },
    );
    data = await response.json();
  } catch {
    throw new TelegramError(
      "Telegram did not respond. Check the server connection and retry.",
    );
  }
  if (response.ok && data?.ok) return data.result;
  const desc = String(data?.description || "").toLowerCase();
  const code = data?.error_code || response.status;
  if (code === 401 || code === 404)
    throw new TelegramError(
      "Telegram rejected the token. Use a current token from BotFather.",
    );
  if (code === 409 || desc.includes("webhook"))
    throw new TelegramError(
      "Another service receives this bot’s updates. Use the manual chat ID option or a dedicated bot.",
    );
  if (code === 403)
    throw new TelegramError(
      "Telegram refused delivery. Unblock the bot and press Start, or check its permission to send messages.",
    );
  if (code === 429)
    throw new TelegramError(
      "Telegram is rate limiting this bot. Retry in " +
        (Number(data.parameters?.retry_after) || 60) +
        " seconds.",
    );
  if (desc.includes("chat not found") || code === 400)
    throw new TelegramError(
      "Chat not found. Open your bot and press Start, then use the destination chat ID or pair automatically.",
    );
  throw new TelegramError("Telegram could not confirm delivery. Try again.");
}
function escapeText(value: string) {
  return value
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
export function eventMessage(
  entry: { action: string; label: string; time: number; detail: string },
  ref?: string,
) {
  const { action, label, time, detail } = entry;
  const icons: Record<string, string> = {
    "Invite used": "🔑",
    "Bookmark launched": "🚀",
    "Bookmark added": "🔖",
    "Bookmark drag started": "🖱",
    "Bookmark URL copied": "📋",
    "Premium opened": "✨",
    "Signed out": "🌙",
  };
  const icon =
    icons[action] ||
    (action.startsWith("Alert")
      ? "🔔"
      : action.endsWith("removed")
        ? "➖"
        : "⭐");
  const title = action === "Invite used" ? "Invitation claimed" : action;
  const hint =
    action === "Bookmark drag started" || action === "Bookmark URL copied"
      ? "Installation attempt · save unconfirmed"
      : action === "Bookmark added"
        ? "Save reported by the Pulse helper"
        : "";
  const when = new Date(time).toISOString();
  return [
    "💗 <b>PULSE</b>   ·   <i>Premium</i>",
    "",
    icon + "  <b>" + escapeText(title) + "</b>",
    hint ? "<i>" + hint + "</i>" : "",
    "<blockquote>" +
      escapeText(label) +
      (ref
        ? "  ·  <code>" + escapeText(ref) + "</code>"
        : "  ·  No linked invite") +
      "</blockquote>",
    detail ? "<code>" + escapeText(detail.slice(0, 350)) + "</code>" : "",
    "<i>" + when.slice(0, 10) + "  ·  " + when.slice(11, 19) + " UTC</i>",
  ]
    .filter(Boolean)
    .join("\n");
}
export async function send(
  token: string,
  chat: string,
  text: string,
  ref?: string,
) {
  if (token.split(":")[0] === chat)
    throw new TelegramError(
      "That number is the bot’s own ID. Use Connect via Telegram to pair your private chat instead.",
    );
  await call(token, "sendMessage", {
    chat_id: chat,
    parse_mode: "HTML",
    ...(ref
      ? {
          reply_markup: {
            inline_keyboard: [
              [{ text: "📎  Copy invite reference", copy_text: { text: ref } }],
            ],
          },
        }
      : {}),
    text,
    link_preview_options: { is_disabled: true },
  });
}
const credentials = z.object({
  token: z
    .string()
    .trim()
    .regex(/^\d{5,16}:[\w-]{25,100}$/),
});
export function telegramRoutes(
  admin: FastifyInstance,
  seal: (s: string) => string,
  unseal: (s: string) => string,
) {
  let pending:
    | { nonce: string; expires: number; token: string; username: string }
    | undefined;
  const cancel = () => {
    pending = undefined;
  };
  const reject = (res: any, e: unknown) =>
    res.code(400).send({ error: explain(e) });
  async function connect(token: string, chat: string, username?: string) {
    await send(
      token,
      chat,
      "💗 <b>PULSE</b>   ·   <i>Premium</i>\n\n✅ <b>Notifications connected</b>\n<blockquote>Invitations, bookmarks, launches and saves will appear here.</blockquote>",
    );
    await put("owner", "telegram", {
      token: seal(token),
      chat,
      username,
      verified: Date.now(),
    });
    cancel();
    return { ok: true };
  }
  admin.post("/telegram", async (req, res) => {
    const input = credentials
      .extend({
        chat: z
          .string()
          .trim()
          .regex(/^-?\d{1,20}$/),
      })
      .safeParse(req.body);
    if (!input.success)
      return res.code(400).send({
        error: "Enter a complete bot token and numeric destination chat ID.",
      });
    try {
      return await connect(input.data.token, input.data.chat);
    } catch (e) {
      return reject(res, e);
    }
  });
  admin.post("/telegram/pair", async (req, res) => {
    const input = credentials.safeParse(req.body);
    if (!input.success)
      return res
        .code(400)
        .send({ error: "Paste the complete token from BotFather." });
    const { token } = input.data;
    try {
      const bot = await call(token, "getMe");
      if (!bot?.is_bot || !/^\w{3,64}$/.test(bot.username))
        throw new TelegramError("Telegram did not confirm a bot username.");
      const webhook = await call(token, "getWebhookInfo");
      if (webhook?.url)
        throw new TelegramError(
          "This bot already has a webhook. Use manual chat ID to keep the webhook intact.",
        );
      const nonce = "pulse_" + randomBytes(18).toString("hex");
      pending = {
        token: seal(token),
        nonce,
        username: bot.username,
        expires: Date.now() + 300000,
      };
      return {
        url: "https://t.me/" + bot.username + "?start=" + nonce,
        expires: pending.expires,
        username: bot.username,
        nonce,
      };
    } catch (e) {
      return reject(res, e);
    }
  });
  admin.post("/telegram/check", async (req, res) => {
    const pair = pending;
    if (
      !pair ||
      pair.expires < Date.now() ||
      (req.body as any)?.nonce !== pair.nonce
    )
      return res
        .code(410)
        .send({ error: "Pairing expired. Start a new connection." });
    try {
      const token = unseal(pair.token);
      // Do not acknowledge, delete, or forward any unrelated Telegram updates.
      const updates = await call(token, "getUpdates", {
        limit: 100,
        timeout: 0,
      });
      const found = updates
        .map((v: any) => v.message)
        .find(
          (m: any) =>
            m?.chat?.type === "private" &&
            m.from?.is_bot === false &&
            m.from.id === m.chat.id &&
            m.text === "/start " + pair.nonce,
        );
      if (!found) {
        if (updates.length === 100)
          throw new TelegramError(
            "The bot has a full queue of pending updates. Use the manual chat ID option.",
          );
        return { waiting: true };
      }
      if (pair !== pending || Date.now() > pair.expires)
        return res.code(410).send({ error: "Start a fresh connection." });
      cancel();
      return await connect(token, String(found.chat.id), pair.username);
    } catch (e) {
      return reject(res, e);
    }
  });
  admin.post("/telegram/test", async (req, res) => {
    const tg = await get("owner", "telegram");
    if (!tg) return res.code(400).send({ error: "Pair a chat first." });
    try {
      await send(
        unseal(tg.token),
        tg.chat,
        "💗 <b>PULSE</b>   ·   <i>Owner console</i>\n\n✅ <b>Test delivered</b>\n<blockquote>Your Telegram connection is working.</blockquote>\n<i>" +
          new Date().toISOString().slice(11, 19) +
          " UTC</i>",
      );
      await put("owner", "telegram", { ...tg, verified: Date.now() });
      return { ok: true };
    } catch (e) {
      return reject(res, e);
    }
  });
  admin.delete("/telegram", async () => {
    cancel();
    await drop("owner", "telegram");
    return { ok: true };
  });
}
