// The TwiML that turns an incoming Twilio call into a Conversation Relay session.
export const WELCOME = "Hi, this is Sow Clock. Tell me the town you garden in, and I will tell you your last frost date and what to plant when.";

export function twimlFor(host) {
  const ws = "wss://" + host + "/ws";
  return '<?xml version="1.0" encoding="UTF-8"?>' +
    "<Response><Connect><ConversationRelay url=\"" + ws + "\" welcomeGreeting=\"" + WELCOME.replace(/"/g, "&quot;") + "\" " +
    'language="en-US" ttsProvider="google" voice="en-US-Journey-O" transcriptionProvider="google" speechModel="long" ' +
    'interruptible="speech" turnDetection="true" applicationReconnect="true" echoPromptFiltering="true" /></Connect></Response>';
}
