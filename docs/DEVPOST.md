# Devpost submission copy — Twilio Voice AI Hackathon

## Project name

Sow Clock Hotline

## Tagline

Call a number, say your town: get your last frost date and planting calendar from ten years of real weather — by voice.

## Track

Track 1 — The Voice AI Agent

## Links

- Code: https://github.com/wbavon/sow-clock-hotline (MIT)
- Architecture: https://github.com/wbavon/sow-clock-hotline/blob/main/docs/architecture.md
- Architecture diagram: https://github.com/wbavon/sow-clock-hotline/blob/main/docs/architecture.svg
- Sow Clock web page (same frost maths): https://wbavon.github.io/sow-clock/

## Inspiration

Every seed packet says "after last frost", but nobody tells you what the last frost date is for
your street, or how much it moves from year to year. The people who most need that answer are
not at a laptop — they are in the garden with dirty hands. A phone call is the natural interface.
Sow Clock Hotline answers that call.

## What it does

Call the Twilio number and say a town. The agent looks up Open-Meteo's ERA5 archive, pulls ten
complete years of daily minimum temperature, works out the median last spring frost and its
10th–90th percentile range, the first autumn frost and the frost-free days — then tells you,
out loud, what to plant when for 19 crops: start indoors, plant out or direct sow, harvest
from. Ask "I want to grow tomatoes" and it reads the dated steps; say "add them to my plan" and
it remembers; ask "what is due in the next two weeks?" and it checks the calendar. It is a
conversation, so it can be interrupted and can ask for a nearby town if your village is not in
the geocoder.

## How it uses Twilio

A Twilio phone number's voice webhook returns TwiML with
`<Connect><ConversationRelay url="wss://…/ws" language="en-US" ttsProvider="google"
voice="en-US-Journey-O" transcriptionProvider="google" speechModel="long"
interruptible="speech" turnDetection="true"/></Connect>`.
Conversation Relay does speech recognition, text-to-speech, turn-taking and interruption
handling; our Node server receives `setup` / `prompt` / `interrupt` JSON messages over the
WebSocket and replies with `text` tokens. Turn detection and `interruptible="speech"` are
what make it feel like a call rather than an IVR. `X-Twilio-Signature` validation is available
by setting `TWILIO_AUTH_TOKEN`.

## How we built it

Node 22 + `ws`, no framework and no Twilio SDK. `src/server.js` is the HTTP server (/twiml,
/healthz) and the WebSocket route. `src/agent.js` runs a per-call `CallSession` and an
OpenAI-compatible function-calling loop with five tools: `lookup_frost`, `planting_dates`,
`add_to_plan`, `remove_from_plan`, `list_plan`. `src/frost.js` calls Open-Meteo; `src/garden.js`
is the pure frost statistics and 19-crop catalog shared with the Sow Clock web page. The system
prompt forbids saying any date that did not come from a tool result. There is also a phone-less
`src/simulate.js` and a WebSocket smoke test that speaks the Conversation Relay protocol so the
whole conversation can be exercised without a Twilio number.

## Challenges

- Grounding: an LLM will happily invent "April 15" — so the prompt and the tools are built so a
  date only exists if `analyseFrost` computed it from the archive. `planting_dates` refuses to
  answer until `lookup_frost` has run.
- Voice length: replies are forced into two or three spoken sentences, with dates said
  naturally ("March twenty-sixth"), because everything is converted to speech.
- Frost is not one date: reporting the 10th–90th percentile range rather than just the median
  is the honest answer, and the agent always says both.

## What we learned

Conversation Relay removes the hard parts of a phone agent (streaming text back as speech,
who speaks next, barge-in) and leaves a clean JSON conversation. With a small, well-described set
of tools a general LLM can hold a useful gardening call; the constraint that every number must
come from a tool is what makes the call trustworthy.

## What's next

More crops; a per-crop frost-date override; SMS follow-up with the calendar; remembering a
caller's plan between calls.

## Testing access (for judges)

- Dial the Twilio number: **TBD — fill in after buying it**
- Or open the hosted **Call me** page (https://<tunnel>/call): type a number and Twilio places the
  outbound call with the same Conversation Relay agent. No login required.
- Code: https://github.com/wbavon/sow-clock-hotline (MIT)

## Built with

twilio, conversation-relay, node.js, javascript, open-meteo, era5, websockets, llm, deepseek
