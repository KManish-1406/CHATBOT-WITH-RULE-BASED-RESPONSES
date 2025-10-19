/*  Rule-Based Chatbot
    - Simple pattern matching with regex/keywords
    - Small DSL for rules
    - Commands: help, clear, export
    - Extras: typing indicator, timestamps, localStorage history
*/

const els = {
  chat: document.getElementById("chat"),
  input: document.getElementById("input"),
  form: document.getElementById("composer"),
  clear: document.getElementById("clearBtn"),
  tpl: document.getElementById("msgTemplate"),
};

const STORAGE_KEY = "rulebot.history.v1";

// ---------- Utilities ----------
const now = () => new Date();
const time = (d = now()) =>
  d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function createMessageEl(role, text) {
  const clone = els.tpl.content.firstElementChild.cloneNode(true);
  clone.classList.add(role);
  clone.querySelector(".bubble").innerHTML = text;
  clone.querySelector(".timestamp").textContent = time();
  return clone;
}

function addMessage(role, text, { persist = true } = {}) {
  const el = createMessageEl(role, text);
  els.chat.appendChild(el);
  els.chat.scrollTop = els.chat.scrollHeight;
  if (persist) saveHistory(role, text);
  return el;
}

function addTyping() {
  const dots = `<span class="typing"><span></span><span></span><span></span></span>`;
  return addMessage("bot", dots, { persist: false });
}

// ---------- Persistence ----------
function loadHistory() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}
function saveHistory(role, text) {
  const history = loadHistory();
  history.push({ role, text, at: Date.now() });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}
function renderHistory() {
  const history = loadHistory();
  if (history.length === 0) {
    greet();
    return;
  }
  for (const m of history) addMessage(m.role, m.text, { persist: false });
}

// ---------- Rule Engine ----------
/*
  Each rule:
    - pattern: RegExp OR function(text) => boolean
    - reply: string OR function(ctx) => string
    - flags: { stop: true }  // stop after first match when true
*/
const RULES = [
  // Commands
  {
    pattern: /^help$|^commands?$|^what can you do\??$/i,
    reply: () => helpText(),
    stop: true,
  },
  {
    pattern: /^clear$/i,
    reply: () => {
      localStorage.removeItem(STORAGE_KEY);
      return "Cleared your chat history locally. (The page won’t refresh automatically.)";
    },
    stop: true,
  },
  {
    pattern: /^export$/i,
    reply: () => {
      const data = loadHistory();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      return `Conversation JSON ready: <a download="rulebot-history.json" href="${url}">Download</a>`;
    },
    stop: true,
  },

  // Greetings
  {
    pattern: /\b(hi|hello|hey|namaste|hola)\b/i,
    reply: () =>
      pick([
        "Hey! 👋 I’m RuleBot. Type <code>help</code> to see what I understand.",
        "Hello! Need anything? Try asking for <i>time</i>, <i>date</i>, <i>weather</i>, or type <code>help</code>.",
      ]),
    stop: true,
  },

  // Farewell
  {
    pattern: /(good\s*bye|bye|see you|cya|tata)/i,
    reply: () => pick(["See you! 👋", "Bye! Have a great day."]),
    stop: true,
  },

  // Time & Date
  {
    pattern: /(what'?s|\bshow\b).*(time)\b|\btime\b\?*$/i,
    reply: () => `It’s <b>${time()}</b> right now.`,
    stop: true,
  },
  {
    pattern: /(what'?s|\bshow\b).*(date)\b|\bdate\b\?*$/i,
    reply: () =>
      `Today is <b>${new Date().toLocaleDateString([], {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      })}</b>.`,
    stop: true,
  },

  // Weather (fake demo – rule-based)
  {
    pattern: /(weather|temperature|climate)/i,
    reply: (ctx) => {
      const city = extractCity(ctx.text) || "your area";
      return `I’m a simple rule bot, so I don’t fetch live data. But I can reply like: “It’s usually sunny in <b>${escapeHTML(
        city
      )}</b> this time of year! ☀️”`;
    },
    stop: true,
  },

  // Name
  {
    pattern: /my name is ([a-z ]+)/i,
    reply: (ctx) => {
      const name = ctx.text.match(/my name is ([a-z ]+)/i)[1].trim();
      localStorage.setItem("rulebot.name", name);
      return `Nice to meet you, <b>${escapeHTML(name)}</b>!`;
    },
    stop: true,
  },
  {
    pattern: /what('?s| is) my name\??/i,
    reply: () => {
      const n = localStorage.getItem("rulebot.name");
      return n ? `You told me your name is <b>${escapeHTML(n)}</b>.`
               : "You haven’t told me yet. Say: <code>my name is Alice</code>.";
    },
    stop: true,
  },

  // FAQs / Small talk
  { pattern: /who are you|what are you/i, reply: "I’m a tiny rule-based chatbot built with HTML/CSS/JS." },
  { pattern: /who (built|made) you/i, reply: "You did! (For your internship task 😉)" },
  { pattern: /how are you/i, reply: pick(["Doing great!", "All good and ready to help."]) },

  // Calculations (very basic)
  {
    pattern: /^\s*(\d+)\s*([+\-*/])\s*(\d+)\s*$/,
    reply: (ctx) => {
      const m = ctx.text.match(/^\s*(\d+)\s*([+\-*/])\s*(\d+)\s*$/);
      const a = Number(m[1]), op = m[2], b = Number(m[3]);
      let res = 0;
      switch (op) {
        case "+": res = a + b; break;
        case "-": res = a - b; break;
        case "*": res = a * b; break;
        case "/": res = b === 0 ? "∞ (division by zero!)" : a / b; break;
      }
      return `Result: <b>${res}</b>`;
    },
    stop: true,
  },

  // Fallback
  {
    pattern: () => true,
    reply:
      "I didn’t catch that. Type <code>help</code> to see examples I understand.",
  },
];

// helper picks
function pick(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function extractCity(text){
  const m = text.match(/\b(in|at|for)\s+([a-z ]{2,})$/i);
  return m ? m[2].trim() : null;
}
function escapeHTML(s){
  return s.replace(/[&<>"]/g, (c)=>({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));
}
function helpText(){
  return [
    "<b>Commands</b>:",
    "• <code>help</code> – show this help",
    "• <code>clear</code> – clear chat history",
    "• <code>export</code> – download conversation JSON",
    "",
    "<b>Examples</b>:",
    "• hi / hello",
    "• what is the <i>time</i> / <i>date</i>",
    "• weather in Hyderabad",
    "• my name is Priya",
    "• what's my name?",
    "• 12 + 7",
  ].join("\n");
}

// ---------- Matcher ----------
function respondTo(text){
  const ctx = { text, when: now() };
  for(const rule of RULES){
    const ok = typeof rule.pattern === "function"
      ? rule.pattern(ctx.text, ctx)
      : rule.pattern.test(ctx.text);
    if(!ok) continue;

    let answer = typeof rule.reply === "function" ? rule.reply(ctx) : rule.reply;
    if(!answer) answer = "…";

    return answer;
  }
  return "I’m confused. (This should never happen 😀)";
}

// ---------- UI Actions ----------
function greet(){
  addMessage("bot", "Hi! I’m <b>RuleBot</b>. I respond using simple rules.\nType <code>help</code> to see what I can do.");
}

els.form.addEventListener("submit", (e)=>{
  e.preventDefault();
  const text = els.input.value.trim();
  if (!text) return;

  addMessage("user", escapeHTML(text));
  els.input.value = "";

  const typing = addTyping();
  setTimeout(()=>{
    typing.remove();
    const reply = respondTo(text);
    addMessage("bot", reply);
  }, Math.min(1200, Math.max(400, text.length * 25)));
});

els.clear.addEventListener("click", ()=>{
  localStorage.removeItem(STORAGE_KEY);
  els.chat.innerHTML = "";
  greet();
});

// On load
renderHistory();
