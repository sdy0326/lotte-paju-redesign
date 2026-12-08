import { useEffect, useState } from 'react';
import { MOVIES, dateLabel, hallName, won } from '../data';
import type { Ctx, Hall3D, Pending } from '../types';
import { Foot } from './Foot';
import { PosterArt, StepRail } from './Common';

interface Props {
  ctx: Ctx;
  pending: Pending;
  hall: Hall3D | null;
  onPaid(bookingNo: string | null): void;   // null 이면 예매 번호를 화면에서 만든다 (서버 없음)
  onBack(): void;
  onRestart(): void;   // 01단계(상영시간)로
}

const METHODS = ['신용·체크카드', '간편결제', '휴대폰 결제'];

export function Pay({ ctx, pending, hall, onPaid, onBack, onRestart }: Props) {
  const [method, setMethod] = useState(0);
  const [left, setLeft] = useState(() => (hall ? hall.holdLeft() : 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = setInterval(() => setLeft(hall ? hall.holdLeft() : 0), 1000);
    return () => clearInterval(id);
  }, [hall]);

  const sec = Math.ceil(left / 1000);

  function pay() {
    if (busy || !hall) return;
    if (!hall.book) { onPaid(null); return; }
    // 서버에 연결된 경우: 예매 확정과 예매 번호는 서버가 정한다
    setBusy(true);
    setError('');
    hall.book().then(
      b => { setBusy(false); onPaid(b.bookingNo); },
      (e: { message?: string } | undefined) => {
        setBusy(false);
        setError(e?.message || '결제를 마치지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      });
  }

  return (
    <div className="bk-shell">
    <StepRail step={3} onStep={n => (n === 1 ? onRestart() : onBack())} />
    <div className="bk-page">
      <h1 className="page-title">결제</h1>
      <div className="pay">
        <fieldset>
          <legend>결제 수단</legend>
          <div className="methods">
            {METHODS.map((name, i) => (
              <label key={name} className="method">
                <input type="radio" name="method" checked={i === method} onChange={() => setMethod(i)} />
                <span>{name}</span>
              </label>
            ))}
          </div>
          <p className="s-muted" style={{ marginTop: 12 }}>모의 결제입니다. 카드 번호를 받지 않고 실제 결제도 이루어지지 않습니다.</p>
        </fieldset>
        <div className="order">
          <div className="order-head">
            <span className="thumb"><PosterArt mi={ctx.m} /></span>
            <h2 className="s-h2">{MOVIES[ctx.m].t}</h2>
          </div>
          <Row k="일시" v={dateLabel(ctx.d) + ' ' + ctx.time} />
          <Row k="상영관" v={'파주운정 ' + hallName(ctx.hall)} />
          <Row k="좌석" v={pending.seats.join(', ')} />
          <Row k="인원" v={pending.count + '명'} />
          <div className="kv"><span>좌석을 잡아 둔 시간</span>
            <b id="payTimer" style={{ color: 'var(--red)' }}>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</b></div>
          <div className="kv total"><span>결제 금액</span><b>{won(pending.total)}</b></div>
          <p id="payErr" role="alert">{error}</p>
          <button className="s-btn red" type="button" disabled={busy} onClick={pay}>{won(pending.total)} 결제하기</button>
          <button className="s-btn" type="button" onClick={onBack}>좌석 다시 고르기</button>
        </div>
      </div>
      <Foot />
    </div>
    </div>
  );
}

export function Row({ k, v }: { k: string; v: string }) {
  return <div className="kv"><span>{k}</span><b>{v}</b></div>;
}
