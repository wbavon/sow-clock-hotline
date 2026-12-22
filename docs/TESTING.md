# Testing instructions (for judges)

Two ways to talk to Sow Clock Hotline.

## 1. Dial the Twilio number

**Number: TBD — fill in after buying the Twilio number**

Call it from any phone. The agent answers: "Hi, this is Sow Clock. Tell me the town you garden in…"
Say a town (e.g. "Beijing"), then a crop ("I want to grow tomatoes"), then "add them to my plan",
then "what is due in the next two weeks?".

## 2. Hosted outbound trigger — "Call me"

Open **https://<tunnel-host>/call**, type your phone number in international format and press
**Call me**. Twilio places the call with the same Conversation Relay agent. No login is needed.
The number is requested in the Devpost submission's testing-access field.

(If the tunnel host has changed, the current one is in the submission text.)

## What to try

| say | what the agent should do |
| --- | --- |
| "I garden in Beijing" | calls `lookup_frost` → median last spring frost March 26, range Mar 22 – Apr 1, first autumn frost Nov 4, 219 frost-free days (from 10 years of ERA5) |
| "I want to grow tomatoes" | calls `planting_dates` → start indoors Jan 29 – Feb 12, plant out Apr 2 – Apr 9, harvest from Jun 1 |
| "add them to my plan" | calls `add_to_plan` |
| "what is due in the next two weeks?" | calls `list_plan` → "Nothing is due… seed starting opens January twenty-ninth" |
| "I garden in Zzyzxville" | `lookup_frost` fails → says it can't find it and asks for a nearby larger town (does not invent dates) |

## Without a phone

```bash
npm install
LLM_API_KEY=... node src/simulate.js "I garden in Beijing" "I want to grow tomatoes"
node scripts/ws-smoke.mjs <port>   # speaks the Conversation Relay WebSocket protocol
```

`docs/simulated-call-transcript.txt` is a real transcript from `src/simulate.js`.
