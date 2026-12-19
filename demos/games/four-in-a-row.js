/**
 * Demo: "Four in a Row" — a turn-based board game on a 3D board.
 * Shows turns, per-turn timers, win detection, restart and bots.
 */
import { defineGame } from "../../src/index.js";

export const COLS = 7, ROWS = 6;

/** Row where a disc dropped in `col` lands, or -1 if the column is full. */
export function dropRow(grid, col) {
  for (let r = ROWS - 1; r >= 0; r--) if (grid[r][col] === null) return r;
  return -1;
}

/** Winning cells for the disc just placed at (r, c), or null. */
export function winningLine(grid, r, c) {
  const who = grid[r][c];
  if (who === null) return null;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [[r, c]];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && grid[rr][cc] === who) { cells.push([rr, cc]); rr += dr * s; cc += dc * s; }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}

const emptyGrid = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

function play(ctx, seat, col) {
  const st = ctx.state;
  const row = dropRow(st.grid, col);
  if (row < 0) ctx.reject("This column is full.");
  st.grid[row][col] = seat;
  st.last = { row, col };
  st.moves++;
  const line = winningLine(st.grid, row, col);
  if (line) {
    st.winLine = line;
    const winner = st.seats[seat];
    ctx.addScore(winner, 1);
    return ctx.end({ winner, winnerName: ctx.player(winner)?.name || "", line });
  }
  if (st.moves === ROWS * COLS) return ctx.end({ draw: true });
  st.turn = 1 - seat;
  armTurn(ctx);
}

function armTurn(ctx) {
  const secs = ctx.settings.turnSeconds;
  ctx.setPhase("turn", {
    duration: secs,
    onEnd: (c) => { // time is up: a random legal move is played
      const free = []; for (let k = 0; k < COLS; k++) if (dropRow(c.state.grid, k) >= 0) free.push(k);
      if (free.length) play(c, c.state.turn, c.random.pick(free));
    },
  });
}

export default defineGame({
  id: "four-in-a-row",
  name: "Four in a Row",
  minPlayers: 2,
  maxPlayers: 2,
  settings: { turnSeconds: { type: "number", min: 5, max: 120, default: 30, label: "Seconds per turn" } },
  setup: () => ({ grid: emptyGrid(), seats: [], turn: 0, last: null, winLine: null, moves: 0 }),
  start(ctx) {
    const ids = ctx.players.map((p) => p.id);
    ctx.state = { grid: emptyGrid(), seats: ctx.random.shuffle(ids).slice(0, 2), turn: 0, last: null, winLine: null, moves: 0, round: ctx.random.int(1e9) };
    armTurn(ctx);
  },
  actions: {
    drop(ctx, id, data) {
      if (ctx.status !== "playing") ctx.reject("The game has not started.");
      const seat = ctx.state.seats.indexOf(id);
      if (seat < 0) ctx.reject("You are watching this game.");
      if (seat !== ctx.state.turn) ctx.reject("It is not your turn.");
      const col = Number(data?.col);
      if (!Number.isInteger(col) || col < 0 || col >= COLS) ctx.reject("Invalid column.");
      play(ctx, seat, col);
    },
  },
  onLeave(ctx, p) {
    if (ctx.status === "playing" && ctx.state.seats.includes(p.id)) {
      const other = ctx.state.seats.find((x) => x !== p.id);
      ctx.end({ winner: other, winnerName: ctx.player(other)?.name || "", forfeit: true });
    }
  },
  view: (ctx, id) => ({
    grid: ctx.state.grid, seats: ctx.state.seats, turn: ctx.state.turn, mySeat: ctx.state.seats.indexOf(id),
    last: ctx.state.last, winLine: ctx.state.winLine, cols: COLS, rows: ROWS, round: ctx.state.round ?? 0,
  }),
  bot(view, api) {
    const v = view.view;
    if (view.status !== "playing" || v.mySeat !== v.turn) return;
    api.once("move-" + v.round + "-" + v.grid.flat().filter((x) => x !== null).length, api.between(600, 1400), () => api.act("drop", { col: chooseColumn(v.grid, v.mySeat) }));
  },
});

/** Simple bot: win if possible, block the opponent, otherwise prefer the centre. */
export function chooseColumn(grid, me) {
  const legal = []; for (let c = 0; c < COLS; c++) if (dropRow(grid, c) >= 0) legal.push(c);
  const tryWin = (who) => legal.find((c) => { const r = dropRow(grid, c); grid[r][c] = who; const w = winningLine(grid, r, c); grid[r][c] = null; return !!w; });
  const win = tryWin(me); if (win !== undefined) return win;
  const block = tryWin(1 - me); if (block !== undefined) return block;
  // avoid giving the opponent a win right above our disc
  const safe = legal.filter((c) => { const r = dropRow(grid, c); if (r === 0) return true; grid[r][c] = me; grid[r - 1][c] = 1 - me; const bad = !!winningLine(grid, r - 1, c); grid[r - 1][c] = null; grid[r][c] = null; return !bad; });
  const pool = safe.length ? safe : legal;
  return pool.sort((a, b) => Math.abs(a - 3) - Math.abs(b - 3) + (Math.random() - 0.5) * 1.5)[0];
}
