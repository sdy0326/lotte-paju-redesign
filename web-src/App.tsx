import { useCallback, useRef, useEffect, useState } from 'react';
import { MOVIES, TOTAL, dateLabel, hallName, hash, tourCtx } from './data';
import { clientId, drop, load, loadTests, save, saveTests } from './storage';
import type { Booking as BookingInfo, Ctx, HallBridge, Pending, View } from './types';
import { Home } from './views/Home';
import { Movies } from './views/Movies';
import { Booking } from './views/Booking';
import { Halls } from './views/Halls';
import { StepRail } from './views/Common';
import { Seats } from './views/Seats';
import { Pay } from './views/Pay';
import { Done, TestLog } from './views/Done';
import { Foot } from './views/Foot';

declare global {
  interface Window { LC_API?: string; THREE?: unknown }
}

function initialCtx(): Ctx {
  let c = load<Ctx>('lc-ctx');
  if (!c || !TOTAL[c.hall] || (!c.tour && !MOVIES[c.m])) c = tourCtx(4);
  const hm = location.hash.match(/^#hall-([1-7])$/);
  if (hm && Number(hm[1]) !== c.hall) c = tourCtx(Number(hm[1]));
  return c;
}

/** 머리줄 아래에서 화면(홈, 영화, 예매, 영화관, 좌석 선택, 결제, 예매 완료)을 주소의 # 뒤 값에 따라 바꿔 보여준다. */
export function App() {
  const [ctx, setCtxState] = useState<Ctx>(initialCtx);
  const [view, setView] = useState<View>('home');
  const [pending, setPendingState] = useState<Pending | null>(null);
  const [book, setBook] = useState<BookingInfo | null>(() => load<BookingInfo>('lc-book'));
  const [pick, setPick] = useState(() => (ctx.m >= 0 ? { m: ctx.m, d: ctx.d } : { m: 2, d: 8 }));
  const [seatsOpened, setSeatsOpened] = useState(false);
  const [hall, setHall] = useState<HallBridge | null>(null);

  // 주소가 바뀔 때와 3D 화면 쪽에서 "지금 값"을 읽을 수 있게 ref 에도 둔다
  const ctxRef = useRef(ctx);
  const viewRef = useRef<View>(view);
  const pendingRef = useRef<Pending | null>(pending);

  const setCtx = useCallback((c: Ctx) => { ctxRef.current = c; setCtxState(c); }, []);
  const setPending = useCallback((p: Pending | null) => { pendingRef.current = p; setPendingState(p); }, []);

  const route = useCallback(() => {
    const h = location.hash.slice(1);
    const m = h.match(/^hall-([1-7])$/);
    let v: View = 'home';
    if (m) {
      if (Number(m[1]) !== ctxRef.current.hall) setCtx(tourCtx(Number(m[1])));
      v = 'seats';
    } else if (h === 'movies' || h === 'booking' || h === 'halls' || h === 'done' || h === 'tests') v = h;
    else if (h === 'pay') v = pendingRef.current ? 'pay' : 'booking';
    viewRef.current = v;
    if (v === 'seats') setSeatsOpened(true);
    setView(v);
    const main = document.getElementById('main');
    if (main) main.scrollTop = 0;
  }, [setCtx]);

  const go = useCallback((v: View) => {
    if (v === 'seats') save('lc-ctx', ctxRef.current);
    const target = v === 'seats' ? 'hall-' + ctxRef.current.hall : v;
    if (location.hash === '#' + target) route(); else location.hash = target;
  }, [route]);

  useEffect(() => {
    window.addEventListener('hashchange', route);
    route();
    return () => window.removeEventListener('hashchange', route);
  }, [route]);

  const toPay = useCallback((p: Pending) => { setPending(p); go('pay'); }, [go, setPending]);

  const makeBridge = useCallback((): HallBridge => {
    const c = ctxRef.current;
    return {
      ctx: c,
      // 예매 서버(server/main.ts)가 이 페이지를 내려줄 때만 window.LC_API 가 있다. 없으면 예시 데이터로 혼자 동작한다.
      api: typeof window.LC_API === 'string' ? window.LC_API : '',
      client: clientId(),
      get view() { return viewRef.current; },
      showKey: () => [c.d, c.hall, c.time, 'm' + c.m].join('_').replace(/[^A-Za-z0-9_.:-]/g, ''),
      movieTitle: () => (c.m >= 0 ? MOVIES[c.m].t : ''),
      screenArt: () => {
        const mv = c.m >= 0 ? MOVIES[c.m] : MOVIES.find(x => x.s.some(([h]) => h === c.hall));
        return mv ? 'posters/' + mv.id + '.jpg' : '';
      },
      dateLabel: () => dateLabel(c.d),
      seedExtra: () => (c.tour ? 0 : hash(c.m + '|' + c.d + '|' + c.time) % 100000),
      fillK: () => (c.tour ? 1 : Math.max(0.25, Math.min(1.9, (c.fill || 0.4) / 0.4))),
      toPay,
      go,
      three: null,
      onSeats: null,
    };
  }, [go, toPay]);

  function onPaid(serverNo: string | null) {
    const p = pendingRef.current, c = ctxRef.current, three = hall?.three;
    if (!p || !three) return;
    const res = three.confirm();
    if (!res) return;
    const no = serverNo ?? [0, 1, 2]
      .map(i => String(hash(Date.now() + '-' + i + '-' + p.seats.join('')) % 10000).padStart(4, '0')).join('-');
    const b: BookingInfo = {
      no, title: MOVIES[c.m].t, when: dateLabel(c.d) + ' ' + c.time, hall: '파주운정 ' + hallName(c.hall),
      seats: p.seats, count: p.count, total: p.total, shot: res.shot,
    };
    if (!save('lc-book', b)) save('lc-book', { ...b, shot: undefined });   // 이미지가 커서 저장이 안 되면 빼고 저장
    setBook(b);
    if (p.stats) {
      const now = new Date();
      const when = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      saveTests([...loadTests(), {
        when, title: b.title, hall: hallName(c.hall), seats: p.seats.join(' '), zones: p.stats.zones.join(' '),
        secs: p.stats.secs, previews: p.stats.previews, picks2d: p.stats.picks2d,
      }].slice(-50));
    }
    setPending(null);
    go('done');
  }

  /** 영화를 고르면 그 영화를 상영하는 첫 날짜로 예매 화면을 연다 */
  const bookMovie = (mi: number) => { setPick({ m: mi, d: Math.max(8, MOVIES[mi].from) }); go('booking'); };
  const cls = (v: View) => 'view' + (view === v ? ' on' : '');
  const current = (v: View) =>
    (v === view || (v === 'booking' && (view === 'seats' || view === 'pay')) ? 'page' : undefined);

  return (
    <>
      <header id="top">
        <a className="logo" href="#home" aria-label="롯데시네마 파주운정 (PAJU UNJEONG) 리디자인 컨셉, 홈으로">
          <span className="logo-main">롯데시네마</span>
          <span className="logo-sub">파주운정</span>
        </a>
        <nav aria-label="주 메뉴">
          <a href="#booking" aria-current={current('booking')}>예매</a>
          <a href="#movies" aria-current={current('movies')}>영화</a>
          <a href="#halls" aria-current={current('halls')}>영화관</a>
          <a href="#done" aria-current={current('done')}>내 예매</a>
        </nav>
        <span className="s-tag">비공식 리디자인 컨셉</span>
      </header>
      <main id="main">
        <section className={cls('home')} id="v-home">
          {view === 'home' && <Home onBook={bookMovie} onBooking={() => go('booking')} onHalls={() => go('halls')}
            onTour={h => { setCtx(tourCtx(h)); go('seats'); }} />}
        </section>
        <section className={cls('movies')} id="v-movies">
          {view === 'movies' && <Movies onBook={bookMovie} />}
        </section>
        <section className={cls('booking')} id="v-booking">
          {view === 'booking' && <Booking movie={pick.m} day={pick.d} onChange={(m, d) => setPick({ m, d })}
            onPick={c => { setCtx(c); go('seats'); }} />}
        </section>
        <section className={cls('halls')} id="v-halls">
          {view === 'halls' && <Halls onTour={h => { setCtx(tourCtx(h)); go('seats'); }} />}
        </section>
        <section className={cls('pay')} id="v-pay">
          {view === 'pay' && pending && <Pay ctx={ctx} pending={pending} hall={hall ? hall.three : null}
            onPaid={onPaid} onBack={() => go('seats')} onRestart={() => go('booking')} />}
        </section>
        <section className={cls('done')} id="v-done">
          {view === 'done' && <Done book={book} onHome={() => go('home')} onBooking={() => go('booking')}
            onCancel={() => { setBook(null); drop('lc-book'); }} />}
        </section>
        <section className={cls('tests')} id="v-tests">
          {view === 'tests' && <div className="s-wrap"><h1 className="page-title">사용성 테스트 기록</h1><TestLog /><Foot /></div>}
        </section>
        <section className={cls('seats')} id="v-seats">
          {/* 한 번 열면 다른 화면으로 가도 그대로 둔다. 선점한 좌석과 3D 장면이 유지된다. */}
          {!ctx.tour && <StepRail step={2} onStep={() => go('booking')} />}
          {seatsOpened && <Seats ctxKey={JSON.stringify(ctx)} active={view === 'seats'} makeBridge={makeBridge} onReady={setHall} />}
        </section>
      </main>
    </>
  );
}
