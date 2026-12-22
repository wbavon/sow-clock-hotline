# Sow Clock Hotline

A Twilio **Conversation Relay** voice agent that answers a real phone call and turns ten years of real daily minimum temperatures into your last-frost date and a dated planting calendar.

Call the number, say a town — the agent looks up Open-Meteo's ERA5 archive, computes the median last spring frost and its 10th–90th percentile range, then gives you planting dates for 19 crops: start indoors, plant out, harvest from. It remembers the crops you say you will grow and tells you what is due in the next two weeks.

Track 1 — The Voice AI Agent (Twilio Voice AI Hackathon).

## How it works

```
Caller ──phone── Twilio Voice ──<ConversationRelay>── WebSocket (JSON) ──► src/server.js
                                                                              │
                                                         src/agent.js  ──────┤ tool calls
                                                         (LLM via OpenAI-      │
                                                          compatible API)      ▼
                                                                        src/frost.js
                                                         Open-Meteo geocoding + ERA5 archive
                                                         src/garden.js (frost maths, 19 crops)
```

- **Twilio Conversation Relay** does speech recognition, text-to-speech and turn-taking; the call arrives as JSON `setup` / `prompt` / `interrupt` messages on `/ws`, and we reply with `text` tokens.
- **Call resilience.** The TwiML sets `turnDetection="true"`, `interruptible="speech"`, `echoPromptFiltering="true"` (the agent does not answer its own voice) and `applicationReconnect="true"`. On reconnect Conversation Relay sends a `setup` with the same `sessionId` and `connectionType="reconnect"`; the server looks the session up by `sessionId`, so the place, frost analysis and plan are kept. A silence timer sends "Are you still there?" after 20 s of no caller speech (Conversation Relay sends no prompt when nobody talks).
- **`src/agent.js`** is a tool-using LLM (OpenAI-compatible chat completions — tested with DeepSeek V4.1 via TokenHub; works with any endpoint that takes the same shape). Five tools: `lookup_frost`, `planting_dates`, `add_to_plan`, `remove_from_plan`, `list_plan`. The system prompt forbids saying any date that did not come from a tool result.
- **`src/frost.js`** calls Open-Meteo geocoding and the ERA5 archive (ten complete years of daily `temperature_2m_min`), then hands the series to `src/garden.js`, the pure frost-date maths and crop catalog shared with the Sow Clock web page.
- Tool results are recorded on a per-call `CallSession`: the place, the frost analysis and the plan. No database.

## Files

| file | what |
| --- | --- |
| `src/server.js` | HTTP + WebSocket server, `/twiml` returns the `<Connect><ConversationRelay>` TwiML |
| `src/agent.js` | system prompt, tool definitions, `CallSession`, the tool loop |
| `src/frost.js` | Open-Meteo lookups, frost summary, crop-name matching, season year |
| `src/garden.js` | pure frost statistics and 19-crop catalog (from the Sow Clock web page) |
| `src/twiml.js` | the ConversationRelay TwiML (attributes and welcome greeting) |
| `src/signature.js` | optional X-Twilio-Signature verification |
| `src/outbound.js` | the `/call` "call me" trigger page (Twilio REST Calls API) |
| `src/simulate.js` | talk to the agent in a terminal, no Twilio needed |
| `scripts/ws-smoke.mjs` | sends Conversation Relay–shaped WebSocket messages and checks the replies |
| `scripts/reconnect-smoke.mjs` | reconnect with the same sessionId keeps the place |
| `scripts/silence-smoke.mjs` | the "are you still there?" timer fires |
| `tests/hotline.test.mjs` | unit tests (no network) |
| `docs/architecture.md`, `docs/architecture.svg` | architecture write-up and diagram |
| `docs/DEVPOST.md` | Devpost submission copy |
| `docs/TESTING.md` | what judges should try, by phone or by the hosted trigger |

## Run it locally

Requires Node 22+ (22.13 or newer) and an OpenAI-compatible LLM endpoint.

```bash
npm install
export LLM_API_KEY=sk-...          # required
export LLM_BASE_URL=https://tokenhub.baai.ac.cn/v1   # default; any OpenAI-compatible base URL works
export LLM_MODEL=deepseek-v4.1-flash                 # default
npm test                            # 7 unit tests
node src/simulate.js "I garden in Beijing" "I want to grow tomatoes"
npm start                           # serves http://localhost:8080
```

Expose it with a tunnel and point a Twilio number at it:

```bash
# 1. public HTTPS/WSS URL
ngrok http 8080
# 2. run with the host ngrok gave you so the TwiML points at the right socket
PUBLIC_HOST=abcd-1234.ngrok.app PORT=8080 npm start
# 3. Twilio Console → Phone numbers → your number → "A call comes in":
#    https://abcd-1234.ngrok.app/twiml   (HTTP POST)
```

`GET /healthz` returns `{"ok":true,"crops":19}`.

### Call me (outbound trigger)

Judges can also start a call from a web link instead of dialling: open `/call`, type a phone
number and press Call me. The server posts `To`/`From`/`Url` to Twilio's Calls API (HTTP Basic
with the account SID and auth token) and the same Conversation Relay TwiML answers. This needs
`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER` in the environment and the
`/twiml` URL must be reachable from Twilio (the tunnel host).

```bash
curl -s http://localhost:8080/call
```

### Environment

| variable | default | meaning |
| --- | --- | --- |
| `PORT` | 8080 | local HTTP port |
| `PUBLIC_HOST` | request `Host` header | host name used in the `wss://` URL inside the TwiML |
| `LLM_BASE_URL` | https://tokenhub.baai.ac.cn/v1 | OpenAI-compatible base URL |
| `LLM_MODEL` | deepseek-v4.1-flash | model id |
| `LLM_API_KEY` | `TOKENHUB_API_KEY` | API key |
| `TWILIO_ACCOUNT_SID` | — | needed only for the `/call` outbound trigger |
| `TWILIO_AUTH_TOKEN` | — | needed for `/call` and for X-Twilio-Signature checks |
| `TWILIO_FROM_NUMBER` | — | the Twilio number that places outbound calls |

## What the agent says

The system prompt tells the model to read dates naturally ("March twenty-sixth"), lead with the median and mention the 10th–90th percentile range, keep replies to two or three spoken sentences, and never invent a date. A sample run against the real archive:

> **Caller:** I garden in Beijing
> **Agent:** The median last spring frost in Beijing is March twenty-sixth, with most years falling between March twenty-second and April first. First autumn frost comes around November fourth, so you get about two hundred nineteen frost-free days. What do you want to grow?
> **Caller:** I want to grow tomatoes
> **Agent:** For tomatoes in Beijing, start the seed indoors between January twenty-ninth and February twelfth, then plant out between April second and April ninth, once the frost risk has passed. You can expect to harvest from about June first. Want me to put tomatoes on your plan?

## Fallback demo clip

`media/tw-demo-fallback.mp4` (109 s, 1280×800, no narration) is a captioned terminal simulation
of the same agent: four turns from `src/simulate.js` with the tool name and the model reply on
screen, plus the architecture diagram. It is **not** the final demo video — the rules require
footage of the live call and a Twilio phone number — but it lets a reviewer see the conversation
without dialling and is useful as a storyboard for the final recording.

## Limits

- A place with no Open-Meteo geocoding match is reported plainly; the prompt asks for a nearby larger town rather than guessing.
- Conversation Relay's own turn detection handles interruptions; we do not persist state across calls.
- The TwiML does not validate Twilio's `X-Twilio-Signature` yet (see Security below).

## Security notes

- No secrets are committed. `.env*` is ignored.
- Set `TWILIO_AUTH_TOKEN` and the `/ws` upgrade requires a valid `X-Twilio-Signature` header
  (HMAC-SHA1 over the URL plus sorted params, the same scheme as twilio-node). `src/signature.js`
  has the verifier and `tests/hotline.test.mjs` the tests. Without the variable the check is off
  so local development works.
- The /twiml endpoint is public by design; it only returns static TwiML.

## License

MIT — see [LICENSE](LICENSE).
