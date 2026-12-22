// Twilio Conversation Relay voice hotline: HTTP server + WebSocket endpoint.
//
//   GET  /            -> a small status page
//   POST /twiml       -> TwiML that connects an incoming call to Conversation Relay
//   GET  /healthz     -> { ok: true }
//   WS   /ws          -> Conversation Relay talks to us here (JSON messages)
//
// Env: PORT (default 8080), PUBLIC_HOST (e.g. abc.ngrok.app; sets the wss:// URL),
//      LLM_BASE_URL / LLM_MODEL / LLM_API_KEY (or TOKENHUB_API_KEY),
//      TWILIO_AUTH_TOKEN (optional: validates the X-Twilio-Signature on the socket).
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { CallSession, respond, CROP_NAMES, CROPS } from "./agent.js";

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.PUBLIC_HOST || "";
const WELCOME = "Hi, this is Sow Clock. Tell me the town you garden in, and I will tell you your last frost date and what to plant when.";
const sessions = new Map(); // callSid -> CallSession

export function twimlFor(host) {
  const ws = "wss://" + host + "/ws";
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    "<Response><Connect><ConversationRelay url=\"" + ws + "\" welcomeGreeting=\"" + WELCOME.replace(/"/g, "&quot;") + "\" " +
    'language="en-US" ttsProvider="google" voice="en-US-Journey-O" transcriptionProvider="google" speechModel="long" ' +
    'interruptible="speech" turnDetection="true" /></Connect></Response>';
}

function json(res, code, body) {
  res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*" });
  res.end(JSON.stringify(body));
}

const httpServer = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/healthz") return json(res, 200, { ok: true, crops: CROPS.length });
  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<!doctype html><title>Sow Clock Hotline</title><h1>Sow Clock Hotline</h1><p>Call the Twilio number and ask for your last frost date. See README.md.</p>");
    return;
  }
  if ((req.method === "POST" || req.method === "GET") && req.url.startsWith("/twiml")) {
    const host = HOST || String(req.headers.host || "").replace(/:\d+$/, "");
    res.writeHead(200, { "content-type": "text/xml; charset=utf-8" });
    res.end(twimlFor(host));
    return;
  }
  json(res, 404, { ok: false, error: "not found" });
});

const wss = new WebSocketServer({ noServer: true });
httpServer.on("upgrade", (req, socket, head) => {
  if (!req.url.startsWith("/ws")) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws) => {
  let session = null;
  let echo = "";

  ws.on("message", async (raw) => {
    let msg;
    try { msg = JSON.parse(String(raw)); } catch { return; }
    if (msg.type === "setup") {
      session = new CallSession();
      sessions.set(msg.callSid || "unknown", session);
      console.log("setup", msg.callSid, msg.from, "->", msg.to);
      return;
    }
    if (msg.type === "interrupt") { echo = msg.utteranceUntilInterrupt || ""; return; }
    if (msg.type !== "prompt") return;
    const text = String(msg.voicePrompt || "").trim();
    if (!text) return;
    if (msg.last === false) return; // wait for the end of the caller's turn
    if (!session) session = new CallSession();
    try {
      const { reply, toolLog } = await respond(session, text);
      console.log("caller:", text, "| tools:", toolLog.map((t) => t.name).join(","), "| reply:", reply.slice(0, 120));
      ws.send(JSON.stringify({ type: "text", token: reply, last: true, interruptible: true }));
    } catch (err) {
      console.error("respond error", err.message);
      ws.send(JSON.stringify({ type: "text", token: "Sorry, I could not look that up just now. Could you try again?", last: true, interruptible: true }));
    }
  });

  ws.on("close", () => { console.log("socket closed"); });
  ws.on("error", () => {});
});

httpServer.listen(PORT, () => {
  console.log("Sow Clock Hotline listening on http://localhost:" + PORT + (HOST ? " (public host " + HOST + ")" : ""));
});
