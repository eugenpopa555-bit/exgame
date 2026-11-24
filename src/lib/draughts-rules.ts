import Board, { King, Piece, Position, Side } from 'checkersrules';
// Vite's CommonJS browser wrapper exposes the package's class one default level deeper.
const BoardConstructor = typeof Board === 'function' ? Board : (Board as unknown as { default: typeof Board }).default;

export type Checker = { x: number; y: number; side: 'white' | 'black'; king: boolean };
export type CheckerMove = { from: number; to: number; capture: number | null };
export type DraughtsState = { pieces: Checker[]; turn: 'white' | 'black'; forced: number | null; captured: number[]; quiet: number; repetitions: string[]; winner: 'white' | 'black' | 'draw' | null };
const square = (p: { x: number; y: number }) => p.y * 8 + p.x;
const key = (s: DraughtsState) => `${s.turn}:${s.pieces.map(p => `${square(p)}${p.side[0]}${p.king ? 'K' : ''}`).sort().join(',')}`;
export function initialDraughts(): DraughtsState {
  const pieces = new BoardConstructor().getPieces().map(p => ({ x: p.position.x, y: p.position.y, side: p.side, king: false }));
  const state: DraughtsState = { pieces, turn: 'white', forced: null, captured: [], quiet: 0, repetitions: [], winner: null };
  state.repetitions = [key(state)];
  return state;
}
// The library generates diagonals/captures; state is normalized here because its move()
// duplicates moving pieces and checks promotion chains on the former man reference.
function positionBoard(state: DraughtsState) {
  const board = new BoardConstructor();
  [...board.getPieces()].forEach(p => board.removePiece(p));
  state.pieces.forEach(p => {
    const side = state.captured.includes(square(p)) ? state.turn : p.side;
    board.placePiece(p.king ? new King(side as Side, board, new Position(p.x, p.y)) : new Piece(side as Side, board, new Position(p.x, p.y)));
  });
  return board;
}
export function legalDraughtsMoves(state: DraughtsState): CheckerMove[] {
  if (state.winner) return [];
  const board = positionBoard(state);
  const own = board.getPieces().filter(p => p.side === state.turn && !state.captured.includes(square(p.position)) && (state.forced === null || square(p.position) === state.forced));
  const captures = own.flatMap(p => p.getAvailableCaptures());
  const moves = captures.length ? captures : state.forced !== null ? [] : own.flatMap(p => p.getAvailableMoves());
  return moves.map(m => ({ from: square(m.from), to: square(m.to), capture: m.capturedPiecePosition ? square(m.capturedPiecePosition) : null }));
}
export function applyDraughtsMove(state: DraughtsState, from: number, to: number): DraughtsState {
  const move = legalDraughtsMoves(state).find(m => m.from === from && m.to === to);
  if (!move) throw new Error('Illegal move');
  const moving = state.pieces.find(p => square(p) === from);
  if (!moving) throw new Error('Missing piece');
  const promoted = moving.king || (moving.side === 'white' ? Math.floor(to / 8) === 7 : Math.floor(to / 8) === 0);
  let next: DraughtsState = { ...state, pieces: state.pieces.map(p => square(p) === from ? { ...p, x: to % 8, y: Math.floor(to / 8), king: promoted } : { ...p }), captured: move.capture === null ? [] : [...state.captured, move.capture], forced: move.capture === null ? null : to, repetitions: [...state.repetitions] };
  if (move.capture !== null && legalDraughtsMoves(next).length) return next;
  next.pieces = next.pieces.filter(p => !next.captured.includes(square(p)));
  next.captured = []; next.forced = null;
  next.quiet = move.capture !== null || !moving.king ? 0 : state.quiet + 1;
  next.turn = state.turn === 'white' ? 'black' : 'white';
  const positionKey = key(next);
  next.repetitions = [...next.repetitions, positionKey].slice(-100);
  if (!legalDraughtsMoves(next).length) next.winner = state.turn;
  else if (next.quiet >= 30 || next.repetitions.filter(k => k === positionKey).length >= 3) next.winner = 'draw';
  return next;
}
export const WITHDRAWAL_PACKAGES = [500, 1000, 1500, 2000, 2500, 6000] as const;