// Unit tests that need no network: crop matching, tool results, and the
// expression of the frost maths the hotline shares with Sow Clock.
import test from "node:test";
import assert from "node:assert/strict";
import { matchCrop, seasonYear, frostSummary } from "../src/frost.js";
import { CallSession, CROP_NAMES, TOOL_DEFS, SYSTEM_PROMPT } from "../src/agent.js";
import { analyseFrost, scheduleFor, findCrop } from "../src/garden.js";

test("the system prompt names every crop the hotline knows", () => {
  for (const name of CROP_NAMES.split(", ")) assert.ok(SYSTEM_PROMPT.includes(name), name);
  assert.equal(TOOL_DEFS.length, 5);
  assert.deepEqual(TOOL_DEFS.map((t) => t.function.name), ["lookup_frost", "planting_dates", "add_to_plan", "remove_from_plan", "list_plan"]);
});

test("matchCrop understands plurals and ids", () => {
  assert.equal(matchCrop("tomatoes").id, "tomato");
  assert.equal(matchCrop("Tomato").id, "tomato");
  assert.equal(matchCrop("sweet corn").id, "sweet-corn");
  assert.equal(matchCrop("carrots").id, "carrot");
  assert.equal(matchCrop("unicorns"), null);
  assert.equal(matchCrop(""), null);
});

test("a synthetic ten-year series gives a median last frost and a range", () => {
  const dates = []; const tmin = [];
  for (let y = 2015; y <= 2024; y += 1) {
    for (let m = 1; m <= 12; m += 1) {
      for (let d = 1; d <= 28; d += 1) {
        const iso = y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
        dates.push(iso);
        // one frost near the end of March, a first one in November
        const frost = (m === 3 && d === 28) || (m === 11 && d === 15);
        tmin.push(frost ? -1 : 10);
      }
    }
  }
  const a = analyseFrost(dates, tmin, 39.9);
  assert.equal(a.lastFrost.median.text, "Mar 28");
  assert.equal(a.lastFrost.p10.text, "Mar 28");
  assert.equal(a.firstFrost.median.text, "Nov 15");
  assert.equal(a.lastFrost.years, 10);
  assert.ok(a.frostFreeDays.median > 200);
});

test("planting dates hang off the median frost date", () => {
  const a = analyseFrost(["2020-03-28", "2020-11-15"], [-1, -1], 39.9);
  const crop = findCrop("tomato");
  const s = scheduleFor(crop, a.lastFrost, 2027);
  assert.equal(s.steps[0].step, "Start indoors");
  assert.equal(s.steps[0].from, "2027-02-01");
  assert.equal(s.steps.at(-1).step, "Harvest from");
});

test("seasonYear rolls to next year after the median frost has passed", () => {
  const a = { lastFrost: { median: { month: 3, day: 26 } } };
  assert.equal(seasonYear(a, new Date(2026, 11, 21)), 2027);
  assert.equal(seasonYear(a, new Date(2027, 0, 10)), 2027);
});

test("tools refuse planting dates before a place is looked up", async () => {
  const session = new CallSession(new Date(2026, 11, 21));
  const res = await session.runTool("planting_dates", { crop: "tomato" });
  assert.equal(res.ok, false);
  assert.match(res.error, /No place/);
});

test("add, list and remove work on the session plan", async () => {
  const session = new CallSession(new Date(2026, 11, 21));
  // Drive the plan without calling the network: give the session a place and frost.
  session.place = { name: "Beijing" };
  session.analysis = { lastFrost: { median: { month: 3, day: 26, text: "Mar 26" } }, firstFrost: {}, frostFreeDays: null };
  await session.runTool("add_to_plan", { crop: "tomato" });
  const listed = await session.runTool("list_plan", {});
  assert.equal(listed.ok, true);
  assert.equal(listed.plan.length, 1);
  assert.equal(listed.plan[0].crop, "Tomato");
  await session.runTool("remove_from_plan", { crop: "tomatoes" });
  const after = await session.runTool("list_plan", {});
  assert.equal(after.plan.length, 0);
});

import { expectedSignature, validSignature, signingInput } from "../src/signature.js";

test("Twilio signature signs url plus sorted params", () => {
  assert.equal(signingInput("https://example.com/twiml", { b: "2", a: "1" }), "https://example.com/twiml" + "a1b2");
  const sig = expectedSignature("token", "https://example.com/twiml", { a: "1" });
  assert.equal(validSignature("token", sig, "https://example.com/twiml", { a: "1" }), true);
  assert.equal(validSignature("token", sig, "https://example.com/twiml", { a: "2" }), false);
  assert.equal(validSignature("", sig, "https://example.com/twiml", { a: "1" }), false);
  assert.equal(validSignature("token", "bogus", "https://example.com/twiml", { a: "1" }), false);
});

import { normalizePhone, placeCall, callPage, parseForm } from "../src/outbound.js";

test("normalizePhone accepts international formats and rejects junk", () => {
  assert.equal(normalizePhone("+1 555 123 4567"), "+15551234567");
  assert.equal(normalizePhone("+86 138 1106 1162"), "+8613811061162");
  assert.equal(normalizePhone("12345"), null);
  assert.equal(normalizePhone("call me"), null);
  assert.equal(normalizePhone(""), null);
});

test("placeCall posts To/From/Url to the Calls endpoint and parses the SID", async () => {
  let seen = null;
  const fakeFetch = async (url, init) => { seen = { url, init }; return { ok: true, status: 201, async json() { return { sid: "CA123", status: "queued" }; } }; };
  const r = await placeCall({ to: "+15551234567", from: "+15557654321", url: "https://x/twiml", accountSid: "ACabc", authToken: "tok", fetchImpl: fakeFetch });
  assert.equal(r.ok, true); assert.equal(r.sid, "CA123");
  assert.match(seen.url, /Accounts\/ACabc\/Calls\.json$/);
  assert.equal(seen.init.method, "POST");
  assert.equal(seen.init.body.get("To"), "+15551234567");
  assert.equal(seen.init.body.get("From"), "+15557654321");
  assert.equal(seen.init.body.get("Url"), "https://x/twiml");
  assert.equal(seen.init.headers.Authorization, "Basic " + Buffer.from("ACabc:tok").toString("base64"));
});

test("placeCall reports missing credentials and API errors", async () => {
  const a = await placeCall({ to: "+15551234567", from: "+15557654321", url: "https://x/twiml" });
  assert.equal(a.ok, false); assert.match(a.error, /credentials/);
  const fakeFetch = async () => ({ ok: false, status: 400, async json() { return { message: "bad number", code: 21211 }; } });
  const b = await placeCall({ to: "+15551234567", from: "+15557654321", url: "https://x/twiml", accountSid: "AC", authToken: "t", fetchImpl: fakeFetch });
  assert.equal(b.ok, false); assert.match(b.error, /bad number/);
});

test("callPage escapes input and form parsing reads the 'to' field", () => {
  const html = callPage({ error: "<b>bad</b>", defaults: { to: '"><script>' } });
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;b&gt;"));
  assert.deepEqual(parseForm("to=%2B15551234567&x=1"), { to: "+15551234567", x: "1" });
});

import { twimlFor, WELCOME } from "../src/twiml.js";

test("the TwiML wires Conversation Relay with reconnect, echo filtering and turn detection", () => {
  const xml = twimlFor("abc.example");
  assert.match(xml, /<Connect>/);
  assert.match(xml, /<ConversationRelay url="wss:\/\/abc\.example\/ws"/);
  assert.match(xml, /welcomeGreeting="Hi, this is Sow Clock/);
  assert.match(xml, /language="en-US"/);
  assert.match(xml, /ttsProvider="google" voice="en-US-Journey-O"/);
  assert.match(xml, /transcriptionProvider="google" speechModel="long"/);
  assert.match(xml, /turnDetection="true"/);
  assert.match(xml, /applicationReconnect="true"/);
  assert.match(xml, /echoPromptFiltering="true"/);
  assert.match(xml, /interruptible="speech"/);
  assert.ok(WELCOME.includes("last frost"));
  // No unsafe interpolation: a quote in the greeting would be escaped.
  assert.ok(!xml.includes('""'));
});
