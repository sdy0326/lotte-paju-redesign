/* 예매 서버. 외부 패키지 없이 Node 기본 기능만 쓴다.
     GET    /api/health
     GET    /api/showtimes/:key/seats?hall=2&client=...   현재 좌석 상태
     GET    /api/showtimes/:key/events                     좌석 변화를 실시간으로 받는다 (SSE)
     POST   /api/showtimes/:key/holds     {hall, client, seats}   좌석 선점
     DELETE /api/showtimes/:key/holds     {client, seats?}        선점 취소
     POST   /api/showtimes/:key/bookings  {client}                결제 완료(모의) → 예매 확정
     GET    /api/bookings/:no
   그 밖의 주소는 web/ 폴더의 파일을 돌려준다. */
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store, StoreError } from './store.ts';
import type { Changes } from './store.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript',
  '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary',
};
const KEY = /^[A-Za-z0-9_.:-]{3,80}$/;
const CLIENT = /^[A-Za-z0-9_-]{8,64}$/;
const SEAT = /^[A-Z][0-9]{1,2}$/;

export interface AppOptions {
  dbPath?: string;
  webDir?: string;
  now?: () => number;
  seed?: boolean;
  sweepMs?: number;
}

export function createApp(opts: AppOptions = {}) {
  const webDir = path.resolve(opts.webDir ?? path.join(HERE, '..', 'web'));
  const streams = new Map<string, Set<ServerResponse>>();

  const broadcast = (showtime: string, changes: Changes) => {
    const set = streams.get(showtime);
    if (!set) return;
    const line = `data: ${JSON.stringify({ changes })}\n\n`;
    for (const res of set) res.write(line);
  };
  const store = new Store({ path: opts.dbPath, now: opts.now, seed: opts.seed, onChange: broadcast });

  const send = (res: ServerResponse, status: number, body: unknown) => {
    const text = JSON.stringify(body);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(text);
  };
  const fail = (status: number, code: string, message: string) => new StoreError(status, code, message);

  async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > 64 * 1024) throw fail(413, 'too_large', '요청이 너무 큽니다.');
      chunks.push(chunk as Buffer);
    }
    if (!chunks.length) return {};
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    } catch { /* 아래에서 처리 */ }
    throw fail(400, 'bad_json', 'JSON 형식이 아닙니다.');
  }

  const asClient = (v: unknown): string => {
    if (typeof v !== 'string' || !CLIENT.test(v)) throw fail(400, 'bad_client', 'client 값이 올바르지 않습니다.');
    return v;
  };
  const asHall = (v: unknown): number => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 7) throw fail(400, 'bad_hall', '없는 상영관입니다.');
    return n;
  };
  const asSeats = (v: unknown): string[] => {
    if (!Array.isArray(v) || v.length > 16 || !v.every(s => typeof s === 'string' && SEAT.test(s)))
      throw fail(400, 'bad_seats', 'seats 값이 올바르지 않습니다.');
    return v as string[];
  };

  async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
    const method = req.method ?? 'GET';

    if (parts[1] === 'health' && method === 'GET') return send(res, 200, { ok: true, now: Date.now() });

    if (parts[1] === 'bookings' && parts[2] && method === 'GET') {
      const b = store.getBooking(parts[2]);
      if (!b) throw fail(404, 'not_found', '예매 내역이 없습니다.');
      return send(res, 200, b);
    }

    if (parts[1] === 'showtimes' && parts[2] && parts[3]) {
      const key = decodeURIComponent(parts[2]);
      if (!KEY.test(key)) throw fail(400, 'bad_showtime', '회차 값이 올바르지 않습니다.');

      if (parts[3] === 'seats' && method === 'GET')
        return send(res, 200, store.snapshot(key, asHall(url.searchParams.get('hall')), asClient(url.searchParams.get('client'))));

      if (parts[3] === 'events' && method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(': connected\n\n');
        let set = streams.get(key);
        if (!set) streams.set(key, (set = new Set()));
        set.add(res);
        req.on('close', () => { set!.delete(res); if (!set!.size) streams.delete(key); });
        return;
      }

      if (parts[3] === 'holds' && method === 'POST') {
        const body = await readJson(req);
        return send(res, 200, store.hold(key, asHall(body.hall), asClient(body.client), asSeats(body.seats)));
      }
      if (parts[3] === 'holds' && method === 'DELETE') {
        const body = await readJson(req);
        const seats = body.seats === undefined ? undefined : asSeats(body.seats);
        return send(res, 200, { released: store.release(key, asClient(body.client), seats) });
      }
      if (parts[3] === 'bookings' && method === 'POST') {
        const body = await readJson(req);
        return send(res, 201, store.book(key, asClient(body.client)));
      }
    }
    throw fail(404, 'not_found', '없는 주소입니다.');
  }

  async function file(res: ServerResponse, url: URL): Promise<void> {
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const full = path.resolve(webDir, '.' + rel);
    if (full !== webDir && !full.startsWith(webDir + path.sep)) throw fail(403, 'forbidden', '접근할 수 없습니다.');
    let data: Buffer;
    try { data = await readFile(full); } catch { throw fail(404, 'not_found', '없는 파일입니다.'); }
    const ext = path.extname(full).toLowerCase();
    if (path.basename(full) === 'index.html') {
      // 페이지가 이 서버와 통신하도록 알려 준다. 이 줄이 없으면 페이지는 혼자서(예시 데이터로) 동작한다.
      data = Buffer.from(data.toString('utf8').replace('</head>', "<script>window.LC_API='/api'</script>\n</head>"));
    }
    res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const work = url.pathname.startsWith('/api/') ? api(req, res, url)
      : req.method === 'GET' || req.method === 'HEAD' ? file(res, url)
      : Promise.reject(fail(405, 'bad_method', '지원하지 않는 요청입니다.'));
    work.catch((e: unknown) => {
      if (res.headersSent) { res.end(); return; }
      if (e instanceof StoreError) {
        const d = e.detail && typeof e.detail === 'object' ? e.detail : {};
        send(res, e.status, { error: e.code, message: e.message, ...d });
      } else {
        console.error(e);
        send(res, 500, { error: 'server_error', message: '서버 오류가 발생했습니다.' });
      }
    });
  });

  const sweeper = setInterval(() => { try { store.sweep(); } catch (e) { console.error(e); } }, opts.sweepMs ?? 5000);
  const beat = setInterval(() => { for (const set of streams.values()) for (const res of set) res.write(': ping\n\n'); }, 25000);
  sweeper.unref();
  beat.unref();

  const close = () => new Promise<void>(resolve => {
    clearInterval(sweeper);
    clearInterval(beat);
    for (const set of streams.values()) for (const res of set) res.end();
    server.close(() => { store.close(); resolve(); });
    server.closeAllConnections();
  });

  return { server, store, close };
}

// `node server/main.ts` 로 직접 실행했을 때만 서버를 띄운다 (테스트에서는 createApp 만 가져다 쓴다)
const same = (a: string, b: string) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
if (process.argv[1] && same(path.resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  const port = Number(process.env.PORT ?? 3000);
  const dbPath = process.env.DB_PATH ?? path.join(HERE, '..', 'data.sqlite');
  const app = createApp({ dbPath });
  app.server.listen(port, () => {
    console.log(`롯데시네마 파주운정 리디자인 (학습용) → http://localhost:${port}`);
    console.log('브라우저 창을 두 개 열어 같은 회차에 들어가면, 한쪽에서 고른 좌석이 다른 쪽에서 바로 잠깁니다.');
  });
}
