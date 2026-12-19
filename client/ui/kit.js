/**
 * UI kit — a reusable shell for game pages: home screen (name, public rooms,
 * create, join by code), room bar, players, host controls, chat, voice button.
 * A game page only draws its own game area.
 *
 *   import { createGameShell } from "/engine/ui/kit.js";
 *   createGameShell({ game: "quiz", title: "Night Quiz", renderGame(view, el, ctx) { ... } });
 */
import { EngineClient, escapeHtml as esc, tabStorage } from "../engine-client.js";
import { VoiceChat } from "../voice/voice-client.js";

export function toast(text, ms = 3200) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = text; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, ms);
}

export function header(title) {
  return `<header class="lve-header"><a class="brand" href="/"><img src="/assets/logo.svg" alt="">LA VEILLÉE ENGINE</a>
  <span class="title">${esc(title)}</span><span class="sp"></span><span class="status-pill" id="lve-status" aria-live="polite"></span></header>`;
}

/**
 * @param {object} o
 * @param {string} o.game          game id
 * @param {string} o.title
 * @param {string} [o.tagline]
 * @param {(view, el, ctx) => void} o.renderGame  draw the game area (el = container)
 * @param {boolean} [o.fullBleed]  game area takes the whole width (3D demos)
 * @param {boolean} [o.voice=true]
 * @param {(ctx) => void} [o.onLeaveRoom]  called when the player goes back to the home screen
 */
export function createGameShell(o) {
  const client = new EngineClient({ game: o.game, storage: tabStorage(), storageKey: "lve-token-" + o.game });
  const voice = o.voice === false ? null : new VoiceChat(client);
  const store = { get: (k) => { try { return localStorage.getItem("lve-" + k) || ""; } catch { return ""; } }, set: (k, v) => { try { localStorage.setItem("lve-" + k, v); } catch { /* private mode */ } } };
  const params = new URLSearchParams(location.search);
  const ctx = { client, voice, toast, esc, store };
  let rooms = [], chat = [], lastStatus = null, gameEl = null;

  document.body.insertAdjacentHTML("afterbegin", header(o.title) + `<main class="lve-main" id="lve-root"></main><footer class="footer">La Veillée Engine · demo · <a href="/">all demos</a> · La Veillée Production</footer>`);
  const root = document.getElementById("lve-root");

  client.on("status", (s) => {
    const el = document.getElementById("lve-status");
    el.dataset.s = s;
    el.textContent = { connecting: "Connecting…", open: "● Online", closed: "Reconnecting…", replaced: "Opened in another tab" }[s] || s;
  });
  client.on("home", () => { drawHome(); client.listRooms({ watch: true }); });
  client.on("rooms", (m) => { rooms = m.rooms; if (!client.view) drawRoomList(); });
  client.on("chat-history", (m) => { chat = m.messages.slice(); drawChat(); });
  client.on("chat", (m) => { chat.push(m.message); if (chat.length > 60) chat.shift(); drawChat(); });
  client.on("error", (m) => toast(m.message));
  client.on("left", (m) => { if (m.reason === "kicked") toast("You were removed from the room."); });
  client.on("view", (v) => drawRoom(v));
  client.on("welcome", () => {
    const code = params.get("room");
    if (code && !client.view) { // invitation link: join directly if we have a name
      const name = store.get("name");
      if (name) setTimeout(() => { if (!client.view) client.join(code, name); }, 50);
    }
  });
  if (voice) voice.on("change", () => drawVoice());

  function drawHome() {
    if (gameEl && o.onLeaveRoom) o.onLeaveRoom(ctx); // let the page free its 3D scene
    gameEl = null;
    lastStatus = null;
    history.replaceState(null, "", location.pathname + (params.get("room") ? "?room=" + params.get("room") : ""));
    root.innerHTML = `
      <section class="grid two">
        <div class="card">
          <h1>${esc(o.title)}</h1><p class="muted">${esc(o.tagline || "")}</p>
          <label class="f" for="lve-name">Your name</label>
          <input type="text" id="lve-name" maxlength="20" autocomplete="nickname" value="${esc(store.get("name"))}" placeholder="Nickname">
          <h2 style="margin-top:1.2rem">Create a room</h2>
          <div class="row"><button class="btn" data-a="create-public">Public room</button><button class="btn ghost" data-a="create-private">Private room</button></div>
          <h2 style="margin-top:1.2rem">Join with a code</h2>
          <div class="row"><input type="text" id="lve-code" maxlength="4" value="${esc(params.get("room") || "")}" placeholder="ABCD" style="max-width:9rem;text-transform:uppercase;letter-spacing:.2em" aria-label="Room code"><button class="btn ghost" data-a="join">Join</button></div>
        </div>
        <div class="card"><h2>Public rooms</h2><div id="lve-rooms"></div></div>
      </section>`;
    drawRoomList();
  }

  function drawRoomList() {
    const el = document.getElementById("lve-rooms");
    if (!el) return;
    el.innerHTML = rooms.length ? `<ul class="rooms">${rooms.map((r) => `<li><span class="nm"><b>${esc(r.host || "?")}</b>'s room <span class="chip">${r.players}/${r.maxPlayers}</span> <span class="chip">${esc(r.status)}</span></span>
      <button class="btn small${r.joinable ? "" : " ghost"}" data-a="join-room" data-code="${esc(r.code)}" ${r.joinable ? "" : "disabled"}>${r.joinable ? "Join" : "Full / playing"}</button></li>`).join("")}</ul>`
      : `<p class="muted">No public room right now. Create one!</p>`;
  }

  const name = () => { const v = (document.getElementById("lve-name")?.value || "").trim(); if (v) store.set("name", v); return v; };

  function drawRoom(v) {
    if (lastStatus === null) {
      root.innerHTML = `<div class="room-layout${o.fullBleed ? " bleed" : ""}">
        <section class="card" style="padding:0;overflow:hidden"><div id="lve-bar" style="padding:1rem 1.1rem .4rem"></div><div id="lve-game"></div></section>
        <aside class="side"><div class="card" id="lve-players"></div><div class="card" id="lve-voice"></div><div class="card"><h2>Chat</h2><div class="chat-log" id="lve-chat" aria-live="polite"></div>
          <form class="chat-form" id="lve-chat-form"><input type="text" id="lve-chat-in" maxlength="300" placeholder="Say something…" aria-label="Chat message"><button class="btn small">Send</button></form></div></aside></div>`;
      gameEl = document.getElementById("lve-game");
      drawChat(); drawVoice();
      document.getElementById("lve-chat-form").addEventListener("submit", (e) => { e.preventDefault(); const i = document.getElementById("lve-chat-in"); if (i.value.trim()) client.chat(i.value); i.value = ""; });
    }
    lastStatus = v.status;
    history.replaceState(null, "", location.pathname + "?room=" + v.code);
    drawBar(v); drawPlayers(v);
    o.renderGame(v, gameEl, ctx);
    tickTimer(); // fill countdowns (#lve-timeleft) drawn by the game at once
  }

  // only touch the DOM when the HTML really changed (real-time games send many views)
  const setHtml = (el, html) => { if (el && el.__html !== html) { el.__html = html; el.innerHTML = html; } };

  function drawBar(v) {
    const t = v.timer;
    setHtml(document.getElementById("lve-bar"), `<div class="row">
      <span class="chip gold">Room ${esc(v.code)}</span><span class="chip">${esc(v.visibility)}</span><span class="chip">${esc(v.status)}${v.phase !== v.status ? " · " + esc(v.phase) : ""}</span>
      ${v.paused ? `<span class="chip gold">⏸ paused by ${esc(v.paused.by)}</span>` : ""}
      <span style="flex:1"></span>
      <button class="btn small ghost" data-a="invite">🔗 Invite</button>
      ${v.isHost && v.status === "playing" ? `<button class="btn small ghost" data-a="pause">${v.paused ? "▶ Resume" : "⏸ Pause"}</button>` : ""}
      <button class="btn small ghost" data-a="leave">Leave</button></div>
      ${t ? `<div class="timer" style="margin-top:.6rem" aria-hidden="true"><i id="lve-timer"></i></div>` : ""}
      ${v.status === "lobby" ? lobbyControls(v) : ""}
      ${v.status === "ended" && v.isHost ? `<div class="row" style="margin-top:.6rem"><button class="btn" data-a="restart">Play again</button></div>` : ""}`);
    tickTimer();
  }

  function lobbyControls(v) {
    const schema = v.settingsSchema || {};
    const settings = Object.entries(schema).map(([k, s]) => {
      const label = esc(s.label || k);
      if (!v.isHost) return `<span class="chip">${label}: ${esc(v.settings[k])}</span>`;
      if (s.type === "select") return `<label class="f">${label}<select data-setting="${esc(k)}">${s.options.map((op) => `<option value="${esc(op)}" ${op === v.settings[k] ? "selected" : ""}>${esc(op)}</option>`).join("")}</select></label>`;
      if (s.type === "boolean") return `<label class="f"><input type="checkbox" data-setting="${esc(k)}" ${v.settings[k] ? "checked" : ""}> ${label}</label>`;
      return `<label class="f">${label}<input type="text" inputmode="numeric" data-setting="${esc(k)}" value="${esc(v.settings[k])}"></label>`;
    }).join("");
    const enough = v.players.length >= v.minPlayers;
    return `<div style="margin-top:.8rem" class="row">${settings}</div>
      ${v.isHost ? `<div class="row" style="margin-top:.7rem">
        <button class="btn" data-a="start" ${enough ? "" : "disabled"}>Start game</button>
        ${v.canAddBots ? `<button class="btn ghost" data-a="add-bot" ${v.players.length >= v.maxPlayers ? "disabled" : ""}>🤖 Add a bot</button>` : ""}
        ${v.players.some((p) => p.isBot) ? `<button class="btn ghost small" data-a="remove-bots">Remove bots</button>` : ""}
        <span class="muted">${enough ? "" : `Waiting for players: ${v.players.length}/${v.minPlayers}`}</span></div>`
      : `<p class="muted" style="margin:.6rem 0 0">Waiting for the host to start…</p>`}`;
  }

  function drawPlayers(v) {
    setHtml(document.getElementById("lve-players"), `<h2>Players (${v.players.length}/${v.maxPlayers})</h2><ul class="players">${v.players.map((p) => `<li>
      <span class="dot${p.connected ? " on" : ""}" title="${p.connected ? "online" : "offline"}"></span>
      <span>${esc(p.name)}${p.id === v.you ? " (you)" : ""}${p.isHost ? " 👑" : ""}${v.voice.includes(p.id) ? " 🎙️" : ""}</span>
      <span class="pts">${p.score}</span>
      ${v.isHost && p.id !== v.you ? `<button class="btn small ghost" data-a="kick" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">✕</button>` : ""}</li>`).join("")}</ul>`);
  }

  function drawChat() {
    const el = document.getElementById("lve-chat");
    if (!el) return;
    el.innerHTML = chat.map((m) => m.system ? `<div class="sys">${esc(m.text)}</div>` : `<div><b>${esc(m.name)}</b> ${esc(m.text)}</div>`).join("");
    el.scrollTop = el.scrollHeight;
  }

  function drawVoice() {
    const el = document.getElementById("lve-voice");
    if (!el || !voice) { if (el) el.hidden = true; return; }
    const s = voice.state();
    el.innerHTML = `<h2>Voice <span class="chip">${esc(s.mode === "livekit" ? "LiveKit" : "peer-to-peer")}</span></h2>
      ${s.active ? `<div class="row"><button class="btn small" data-a="mute">${s.muted ? "🔇 Unmute" : "🎙️ Mute"}</button><button class="btn small ghost" data-a="voice-leave">Leave voice</button></div>
        <p class="muted" style="margin:.4rem 0 0">${s.members.length} in voice${s.mode === "p2p" ? ` · ${s.connected.length} connected` : ""}</p>`
      : `<button class="btn small ghost" data-a="voice-join">🎧 Join voice</button><p class="muted" style="margin:.4rem 0 0;font-size:.85rem">${s.members.length} in voice. Your browser will ask for the microphone.</p>`}
      ${s.error ? `<p style="color:var(--bad)">${esc(s.error)}</p>` : ""}`;
  }

  function tickTimer() {
    const v = client.view, el = document.getElementById("lve-timer");
    if (!v || !v.timer || !el) return;
    const left = client.timeLeft(v);
    el.style.width = Math.max(0, Math.min(100, (left * 1000 / v.timer.duration) * 100)) + "%";
    const num = document.getElementById("lve-timeleft");
    if (num) num.textContent = Math.ceil(left);
  }
  setInterval(tickTimer, 250);

  document.addEventListener("change", (e) => {
    const k = e.target.dataset?.setting; if (!k) return;
    const val = e.target.type === "checkbox" ? e.target.checked : e.target.tagName === "SELECT" && !isNaN(+e.target.value) ? +e.target.value : isNaN(+e.target.value) ? e.target.value : +e.target.value;
    client.settings({ [k]: val });
  });
  document.addEventListener("input", (e) => { if (e.target.id === "lve-name") store.set("name", e.target.value.trim()); });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "lve-code") document.querySelector('[data-a="join"]').click(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const a = b.dataset.a;
    if (a === "create-public" || a === "create-private") { if (!name()) return toast("Choose a name first."); client.create({ name: name(), visibility: a === "create-public" ? "public" : "private" }); }
    else if (a === "join" || a === "join-room") {
      const code = a === "join" ? (document.getElementById("lve-code")?.value || "").trim() : b.dataset.code;
      if (!name()) return toast("Choose a name first.");
      if (!/^[a-z]{4}$/i.test(code)) return toast("A room code has 4 letters.");
      client.join(code, name());
    }
    else if (a === "leave") client.leave();
    else if (a === "start") client.start();
    else if (a === "restart") client.restart();
    else if (a === "pause") client.pause();
    else if (a === "add-bot") client.addBots(1);
    else if (a === "remove-bots") client.removeBots();
    else if (a === "kick") client.kick(b.dataset.id);
    else if (a === "voice-join") voice.join();
    else if (a === "voice-leave") voice.leave();
    else if (a === "mute") voice.toggleMute();
    else if (a === "invite") {
      const url = location.origin + location.pathname + "?room=" + client.view.code;
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast("Invitation link copied")).catch(() => toast(url, 8000));
      else toast(url, 8000);
    }
  });

  client.connect();
  return ctx;
}
