/**
 * Demo: "Night Quiz" — a multiple-choice quiz with timed phases.
 * Shows settings, phases with timers (question -> reveal -> ... -> end),
 * hidden information (the answer is only sent at reveal time), scoring and bots.
 *
 * Questions written for this demo by La Veillée Production (MIT, like the code).
 */
import { defineGame } from "../../src/index.js";

export const QUESTIONS = [
  { q: "Which planet is known as the Red Planet?", choices: ["Venus", "Mars", "Jupiter", "Mercury"], a: 1 },
  { q: "How many legs does a spider have?", choices: ["6", "8", "10", "12"], a: 1 },
  { q: "What is the largest ocean on Earth?", choices: ["Atlantic", "Indian", "Arctic", "Pacific"], a: 3 },
  { q: "Which gas do plants absorb from the air for photosynthesis?", choices: ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"], a: 2 },
  { q: "How many sides does a hexagon have?", choices: ["5", "6", "7", "8"], a: 1 },
  { q: "What is the boiling point of water at sea level, in degrees Celsius?", choices: ["90", "100", "110", "120"], a: 1 },
  { q: "Which is the smallest prime number?", choices: ["0", "1", "2", "3"], a: 2 },
  { q: "On which continent is the Sahara desert?", choices: ["Asia", "Africa", "Australia", "South America"], a: 1 },
  { q: "What do bees collect from flowers to make honey?", choices: ["Pollen only", "Nectar", "Sap", "Dew"], a: 1 },
  { q: "How many minutes are there in two hours?", choices: ["100", "120", "140", "160"], a: 1 },
  { q: "Which instrument has 88 keys in its standard version?", choices: ["Accordion", "Organ", "Piano", "Harpsichord"], a: 2 },
  { q: "What is frozen water called?", choices: ["Steam", "Ice", "Mist", "Dew"], a: 1 },
  { q: "Which animal is the largest living mammal?", choices: ["African elephant", "Blue whale", "Giraffe", "Orca"], a: 1 },
  { q: "What is the chemical symbol for gold?", choices: ["Go", "Gd", "Au", "Ag"], a: 2 },
  { q: "How many players are on the field for one football (soccer) team?", choices: ["9", "10", "11", "12"], a: 2 },
  { q: "Which colour do you get by mixing blue and yellow paint?", choices: ["Purple", "Green", "Orange", "Brown"], a: 1 },
  { q: "What is the hardest natural material?", choices: ["Granite", "Iron", "Diamond", "Quartz"], a: 2 },
  { q: "Which organ pumps blood through the human body?", choices: ["Lungs", "Liver", "Heart", "Kidneys"], a: 2 },
  { q: "How many days are there in a leap year?", choices: ["364", "365", "366", "367"], a: 2 },
  { q: "Which star is at the centre of our solar system?", choices: ["Polaris", "Sirius", "The Sun", "Vega"], a: 2 },
];

function nextQuestion(ctx) {
  const st = ctx.state;
  st.index++;
  if (st.index >= st.order.length) return finish(ctx);
  st.answers = {};
  st.askedAt = Date.now();
  ctx.setPhase("question", { duration: ctx.settings.seconds, onEnd: reveal });
}

function reveal(ctx) {
  const st = ctx.state, q = QUESTIONS[st.order[st.index]];
  st.gained = {};
  for (const [id, ans] of Object.entries(st.answers)) {
    if (ans.choice !== q.a) continue;
    const speed = Math.max(0, 1 - ans.ms / (ctx.settings.seconds * 1000));
    const pts = 100 + Math.round(50 * speed);
    st.gained[id] = pts;
    ctx.addScore(id, pts);
  }
  ctx.setPhase("reveal", { duration: 4, onEnd: nextQuestion });
}

function finish(ctx) {
  const ranking = ctx.players.slice().sort((a, b) => b.score - a.score).map((p) => ({ id: p.id, name: p.name, score: p.score }));
  ctx.end({ ranking });
}

export default defineGame({
  id: "quiz",
  name: "Night Quiz",
  minPlayers: 1,
  maxPlayers: 10,
  settings: {
    questions: { type: "select", options: [5, 10, 20], default: 5, label: "Questions" },
    seconds: { type: "number", min: 5, max: 60, default: 15, label: "Seconds per question" },
  },
  setup: () => ({ order: [], index: -1, answers: {}, gained: {}, askedAt: 0 }),
  start(ctx) {
    const order = ctx.random.shuffle(QUESTIONS.map((_, i) => i)).slice(0, ctx.settings.questions);
    ctx.state = { order, index: -1, answers: {}, gained: {}, askedAt: 0, round: ctx.random.int(1e9) };
    nextQuestion(ctx);
  },
  actions: {
    answer(ctx, id, data) {
      if (ctx.phase !== "question") ctx.reject("Too late!");
      if (ctx.state.answers[id]) ctx.reject("You already answered.");
      const choice = Number(data?.choice);
      if (!Number.isInteger(choice) || choice < 0 || choice > 3) ctx.reject("Invalid answer.");
      ctx.state.answers[id] = { choice, ms: Date.now() - ctx.state.askedAt };
      // everybody answered: no need to wait for the timer
      if (ctx.players.every((p) => ctx.state.answers[p.id] || !p.connected)) reveal(ctx);
    },
  },
  view(ctx, id) {
    const st = ctx.state;
    if (ctx.status !== "playing" || st.index < 0) return { round: st.round ?? 0 };
    const q = QUESTIONS[st.order[st.index]];
    const out = {
      round: st.round, number: st.index + 1, total: st.order.length, question: q.q, choices: q.choices,
      myAnswer: st.answers[id]?.choice ?? null, answered: Object.keys(st.answers).length,
    };
    if (ctx.phase === "reveal") { // the correct answer is only sent now
      out.correct = q.a;
      out.gained = st.gained;
      out.picks = Object.fromEntries(Object.entries(st.answers).map(([pid, a]) => [pid, a.choice]));
    }
    return out;
  },
  bot(view, api) {
    const v = view.view;
    // A bot sees exactly what a player sees: it cannot know the answer, so it guesses.
    if (view.status === "playing" && view.phase === "question" && v.myAnswer === null) {
      api.once(`q-${v.round}-${v.number}`, api.between(1500, 6000), () => api.act("answer", { choice: Math.floor(Math.random() * 4) }));
    }
  },
});
