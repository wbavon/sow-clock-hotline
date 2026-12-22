# Architecture

```
                     PSTN / mobile phone
                             │  dials a Twilio number
                             ▼
                  ┌──────────────────────┐
                  │     Twilio Voice     │
                  │  (phone number +     │
                  │   voice webhook)     │
                  └──────────┬───────────┘
                             │  POST https://<tunnel>/twiml
                             ▼
               ┌─────────────────────────────┐
               │       src/server.js         │
               │  /twiml → <Connect>          │
               │     <ConversationRelay …>   │
               │  /ws   ← JSON messages      │
               │  /healthz                   │
               └───────┬───────────┬─────────┘
                       │ WS JSON   │
       setup / prompt  │           │ text tokens (speak this)
       / interrupt     ▼           ▲
               ┌─────────────────────────────┐
               │        src/agent.js         │
               │  CallSession (per call)      │
               │  history · place · analysis  │
               │  plan                        │
               │  LLM tool loop (OpenAI-      │
               │   compatible chat.completions│
               │   function calling)          │
               └───────────────┬─────────────┘
                               │ 5 tools
     lookup_frost · planting_dates · add_to_plan · remove_from_plan · list_plan
                               │
                               ▼
               ┌─────────────────────────────┐
               │        src/frost.js         │
               │  Open-Meteo geocoding API   │
               │  ERA5 archive: 10 years of  │
               │  daily temperature_2m_min   │
               └───────────────┬─────────────┘
                               │ arrays
                               ▼
               ┌─────────────────────────────┐
               │        src/garden.js        │
               │  analyseFrost → median last │
               │  frost, p10–p90, first      │
               │  autumn frost, frost-free   │
               │  days · 19-crop catalog ·   │
               │  scheduleFor → dated steps  │
               └─────────────────────────────┘
```

See also [architecture.svg](architecture.svg).

## One call, step by step

1. Caller dials the Twilio number. Twilio fetches `POST /twiml` and gets
   `<Connect><ConversationRelay url="wss://…/ws" welcomeGreeting="Hi, this is Sow Clock…">
   language="en-US" ttsProvider="google" voice="en-US-Journey-O" transcriptionProvider="google"
   speechModel="long" interruptible="speech" turnDetection="true" /></Connect>`.
2. Twilio opens the WebSocket and sends `{"type":"setup", "callSid":…}`; the server creates a `CallSession`.
3. The caller speaks. Conversation Relay runs speech recognition and sends
   `{"type":"prompt", "voicePrompt":"I garden in Beijing", "last":true}`.
4. `respond(session, text)` calls the LLM with the system prompt + history + the 5 tool definitions.
   - The model calls `lookup_frost({"place":"Beijing"})`.
   - `frost.js` asks Open-Meteo's geocoding endpoint, takes the first match, pulls ten complete years
     (ERA5, daily `temperature_2m_min`), and hands the series to `garden.js:analyseFrost`.
   - The tool result goes back to the model as a `role:"tool"` message. The model speaks the summary.
5. The server sends `{"type":"text","token":"The median last spring frost in Beijing is…","last":true}`
   and Conversation Relay speaks it. Further prompts call `planting_dates`, `add_to_plan` …
6. If the caller interrupts, Conversation Relay sends `{"type":"interrupt"}`; the model's next turn
   starts from the updated history rather than a canned reply.

## Design notes

- **Grounded by construction.** The system prompt forbids stating any date that did not come from a
  tool result; every number is produced by `analyseFrost`/`scheduleFor` from the actual archive
  response, never by the model. `planting_dates` refuses to answer before `lookup_frost` has run.
- **Stateless server.** One in-memory `CallSession` per `callSid`; nothing is written to disk. Any
  instance can serve any call.
- **No Twilio SDK dependency.** The TwiML is a string and the WebSocket server is `ws`; the only
  runtime dependencies are `ws` (WebSocket) and Node's built-in `fetch`.
- **Model-agnostic.** `LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY` select any OpenAI-compatible
  chat-completions endpoint (tested with DeepSeek V4.1 via TokenHub).
- **Signature checking is optional and off by default in local development.** Set
  `TWILIO_AUTH_TOKEN` and the `/ws` upgrade requires a valid `X-Twilio-Signature`
  (`src/signature.js`, same HMAC-SHA1 scheme as twilio-node).
- **Reused from Sow Clock.** `garden.js` is the same pure frost maths and crop catalog that powers
  the Sow Clock web page (Open Agentic Web Challenge entry), so the phone agent and the page
  agree to the day.
