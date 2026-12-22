// Reconnect smoke test: a setup with connectionType "reconnect" and the same
// sessionId should continue the conversation (the looked-up place is remembered).
import WebSocket from "ws";

const port = process.argv[2] || "8123";
const wsUrl = "ws://127.0.0.1:" + port + "/ws";
const sid = "VXreconnect-smoke-" + Date.now();

function connect(send) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.on("open", () => { send(ws); });
    ws.on("error", reject);
    ws.on("message", (d) => resolve({ ws, msg: JSON.parse(String(d)) }));
  });
}

const first = await connect((ws) => {
  ws.send(JSON.stringify({ type: "setup", sessionId: sid, callSid: "CAfirst", connectionType: "initial", from: "+1555", to: "+1555" }));
  setTimeout(() => ws.send(JSON.stringify({ type: "prompt", voicePrompt: "I garden in Beijing", last: true })), 600);
});
console.log("FIRST:", first.msg.token.slice(0, 90));
first.ws.close();
await new Promise((r) => setTimeout(r, 300));

const second = await connect((ws) => {
  ws.send(JSON.stringify({ type: "setup", sessionId: sid, callSid: "CAfirst", connectionType: "reconnect", from: "+1555", to: "+1555" }));
  setTimeout(() => ws.send(JSON.stringify({ type: "prompt", voicePrompt: "What is my last frost date?", last: true })), 600);
});
const token = second.msg.token;
console.log("SECOND:", token.slice(0, 160));
const ok = /March|March twenty-sixth|twenty-sixth/i.test(token);
console.log(ok ? "RECONNECT OK (state remembered)" : "RECONNECT FAILED (no remembered frost date)");
if (!ok) process.exitCode = 1;
second.ws.close();
setTimeout(() => process.exit(process.exitCode || 0), 300);
