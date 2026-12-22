// The conversation brain: a tool-using LLM (OpenAI-compatible chat completions,
// e.g. DeepSeek via TokenHub or OpenAI) plus the frost/planting tools it can call.
import { cropCatalog, findCrop, scheduleFor } from "./garden.js";
import { searchPlaces, loadClimate, seasonYear, matchCrop, frostSummary } from "./frost.js";

export const CROPS = cropCatalog();
export const CROP_NAMES = CROPS.map((c) => c.name).join(", ");

export const SYSTEM_PROMPT = [
  "You are Sow Clock, a phone hotline that turns real frost history into planting dates. You are talking to a caller over a live Twilio phone call. Your voice is converted to speech, so write for speaking: short sentences, no lists, no markdown, no emoji, no URLs.",
  "",
  "Rules:",
  "1. Every date and number you say must come from a tool result in this conversation. Never guess a frost date or a planting date. If you have not looked up the caller's place yet, ask for their town or city and call lookup_frost.",
  "2. Read dates naturally: say March twenty-sixth, not 2026-03-26. Say the median first and mention the range: The median last spring frost in Beijing is March twenty-sixth, with most years falling between March twenty-second and April first.",
  "3. After a place lookup, tell the caller the last frost date and range, then ask what they want to grow.",
  "4. Use planting_dates for a crop the caller names. Give the first two or three steps in one or two sentences. Use add_to_plan when they say they will plant it or ask you to remember it; use list_plan to see what is on their plan and what is due in the next two weeks; use remove_from_plan when they drop something.",
  "5. Keep replies to two or three sentences. If the caller interrupts, stop and listen.",
  "6. If a tool fails or a place is not found, say so plainly and ask them to try a nearby larger town. Do not invent results.",
  "7. If the caller only wants to chat, answer briefly and steer back to frost dates and planting.",
  "",
  "Crops you know: " + CROP_NAMES + ".",
].join("\\n");

export const TOOL_DEFS = [
  { type: "function", function: { name: "lookup_frost", description: "Look up a place by name, fetch ten years of daily minimum temperature from Open-Meteo and compute its median last spring frost, the 10th-90th percentile range, first autumn frost and frost-free days.", parameters: { type: "object", properties: { place: { type: "string", description: "Town or city name, e.g. Beijing or Concord, Massachusetts" } }, required: ["place"] } } },
  { type: "function", function: { name: "planting_dates", description: "Give the planting calendar for one crop anchored on the last frost date of the place already looked up. Returns dated steps: start indoors, plant out or direct sow, harvest from.", parameters: { type: "object", properties: { crop: { type: "string", description: "Crop name, e.g. tomato, pepper, carrot, basil" } }, required: ["crop"] } } },
  { type: "function", function: { name: "add_to_plan", description: "Remember that the caller plans to grow this crop.", parameters: { type: "object", properties: { crop: { type: "string" }, variety: { type: "string" } }, required: ["crop"] } } },
  { type: "function", function: { name: "remove_from_plan", description: "Drop a crop from the caller's plan.", parameters: { type: "object", properties: { crop: { type: "string" } }, required: ["crop"] } } },
  { type: "function", function: { name: "list_plan", description: "List the crops on the caller's plan and the planting steps that fall in the next fourteen days.", parameters: { type: "object", properties: {} } } },
];

/** One phone call's state: history, looked-up place, frost analysis and the plan. */
export class CallSession {
  constructor(now = new Date()) {
    this.now = now;
    this.history = [];
    this.place = null;
    this.analysis = null;
    this.plan = [];
  }

  /** Run one tool call and return its JSON-able result. Never throws: errors become data. */
  async runTool(name, args) {
    try {
      if (name === "lookup_frost") {
        const results = await searchPlaces(args.place);
        const top = results[0];
        const analysis = await loadClimate(top, this.now);
        this.place = top;
        this.analysis = analysis;
        return { ok: true, chosen: frostSummary(top, analysis), alternates: results.slice(1).map((p) => p.name + (p.admin ? ", " + p.admin : "") + (p.country ? ", " + p.country : "")), today: this.now.toDateString() };
      }
      if (name === "planting_dates") {
        if (!this.analysis) return { ok: false, error: "No place looked up yet. Ask the caller for their town and call lookup_frost first." };
        const crop = matchCrop(args.crop);
        if (!crop) return { ok: false, error: "Unknown crop. Known crops: " + CROP_NAMES };
        const year = seasonYear(this.analysis, this.now);
        const sched = scheduleFor(findCrop(crop.id), this.analysis.lastFrost, year);
        return { ok: true, crop: crop.name, place: this.place.name, year, lastFrostMedian: this.analysis.lastFrost.median.text, steps: sched.steps.map((s) => ({ step: s.step, dates: s.text, from: s.from, to: s.to })) };
      }
      if (name === "add_to_plan") {
        const crop = matchCrop(args.crop);
        if (!crop) return { ok: false, error: "Unknown crop. Known crops: " + CROP_NAMES };
        if (!this.plan.some((p) => p.cropId === crop.id)) this.plan.push({ cropId: crop.id, variety: args.variety || "" });
        return { ok: true, plan: this.plan.map((p) => p.cropId) };
      }
      if (name === "remove_from_plan") {
        const crop = matchCrop(args.crop);
        this.plan = this.plan.filter((p) => !crop || p.cropId !== crop.id);
        return { ok: true, plan: this.plan.map((p) => p.cropId) };
      }
      if (name === "list_plan") {
        if (!this.analysis) return { ok: true, plan: [], note: "No place looked up yet, so there are no dated steps." };
        const year = seasonYear(this.analysis, this.now);
        const from = new Date(this.now.getFullYear(), this.now.getMonth(), this.now.getDate());
        const to = new Date(from.getTime() + 14 * 86400000);
        const due = [];
        const items = this.plan.map((p) => {
          const crop = findCrop(p.cropId);
          const steps = scheduleFor(crop, this.analysis.lastFrost, year).steps;
          for (const s of steps) if (new Date(s.from) <= to && new Date(s.to) >= from) due.push({ crop: crop.name, step: s.step, dates: s.text });
          return { crop: crop.name, variety: p.variety || "", steps: steps.map((s) => ({ step: s.step, dates: s.text })) };
        });
        return { ok: true, place: this.place.name, year, plan: items, dueNextTwoWeeks: due };
      }
      return { ok: false, error: "Unknown tool: " + name };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err) };
    }
  }
}

/** Call the LLM once and return the assistant message (may include tool_calls). */
export async function chat(messages, { baseUrl, apiKey, model, signal } = {}) {
  const url = (baseUrl || process.env.LLM_BASE_URL || "https://tokenhub.baai.ac.cn/v1").replace(/\/$/, "") + "/chat/completions";
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + (apiKey || process.env.LLM_API_KEY || process.env.TOKENHUB_API_KEY || "") },
    body: JSON.stringify({ model: model || process.env.LLM_MODEL || "deepseek-v4.1-flash", messages, tools: TOOL_DEFS, tool_choice: "auto", temperature: 0.3, max_tokens: 400 }),
    signal,
  });
  if (!res.ok) throw new Error("LLM answered " + res.status + ": " + (await res.text()).slice(0, 300));
  const data = await res.json();
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  if (!msg) throw new Error("LLM returned no message.");
  return msg;
}

/**
 * One caller utterance -> one spoken reply. Loops through tool calls until the
 * model produces a final answer. Returns the reply text and a short tool log.
 */
export async function respond(session, text, options = {}) {
  const { maxSteps = 6 } = options;
  session.history.push({ role: "user", content: text });
  const toolLog = [];
  for (let step = 0; step < maxSteps; step += 1) {
    const messages = [{ role: "system", content: SYSTEM_PROMPT }, ...session.history];
    const msg = await chat(messages, options);
    session.history.push({ role: "assistant", content: msg.content || "", ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}) });
    if (!msg.tool_calls || !msg.tool_calls.length) {
      const reply = (msg.content || "").trim();
      return { reply, toolLog };
    }
    for (const call of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(call.function.arguments || "{}"); } catch {}
      const result = await session.runTool(call.function.name, args);
      toolLog.push({ name: call.function.name, args, ok: result.ok !== false });
      session.history.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return { reply: "Sorry, I got stuck looking that up. Could you say the town again?", toolLog };
}
