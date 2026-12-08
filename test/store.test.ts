import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatsOf } from '../server/halls.ts';
import { HOLD_MS, MAX_SEATS, Store, StoreError } from '../server/store.ts';
import type { Changes } from '../server/store.ts';

const A = 'client-aaaaaaaa', B = 'client-bbbbbbbb', SHOW = '20261208_2_1020_m2';

function fresh(extra: { seed?: boolean } = {}) {
  const clock = { t: 1_800_000_000_000 };
  const events: Array<[string, Changes]> = [];
  const store = new Store({ now: () => clock.t, seed: extra.seed ?? false, onChange: (s, c) => events.push([s, c]) });
  return { store, clock, events };
}
function code(fn: () => unknown): string {
  try { fn(); } catch (e) { if (e instanceof StoreError) return e.code; throw e; }
  return 'ok';
}

test('7개 관 좌석 수가 실제 좌석표와 같다', () => {
  const real: Record<number, number> = { 1: 202, 2: 143, 3: 143, 4: 358, 5: 102, 6: 102, 7: 188 };
  let total = 0;
  for (const [hall, n] of Object.entries(real)) { assert.equal(seatsOf(Number(hall)).size, n, hall + '관'); total += n; }
  assert.equal(total, 1238);
});

test('같은 좌석은 먼저 잡은 사람만 가진다', () => {
  const { store } = fresh();
  store.hold(SHOW, 2, A, ['C4', 'C5']);
  try { store.hold(SHOW, 2, B, ['C5', 'C6']); assert.fail('두 번째 선점이 성공하면 안 된다'); }
  catch (e) {
    assert.ok(e instanceof StoreError);
    assert.equal(e.status, 409);
    assert.deepEqual(e.detail, { conflict: ['C5'] });
  }
  // 충돌이 나면 같이 요청한 다른 좌석(C6)도 잡히지 않는다
  assert.deepEqual(store.snapshot(SHOW, 2, B).seats, { C4: 'held', C5: 'held' });
});

test('같은 사람이 다시 요청해도 문제없고, 선점 시간은 늘어나지 않는다', () => {
  const { store, clock } = fresh();
  const first = store.hold(SHOW, 2, A, ['C4']);
  clock.t += 60_000;
  const second = store.hold(SHOW, 2, A, ['C4', 'C5']);
  assert.equal(second.holdUntil, first.holdUntil);
  assert.deepEqual(second.seats.sort(), ['C4', 'C5']);
});

test('5분이 지나면 선점이 풀리고 다른 사람이 잡을 수 있다', () => {
  const { store, clock, events } = fresh();
  store.hold(SHOW, 2, A, ['C4']);
  clock.t += HOLD_MS - 1;
  assert.equal(code(() => store.hold(SHOW, 2, B, ['C4'])), 'seat_taken');
  clock.t += 1;
  assert.equal(store.sweep(), 1);
  assert.deepEqual(events.at(-1), [SHOW, { C4: 'free' }]);
  assert.equal(code(() => store.hold(SHOW, 2, B, ['C4'])), 'ok');
});

test('결제하면 예매로 바뀌고, 다른 사람은 그 좌석을 잡을 수 없다', () => {
  const { store, clock, events } = fresh();
  store.hold(SHOW, 2, A, ['D5', 'D6']);
  const b = store.book(SHOW, A);
  assert.match(b.bookingNo, /^\d{4}-\d{4}-\d{4}$/);
  assert.deepEqual(b.seats, ['D5', 'D6']);
  assert.equal(b.total, 30000);
  assert.deepEqual(events.at(-1), [SHOW, { D5: 'sold', D6: 'sold' }]);
  clock.t += HOLD_MS * 10; // 예매는 시간이 지나도 풀리지 않는다
  store.sweep();
  assert.equal(code(() => store.hold(SHOW, 2, B, ['D5'])), 'seat_taken');
  assert.deepEqual(store.getBooking(b.bookingNo), b);
  assert.equal(code(() => store.book(SHOW, A)), 'hold_expired'); // 같은 결제를 두 번 할 수 없다
});

test('선점 시간이 지난 뒤에는 결제할 수 없다', () => {
  const { store, clock } = fresh();
  store.hold(SHOW, 2, A, ['C4']);
  clock.t += HOLD_MS;
  assert.equal(code(() => store.book(SHOW, A)), 'hold_expired');
  assert.deepEqual(store.snapshot(SHOW, 2, A).seats, {});
});

test(`한 사람은 ${MAX_SEATS}석까지만 잡을 수 있다`, () => {
  const { store } = fresh();
  store.hold(SHOW, 2, A, ['F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10']);
  assert.equal(code(() => store.hold(SHOW, 2, A, ['G3'])), 'too_many');
});

test('커플석은 두 자리를 함께 잡아야 한다', () => {
  const { store } = fresh();
  const show4 = '20261208_4_1900_m0';
  assert.equal(code(() => store.hold(show4, 4, A, ['M1'])), 'pair_required');
  assert.equal(code(() => store.hold(show4, 4, A, ['M1', 'M2'])), 'ok');
  assert.equal(code(() => store.hold(show4, 4, B, ['M2', 'M3'])), 'pair_required');
});

test('없는 좌석, 없는 상영관, 상영관이 다른 회차는 거절한다', () => {
  const { store } = fresh();
  assert.equal(code(() => store.hold(SHOW, 2, A, ['Z9'])), 'bad_seat');
  assert.equal(code(() => store.hold(SHOW, 2, A, ['E5'])), 'bad_seat'); // 2관 E열은 1~2번뿐이다
  assert.equal(code(() => store.hold(SHOW, 9, A, ['C4'])), 'bad_hall');
  store.hold(SHOW, 2, A, ['C4']);
  assert.equal(code(() => store.hold(SHOW, 3, B, ['C5'])), 'hall_mismatch');
});

test('선점을 취소하면 좌석이 바로 풀린다', () => {
  const { store, events } = fresh();
  store.hold(SHOW, 2, A, ['C4', 'C5']);
  assert.deepEqual(store.release(SHOW, A, ['C4']), ['C4']);
  assert.deepEqual(events.at(-1), [SHOW, { C4: 'free' }]);
  assert.deepEqual(store.release(SHOW, B), []); // 남의 선점은 풀 수 없다
  assert.deepEqual(store.snapshot(SHOW, 2, A).seats, { C5: 'mine' });
});

test('새 회차에는 예시 예매가 채워지고, 같은 회차는 항상 같은 자리가 찬다', () => {
  const one = fresh({ seed: true }).store.snapshot(SHOW, 2, A).seats;
  const two = fresh({ seed: true }).store.snapshot(SHOW, 2, A).seats;
  const sold = Object.keys(one).length;
  assert.ok(sold > 20 && sold < 100, '예매된 좌석 수: ' + sold);
  assert.deepEqual(one, two);
  for (const id of Object.keys(one)) assert.notEqual(seatsOf(2).get(id)!.kind, 'wheel');
});
