// Dry-run the hotline in a terminal: type what a caller would say and see the
// tool calls and the spoken reply. Uses the same CallSession as the WebSocket route.
//   node src/simulate.js "Beijing" "tomato" "What is due next week?"
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { pathToFileURL } from "node:url";
import { CallSession, respond } from "./agent.js";

export async function runLines(session, lines, options = {}) {
  const out = [];
  for (const line of lines) {
    const { reply, toolLog } = await respond(session, line, options);
    out.push({ said: line, tools: toolLog.map((t) => t.name), reply });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const session = new CallSession();
  const lines = process.argv.slice(2);
  if (lines.length) {
    const results = await runLines(session, lines);
    for (const r of results) console.log("CALLER:", r.said, "\nTOOLS:", r.tools.join(", ") || "-", "\nAGENT:", r.reply, "\n");
    process.exit(0);
  }
  const rl = createInterface({ input, output });
  console.log("Type what the caller says (Ctrl-D to end):");
  for (;;) {
    const line = await rl.question("CALLER: ");
    if (!line.trim()) break;
    const { reply, toolLog } = await respond(session, line);
    console.log("TOOLS:", toolLog.map((t) => t.name).join(", ") || "-");
    console.log("AGENT:", reply);
  }
  rl.close();
}
