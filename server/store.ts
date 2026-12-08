/* 좌석 선점과 예매를 맡는 저장소 (SQLite).
   규칙
   - 좌석을 고르면 5분 동안 그 사람 것으로 잡힌다(선점). 시간은 첫 좌석을 잡은 때부터 세고, 좌석을 더 골라도 늘어나지 않는다.
   - 같은 좌석을 두 사람이 동시에 잡으려 하면 먼저 도착한 요청만 성공한다. (showtime, seat) 가 기본 키라서 DB 가 보장한다.
   - 한 사람은 한 회차에 8석까지 잡을 수 있다. 커플석은 두 자리를 같이 잡아야 한다.
   - 결제를 마치면 선점이 예매로 바뀐다. 선점 시간이 지난 뒤에는 결제할 수 없다. */
import { DatabaseSync } from 'node:sqlite';
import { randomInt } from 'node:crypto';
import { isHall, seatsOf } from './halls.ts';

export const HOLD_MS = 5 * 60 * 1000;
export const MAX_SEATS = 8;

export type SeatChange = 'free' | 'held' | 'sold';
export type Changes = Record<string, SeatChange>;
export type SeatView = 'sold' | 'held' | 'mine';

export interface Snapshot {
  hall: number;
  seats: Record<string, SeatView>; // 여기에 없는 좌석은 비어 있다
  holdUntil: number | null;
  now: number;
}

export interface Booking {
  bookingNo: string;
  showtime: string;
  seats: string[];
  total: number;
}

export class StoreError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail?: unknown;
  constructor(status: number, code: string, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export interface StoreOptions {
  path?: string;                 // 기본값 ':memory:'
  now?: () => number;            // 테스트에서 시계를 바꿀 때 쓴다
  seed?: boolean;                // 새 회차에 예시 예매를 채울지 (기본 true)
  onChange?: (showtime: string, changes: Changes) => void;
}

interface Row { seat: string; status: 'held' | 'sold'; client: string; expires: number | null }

export class Store {
  private db: DatabaseSync;
  private now: () => number;
  private seed: boolean;
  private onChange: (showtime: string, changes: Changes) => void;

  constructor(opts: StoreOptions = {}) {
    this.db = new DatabaseSync(opts.path ?? ':memory:');
    this.now = opts.now ?? (() => Date.now());
    this.seed = opts.seed ?? true;
    this.onChange = opts.onChange ?? (() => {});
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS showtime(
        key TEXT PRIMARY KEY, hall INTEGER NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS seat_state(
        showtime TEXT NOT NULL, seat TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('held','sold')),
        client TEXT NOT NULL, expires INTEGER, booking_no TEXT,
        PRIMARY KEY (showtime, seat));
      CREATE INDEX IF NOT EXISTS seat_state_expires ON seat_state(status, expires);
      CREATE TABLE IF NOT EXISTS booking(
        no TEXT PRIMARY KEY, showtime TEXT NOT NULL, client TEXT NOT NULL,
        seats TEXT NOT NULL, total INTEGER NOT NULL, created INTEGER NOT NULL);
    `);
  }

  close(): void { this.db.close(); }

  /** 여러 문장을 하나로 묶어, 중간에 실패하면 전부 되돌린다. */
  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  private ensureShowtime(key: string, hall: number): void {
    if (!isHall(hall)) throw new StoreError(400, 'bad_hall', '없는 상영관입니다.');
    const row = this.db.prepare('SELECT hall FROM showtime WHERE key = ?').get(key) as { hall: number } | undefined;
    if (row) {
      if (row.hall !== hall) throw new StoreError(409, 'hall_mismatch', '이 회차는 다른 상영관에서 상영합니다.');
      return;
    }
    this.db.prepare('INSERT INTO showtime(key, hall, created) VALUES (?, ?, ?)').run(key, hall, this.now());
    if (this.seed) this.seedSold(key, hall);
  }

  /** 새 회차가 텅 비어 보이지 않도록 예시 예매를 채운다. 회차 이름이 같으면 항상 같은 자리가 찬다. */
  private seedSold(key: string, hall: number): void {
    let s = 2166136261;
    for (const ch of key) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
    const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const ins = this.db.prepare(
      "INSERT OR IGNORE INTO seat_state(showtime, seat, status, client, expires, booking_no) VALUES (?, ?, 'sold', 'seed', NULL, 'seed')");
    for (const seat of seatsOf(hall).values()) {
      if (seat.kind === 'wheel') continue;
      if (seat.pair && seat.num % 2 === 0) continue; // 커플석은 홀수 번호에서 한 번에 처리
      if (rnd() < 0.35) {
        ins.run(key, seat.id);
        if (seat.pair) ins.run(key, seat.pair);
      }
    }
  }

  /** 시간이 지난 선점을 지운다. 지운 좌석을 돌려준다. */
  private purge(showtime: string | null): Array<{ showtime: string; seat: string }> {
    const now = this.now();
    const rows = (showtime === null
      ? this.db.prepare("SELECT showtime, seat FROM seat_state WHERE status = 'held' AND expires <= ?").all(now)
      : this.db.prepare("SELECT showtime, seat FROM seat_state WHERE status = 'held' AND expires <= ? AND showtime = ?").all(now, showtime)
    ) as Array<{ showtime: string; seat: string }>;
    if (rows.length) {
      if (showtime === null) this.db.prepare("DELETE FROM seat_state WHERE status = 'held' AND expires <= ?").run(now);
      else this.db.prepare("DELETE FROM seat_state WHERE status = 'held' AND expires <= ? AND showtime = ?").run(now, showtime);
    }
    return rows;
  }

  private emit(list: Array<{ showtime: string; seat: string }>, change: SeatChange): void {
    const by = new Map<string, Changes>();
    for (const r of list) {
      let c = by.get(r.showtime);
      if (!c) by.set(r.showtime, (c = {}));
      c[r.seat] = change;
    }
    for (const [showtime, changes] of by) this.onChange(showtime, changes);
  }

  /** 주기적으로 불러 만료된 선점을 풀어 준다. */
  sweep(): number {
    const freed = this.tx(() => this.purge(null));
    this.emit(freed, 'free');
    return freed.length;
  }

  snapshot(showtime: string, hall: number, client: string): Snapshot {
    const freed = this.tx(() => {
      this.ensureShowtime(showtime, hall);
      return this.purge(showtime);
    });
    this.emit(freed, 'free');
    const rows = this.db.prepare('SELECT seat, status, client, expires FROM seat_state WHERE showtime = ?').all(showtime) as unknown as Row[];
    const seats: Record<string, SeatView> = {};
    let holdUntil: number | null = null;
    for (const r of rows) {
      if (r.status === 'sold') seats[r.seat] = 'sold';
      else if (r.client === client) { seats[r.seat] = 'mine'; holdUntil = r.expires; }
      else seats[r.seat] = 'held';
    }
    return { hall, seats, holdUntil, now: this.now() };
  }

  hold(showtime: string, hall: number, client: string, seatIds: string[]): { holdUntil: number; seats: string[]; now: number } {
    const want = [...new Set(seatIds)];
    if (!want.length) throw new StoreError(400, 'no_seats', '좌석을 하나 이상 골라 주세요.');
    let freed: Array<{ showtime: string; seat: string }> = [];
    const result = this.tx(() => {
      this.ensureShowtime(showtime, hall);
      freed = this.purge(showtime);

      const layout = seatsOf(hall);
      for (const id of want) {
        const seat = layout.get(id);
        if (!seat) throw new StoreError(400, 'bad_seat', '없는 좌석입니다: ' + id, { seat: id });
        if (seat.pair && !want.includes(seat.pair))
          throw new StoreError(400, 'pair_required', '커플석은 두 자리를 함께 선택해야 합니다.', { seat: id, pair: seat.pair });
      }

      const rows = this.db.prepare('SELECT seat, status, client, expires FROM seat_state WHERE showtime = ?').all(showtime) as unknown as Row[];
      const taken = new Map(rows.map(r => [r.seat, r]));
      const mine = rows.filter(r => r.status === 'held' && r.client === client);

      const conflict = want.filter(id => { const r = taken.get(id); return !!r && !(r.status === 'held' && r.client === client); });
      if (conflict.length) throw new StoreError(409, 'seat_taken', '방금 다른 사람이 선택한 좌석입니다.', { conflict });

      const fresh = want.filter(id => !taken.has(id));
      if (mine.length + fresh.length > MAX_SEATS)
        throw new StoreError(422, 'too_many', `한 번에 ${MAX_SEATS}석까지 선택할 수 있습니다.`);

      const holdUntil = mine.length ? (mine[0].expires as number) : this.now() + HOLD_MS;
      const ins = this.db.prepare(
        "INSERT INTO seat_state(showtime, seat, status, client, expires) VALUES (?, ?, 'held', ?, ?)");
      for (const id of fresh) ins.run(showtime, id, client, holdUntil);
      return { holdUntil, seats: [...mine.map(r => r.seat), ...fresh], fresh };
    });
    this.emit(freed, 'free');
    this.emit(result.fresh.map(seat => ({ showtime, seat })), 'held');
    return { holdUntil: result.holdUntil, seats: result.seats, now: this.now() };
  }

  /** 내 선점을 푼다. seatIds 를 주지 않으면 이 회차의 내 선점 전부. */
  release(showtime: string, client: string, seatIds?: string[]): string[] {
    const released = this.tx(() => {
      const rows = this.db.prepare(
        "SELECT seat FROM seat_state WHERE showtime = ? AND client = ? AND status = 'held'").all(showtime, client) as Array<{ seat: string }>;
      const ids = rows.map(r => r.seat).filter(id => !seatIds || seatIds.includes(id));
      const del = this.db.prepare("DELETE FROM seat_state WHERE showtime = ? AND seat = ? AND client = ? AND status = 'held'");
      for (const id of ids) del.run(showtime, id, client);
      return ids;
    });
    this.emit(released.map(seat => ({ showtime, seat })), 'free');
    return released;
  }

  /** 결제 완료: 내 선점을 예매로 바꾼다. 실제 결제는 하지 않는다(모의). */
  book(showtime: string, client: string): Booking {
    let freed: Array<{ showtime: string; seat: string }> = [];
    const booking = this.tx(() => {
      freed = this.purge(showtime);
      const st = this.db.prepare('SELECT hall FROM showtime WHERE key = ?').get(showtime) as { hall: number } | undefined;
      const rows = st ? this.db.prepare(
        "SELECT seat FROM seat_state WHERE showtime = ? AND client = ? AND status = 'held' ORDER BY seat").all(showtime, client) as Array<{ seat: string }> : [];
      if (!st || !rows.length) throw new StoreError(410, 'hold_expired', '선점 시간이 지나 좌석이 풀렸습니다. 좌석을 다시 골라 주세요.');
      const layout = seatsOf(st.hall);
      const seats = rows.map(r => r.seat);
      const total = seats.reduce((a, id) => a + layout.get(id)!.price, 0);
      const group = () => String(randomInt(0, 10000)).padStart(4, '0');
      const bookingNo = `${group()}-${group()}-${group()}`;
      this.db.prepare(
        "UPDATE seat_state SET status = 'sold', expires = NULL, booking_no = ? WHERE showtime = ? AND client = ? AND status = 'held'")
        .run(bookingNo, showtime, client);
      this.db.prepare('INSERT INTO booking(no, showtime, client, seats, total, created) VALUES (?, ?, ?, ?, ?, ?)')
        .run(bookingNo, showtime, client, seats.join(','), total, this.now());
      return { bookingNo, showtime, seats, total };
    });
    this.emit(freed, 'free');
    this.emit(booking.seats.map(seat => ({ showtime, seat })), 'sold');
    return booking;
  }

  getBooking(no: string): Booking | null {
    const r = this.db.prepare('SELECT no, showtime, seats, total FROM booking WHERE no = ?').get(no) as
      { no: string; showtime: string; seats: string; total: number } | undefined;
    return r ? { bookingNo: r.no, showtime: r.showtime, seats: r.seats.split(','), total: r.total } : null;
  }
}
