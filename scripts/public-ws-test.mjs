import WebSocket from "ws";
const url = "wss://acd85ef895d2905a-43-224-233-218.serveousercontent.com/ws";
const ws = new WebSocket(url);
ws.on("open", () => { console.log("OPEN"); ws.send(JSON.stringify({type:"setup", callSid:"CApublic1", from:"+1555", to:"+1555"})); setTimeout(()=>ws.send(JSON.stringify({type:"prompt", voicePrompt:"I garden in Beijing", last:true})), 500); });
ws.on("message", (d) => { const m = JSON.parse(String(d)); console.log("MSG", JSON.stringify(m).slice(0,300)); if (m.type==="text" && m.last) { ws.close(); process.exit(0); } });
ws.on("error", (e) => { console.log("ERR", e.message); process.exit(1); });
ws.on("close", (c) => { console.log("CLOSE", c); process.exit(0); });
setTimeout(()=>{console.log("TIMEOUT"); process.exit(1)}, 90000);
