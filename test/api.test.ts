import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/main.ts';

const app = createApp({ seed: false });
let base = '';
before(async () => {
  await new Promise<void>(r => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
});
after(() => app.close());

const client = (n: number) => 'client-' + String(n).padStart(8, '0');
const post = (path: string, body: unknown, method = 'POST') =>
  fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('서버가 살아 있고, 첫 화면에 서버 연결 표시가 들어간다', async () => {
  assert.equal((await (await fetch(base + '/api/health')).json()).ok, true);
  const html = await (await fetch(base + '/')).text();
  assert.match(html, /window\.LC_API='\/api'/);
  assert.equal((await fetch(base + '/../package.json')).status, 404);
  assert.equal((await fetch(base + '/..%2fpackage.json')).status, 403); // web 폴더 밖의 파일은 주지 않는다
});

test('20명이 같은 좌석을 동시에 눌러도 한 명만 성공한다', async () => {
  const show = 'race_7_2030';
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) => post(`/api/showtimes/${show}/holds`, { hall: 7, client: client(i), seats: ['H7'] })));
  const codes = results.map(r => r.status).sort();
  assert.equal(codes.filter(c => c === 200).length, 1);
  assert.equal(codes.filter(c => c === 409).length, 19);
  const loser = await results.find(r => r.status === 409)!.json();
  assert.equal(loser.error, 'seat_taken');
  assert.deepEqual(loser.conflict, ['H7']);
});

test('한 사람이 좌석을 잡으면 같은 회차를 보는 다른 사람에게 바로 전달된다', async () => {
  const show = 'live_2_1020';
  const ctl = new AbortController();
  const stream = await fetch(`${base}/api/showtimes/${show}/events`, { signal: ctl.signal });
  assert.equal(stream.headers.get('content-type'), 'text/event-stream');
  const reader = stream.body!.getReader();
  const seen: unknown[] = [];
  const pump = (async () => {
    let buf = '';
    const dec = new TextDecoder();
    while (seen.length < 3) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        if (block.startsWith('data: ')) seen.push(JSON.parse(block.slice(6)).changes);
      }
    }
  })();

  assert.equal((await post(`/api/showtimes/${show}/holds`, { hall: 2, client: client(1), seats: ['C4', 'C5'] })).status, 200);
  assert.equal((await post(`/api/showtimes/${show}/holds`, { client: client(1), seats: ['C5'] }, 'DELETE')).status, 200);
  const booked = await post(`/api/showtimes/${show}/bookings`, { client: client(1) });
  assert.equal(booked.status, 201);
  const booking = await booked.json();
  await pump;
  ctl.abort();
  assert.deepEqual(seen, [{ C4: 'held', C5: 'held' }, { C5: 'free' }, { C4: 'sold' }]);

  const other = await (await fetch(`${base}/api/showtimes/${show}/seats?hall=2&client=${client(2)}`)).json();
  assert.deepEqual(other.seats, { C4: 'sold' });
  assert.deepEqual(await (await fetch(`${base}/api/bookings/${booking.bookingNo}`)).json(), booking);
});

test('잘못된 요청은 이유와 함께 거절한다', async () => {
  const show = 'bad_2_1020';
  const cases: Array<[unknown, number, string]> = [
    [{ hall: 2, client: 'x', seats: ['C4'] }, 400, 'bad_client'],
    [{ hall: 12, client: client(1), seats: ['C4'] }, 400, 'bad_hall'],
    [{ hall: 2, client: client(1), seats: 'C4' }, 400, 'bad_seats'],
    [{ hall: 2, client: client(1), seats: ['C4; DROP TABLE'] }, 400, 'bad_seats'],
    [{ hall: 2, client: client(1), seats: ['Z1'] }, 400, 'bad_seat'],
  ];
  for (const [body, status, error] of cases) {
    const r = await post(`/api/showtimes/${show}/holds`, body);
    assert.equal(r.status, status);
    assert.equal((await r.json()).error, error);
  }
  const raw = await fetch(`${base}/api/showtimes/${show}/holds`, { method: 'POST', body: '{nope' });
  assert.equal((await raw.json()).error, 'bad_json');
  assert.equal((await post(`/api/showtimes/${show}/bookings`, { client: client(1) })).status, 410);
  assert.equal((await fetch(base + '/api/nothing')).status, 404);
});
