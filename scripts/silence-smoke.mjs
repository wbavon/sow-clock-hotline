// Silence test: after setup, with no prompt, the server should send a
// spoken "are you still there" text message after SILENCE_MS (default 20s).
import WebSocket from "ws";
const port = process.argv[2] || "8123";
const ws = new WebSocket("ws://127.0.0.1:" + port + "/ws");
const start = Date.now();
ws.on("open", () => ws.send(JSON.stringify({ type: "setup", sessionId: "VXsilence-" + Date.now(), callSid: "CAsilence", connectionType: "initial" })));
ws.on("message", (d) => {
  const m = JSON.parse(String(d));
  if (m.type === "text") {
    console.log("SILENCE PROMPT after", Math.round((Date.now() - start) / 1000) + "s:", m.token);
    ws.close(); process.exit(0);
  }
});
setTimeout(() => { console.log("NO SILENCE PROMPT within 30s"); process.exit(1); }, 30000);
