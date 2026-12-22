# Demo video script — Sow Clock Hotline (under 3 minutes)

Rule: the video must show the Project functioning, be public on YouTube, and < 3 minutes.
Judges want a live call in the first 10–15 seconds.

## Shot list (target 2:40)

| time | shot | what to say / show |
| --- | --- | --- |
| 0:00–0:15 | **Live call, no intro** — phone on speaker, dialing the Twilio number | Dial tone → "Hi, this is Sow Clock. Tell me the town you garden in…" Then: "I garden in Beijing." |
| 0:15–0:40 | same call, agent answers | "The median last spring frost in Beijing is March twenty-sixth, with most years between March twenty-second and April first. First autumn frost is around November fourth — about two hundred nineteen frost-free days. What do you want to grow?" |
| 0:40–1:10 | same call, crop dates | "I want to grow tomatoes." → "Start seed indoors January twenty-ninth to February twelfth, plant them out April second to ninth… harvest from June first." Then "add them to my plan" → "Tomatoes are on your plan." Ask "what's due in the next two weeks?" → "Nothing yet — seed starting opens January twenty-ninth." |
| 1:10–1:40 | screen: architecture.svg (or the repo README) | "Under the hood: Twilio Conversation Relay turns the call into JSON over WebSocket — setup, prompt, interrupt. Our Node server answers with text tokens. The agent is a tool-using LLM with five tools: lookup_frost, planting_dates, add_to_plan, remove_from_plan, list_plan." |
| 1:40–2:05 | screen: src/frost.js / garden.js | "Every date comes from a tool: Open-Meteo geocoding and ten years of daily minimum temperatures from ERA5, then pure frost maths — median last spring frost, 10th–90th percentile range, first autumn frost — the same maths as the Sow Clock web page. The prompt forbids a date that didn't come from a tool." |
| 2:05–2:25 | screen: repo page + README, terminal `npm test`, `node src/simulate.js` | "MIT licensed on GitHub. Eight unit tests and a WebSocket smoke test that speaks the Conversation Relay protocol — so you can try the whole conversation without dialing. Set TWILIO_AUTH_TOKEN and the socket verifies X-Twilio-Signature." |
| 2:25–2:40 | back to the phone / number card | "Sow Clock Hotline. One phone call, real frost history, and a planting calendar for your garden. Thanks." |

## Phone number card (on screen at start and end)

- Number: **TBD — fill in after buying the Twilio number**
- Repo: github.com/wbavon/sow-clock-hotline

## Notes

- Record the live call **first**, on speakerphone, from 0:00 — judges are told to look for a live
  call in the first 10–15 seconds. Keep the whole call continuous, cut dead air.
- Optional fallback if the call fails in recording: use the `simulate.js` terminal transcript,
  clearly labelled as a local simulation, and re-record the real call later.
- No third-party music or logos; phone screen and terminal only.
- Submit: Video demo link on Devpost + phone number used in the project.
