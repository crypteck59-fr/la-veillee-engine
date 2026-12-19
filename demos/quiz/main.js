// Night Quiz demo: timed multiple-choice questions. Add bots to play solo.
import { createGameShell } from "/engine/ui/kit.js";

const LETTERS = ["A", "B", "C", "D"];

const shell = createGameShell({
  game: "quiz",
  title: "Night Quiz",
  tagline: "Timed questions, hidden answers, speed bonus. Play with friends or add bots to play solo.",
  renderGame(v, el, { esc }) {
    const g = v.view;
    let html;
    if (v.status === "lobby") {
      html = `<div class="quiz"><p class="big">❓</p><p>${v.players.length} player${v.players.length > 1 ? "s" : ""} in the room. ${v.isHost ? "Choose the settings above, add bots if you are alone, then start." : "The host will start the quiz."}</p></div>`;
    } else if (v.status === "ended") {
      const rk = (v.results && v.results.ranking) || [];
      html = `<div class="quiz"><h2>Final ranking</h2><ol class="ranking">${rk.map((p, i) => `<li class="${p.id === v.you ? "me" : ""}"><span class="medal">${["🥇", "🥈", "🥉"][i] || i + 1 + "."}</span> ${esc(p.name)} <b>${p.score} pts</b></li>`).join("")}</ol></div>`;
    } else if (g.question) {
      const reveal = v.phase === "reveal";
      const who = (i) => v.players.filter((p) => g.picks && g.picks[p.id] === i).map((p) => esc(p.name)).join(", ");
      html = `<div class="quiz">
        <p class="muted">Question ${g.number} / ${g.total} · ${reveal ? "answer" : `<span id="lve-timeleft"></span> s left · ${g.answered}/${v.players.length} answered`}</p>
        <h2 class="q">${esc(g.question)}</h2>
        <div class="choices" role="group" aria-label="Answers">${g.choices.map((c, i) => {
          const cls = reveal ? (i === g.correct ? "ok" : g.myAnswer === i ? "bad" : "dim") : g.myAnswer === i ? "sel" : "";
          return `<button class="choice ${cls}" data-choice="${i}" ${g.myAnswer !== null || reveal ? "disabled" : ""}><span class="l">${LETTERS[i]}</span><span>${esc(c)}</span>${reveal && who(i) ? `<small>${who(i)}</small>` : ""}</button>`;
        }).join("")}</div>
        ${reveal ? `<p class="gain">${g.gained[v.you] ? `+${g.gained[v.you]} points!` : g.myAnswer === null ? "No answer this time." : "Not this one."}</p>` : ""}
      </div>`;
    } else html = `<div class="quiz"><p class="muted">Get ready…</p></div>`;
    if (el.__html !== html) { el.__html = html; el.innerHTML = html; }
  },
});

document.addEventListener("click", (e) => { const b = e.target.closest("[data-choice]"); if (b) shell.client.act("answer", { choice: Number(b.dataset.choice) }); });
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  const i = LETTERS.indexOf(e.key.toUpperCase()); if (i >= 0 && shell.client.view?.phase === "question") shell.client.act("answer", { choice: i });
});
