import { useState } from 'react';
import { won } from '../data';
import { loadTests, saveTests } from '../storage';
import type { Booking, TestRow } from '../types';
import { Row } from './Pay';
import { Foot } from './Foot';
import { StepRail } from './Common';

interface Props {
  book: Booking | null;
  onHome(): void;
  onBooking(): void;
  onCancel(): void;
}

export function Done({ book, onHome, onBooking, onCancel }: Props) {
  if (!book || !book.seats) {
    return (
      <div className="s-wrap">
        <h1 className="page-title">내 예매</h1>
        <p style={{ margin: '10px 0 18px' }}>예매 내역이 없습니다.</p>
        <button className="s-btn red" type="button" onClick={onBooking}>예매하러 가기</button>
        <TestLog />
        <Foot />
      </div>
    );
  }
  const hasShot = typeof book.shot === 'string' && book.shot.startsWith('data:image/');
  return (
    <div className="bk-shell">
    <StepRail step={4} />
    <div className="bk-page">
      <h1 className="page-title">예매를 마쳤습니다</h1>
      <article className="ticket">
        <figure className="tk-view">
          {hasShot
            ? <><img src={book.shot} alt="예매한 좌석에서 본 스크린" /><figcaption>{book.seats[0]}에서 본 스크린</figcaption></>
            : <div className="noshot">좌석 시야 이미지는 저장되지 않았습니다.</div>}
        </figure>
        <div className="tk-body">
          <p className="tk-movie">{book.title}</p>
          <Row k="일시" v={book.when} />
          <Row k="상영관" v={book.hall} />
          <Row k="인원" v={book.count + '명'} />
          <Row k="결제 금액" v={won(book.total)} />
          <p className="tk-seat">{book.seats.join(', ')}</p>
          <p className="tk-no">예매 번호 <b>{book.no}</b></p>
        </div>
      </article>
      <div className="s-row" style={{ marginTop: 16 }}>
        <button className="s-btn dark" type="button" onClick={onHome}>홈으로</button>
        <button className="s-btn" type="button" onClick={onCancel}>예매 취소</button>
      </div>
      <TestLog />
      <Foot />
    </div>
    </div>
  );
}

const HEAD = ['시각', '영화', '상영관', '좌석', '구역', '걸린 시간', '3D 시야 확인', '2D에서 선택'];
const cells = (x: TestRow): string[] =>
  [x.when, x.title, x.hall, x.seats, x.zones, x.secs + '초', x.previews + '회', x.picks2d + '회'];

/** 예매를 마칠 때마다 쌓이는 기록. 2D 좌석표와 3D 를 비교하는 사용성 테스트에 쓴다. */
function TestLog() {
  const [rows, setRows] = useState<TestRow[]>(loadTests);
  const [msg, setMsg] = useState('');

  function copy() {
    const csv = [HEAD, ...rows.map(cells)].map(r => r.map(c => '"' + c.replace(/"/g, '""') + '"').join(',')).join('\n');
    const failed = () => setMsg('복사하지 못했습니다. 표를 직접 드래그해 복사하세요.');
    try { navigator.clipboard.writeText(csv).then(() => setMsg('복사했습니다.'), failed); } catch { failed(); }
  }

  return (
    <div className="testlog">
      <h2 className="s-h2">사용성 테스트 기록</h2>
      <p className="s-muted">예매를 마칠 때마다 한 줄씩 쌓입니다. 2D 좌석표로 한 번, 3D로 한 번 예매하게 한 뒤 걸린 시간과 고른 자리를 비교합니다. 이 브라우저에만 저장됩니다.</p>
      {rows.length === 0 ? <p className="s-muted">아직 기록이 없습니다.</p> : (
        <>
          <div className="scrollx">
            <table className="tests">
              <thead><tr>{HEAD.map(c => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{rows.map((r, i) => <tr key={i}>{cells(r).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="s-row">
            <button className="s-btn" type="button" onClick={copy}>표 복사 (CSV)</button>
            <button className="s-btn" type="button" onClick={() => { saveTests([]); setRows([]); setMsg(''); }}>기록 지우기</button>
            <span className="s-muted" role="status">{msg}</span>
          </div>
        </>
      )}
    </div>
  );
}
