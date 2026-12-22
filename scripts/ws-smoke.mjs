// End-to-end check of the WebSocket route without Twilio: connect like Conversation
// Relay does, send a setup then prompt messages, and print the text replies.
//   LLM_API_KEY=... node scripts/ws-smoke.mjs [port] [lines...]
import WebSocket from "ws";

const port = process.argv[2] || "8123";
const lines = process.argv.slice(3);
if (!lines.length) lines.push("I garden in Beijing", "What is my last frost date?", "I want to grow tomatoes", "Add tomato to my plan", "What is due in the next two weeks?");

const ws = new WebSocket("ws://127.0.0.1:" + port + "/ws");
let gotSetup = false;
ws.on("open", () => {
  ws.send(JSON.stringify({ type: "setup", sessionId: "VXsmoke", accountSid: "ACsmoke", callSid: "CAsmoke", from: "+15550001111", to: "+15550002222", callType: "PSTN", direction: "inbound", callStatus: "RINGING", customParameters: {} }));
});
let current = 0;
const results = [];
ws.on("message", (raw) => {
  const msg = JSON.parse(String(raw));
  if (msg.type === "setup") return;
  if (msg.type === "text") {
    if (!msg.last) return;
    results.push({ caller: lines[current], reply: msg.token });
    console.log("CALLER:", lines[current]);
    console.log("AGENT:", msg.token, "\n");
    current += 1;
    if (current >= lines.length) { ws.close(); return; }
    setTimeout(() => ws.send(JSON.stringify({ type: "prompt", voicePrompt: lines[current], last: true })), 300);
  }
});
ws.on("open", () => { setTimeout(() => ws.send(JSON.stringify({ type: "prompt", voicePrompt: lines[0], last: true })), 1500); });
ws.on("close", () => {
  if (results.length === lines.length) { console.log("SMOKE OK", results.length + " turns"); process.exit(0); }
  console.log("SMOKE INCOMPLETE", results.length + "/" + lines.length); process.exit(1);
});
setTimeout(() => { console.log("SMOKE TIMEOUT", results.length + "/" + lines.length); process.exit(1); }, 120000);
