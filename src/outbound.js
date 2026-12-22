// "Call me" trigger: a judge can enter their own phone number and the server asks
// Twilio to place an outbound call that runs the same Conversation Relay agent.
// This is the "hosted trigger/link to initiate an outbound call" the rules allow.
// REST: POST https://api.twilio.com/2010-04-01/Accounts/{AccountSid}/Calls.json
// with HTTP Basic auth (Account SID / Auth Token) and form fields To, From, Url.

export function normalizePhone(input) {
  const raw = String(input ?? "").trim();
  if (!/^\+?[0-9][0-9 ()-]{5,20}$/.test(raw)) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return raw.startsWith("+") ? "+" + digits : "+" + digits;
}

/** Place an outbound call through Twilio's REST API. Returns {ok, sid} or {ok:false,error}. */
export async function placeCall({ to, from, url, accountSid, authToken, fetchImpl = fetch }) {
  if (!accountSid || !authToken) return { ok: false, error: "Twilio credentials are not configured (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN)." };
  if (!from) return { ok: false, error: "TWILIO_FROM_NUMBER is not configured." };
  const phone = normalizePhone(to);
  if (!phone) return { ok: false, error: "That doesn't look like a phone number in international format (e.g. +15551234567)." };
  const endpoint = "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(accountSid) + "/Calls.json";
  const body = new URLSearchParams({ To: phone, From: from, Url: url });
  const auth = Buffer.from(accountSid + ":" + authToken).toString("base64");
  let res;
  try {
    res = await fetchImpl(endpoint, { method: "POST", headers: { Authorization: "Basic " + auth, "Content-Type": "application/x-www-form-urlencoded" }, body });
  } catch (err) {
    return { ok: false, error: "Could not reach the Twilio API: " + (err && err.message ? err.message : err) };
  }
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) return { ok: false, error: (data && (data.message || data.code)) ? String(data.message || data.code) : "Twilio API answered " + res.status };
  return { ok: true, sid: data && data.sid, status: data && data.status };
}

/** HTML for the tiny "Call me" page. */
export function callPage({ message = "", error = "", from = "", defaults = {} } = {}) {
  const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>Sow Clock Hotline — Call me</title><style>body{font-family:system-ui,Segoe UI,sans-serif;max-width:38rem;margin:3rem auto;padding:0 1rem;line-height:1.5}" +
    "label{display:block;margin:.5rem 0 .2rem}input{font-size:1rem;padding:.5rem;width:100%;box-sizing:border-box}" +
    "button{font-size:1rem;padding:.6rem 1rem;margin-top:.75rem}.ok{background:#e8f1ea;border:1px solid #4a7c59;padding:.7rem;border-radius:8px}" +
    ".err{background:#fdecea;border:1px solid #b3261e;padding:.7rem;border-radius:8px}small{color:#555}</style></head><body>" +
    "<h1>Sow Clock Hotline</h1><p>Call the demo call button: enter your phone number and Twilio will phone you, then the agent asks for a town and gives your last frost date and crop dates.</p>" +
    (message ? "<p class=\"ok\">" + esc(message) + "</p>" : "") +
    (error ? "<p class=\"err\">" + esc(error) + "</p>" : "") +
    "<form method=\"post\" action=\"/call\"><label for=\"to\">Your phone number (international format)</label>" +
    "<input id=\"to\" name=\"to\" type=\"tel\" placeholder=\"+1 555 123 4567\" value=\"" + esc(defaults.to || "") + "\" required>" +
    "<button type=\"submit\">Call me</button></form>" +
    "<p><small>Or dial " + esc(from || "the Twilio number in the submission") + ".</small></p>" +
    "<p><small>Repo: github.com/wbavon/sow-clock-hotline · MIT</small></p></body></html>";
}

export function parseForm(text) {
  const out = {};
  for (const [k, v] of new URLSearchParams(String(text || ""))) out[k] = v;
  return out;
}
