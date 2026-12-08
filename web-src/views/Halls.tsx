import { TOTAL } from '../data';
import { Foot } from './Foot';
import { SeatMini } from './SeatMini';

const INFO: Record<number, { screen: string; note: string }> = {
  1: { screen: '약 11.3m', note: '일반관' }, 2: { screen: '약 9.4m', note: '일반관' }, 3: { screen: '약 9.6m', note: '일반관' },
  4: { screen: '21.7m', note: 'Dolby Atmos, 시네커플석' }, 5: { screen: '약 8.7m', note: '일반관' },
  6: { screen: '약 8.7m', note: '일반관' }, 7: { screen: '약 10.0m', note: '일반관' },
};

/** 영화관(파주운정) 안내. 각 관 그림은 가운데 좌석에서 본 모습이다. */
export function Halls({ onTour }: { onTour(hall: number): void }) {
  return (
    <div className="s-wrap">
      <h1 className="page-title">파주운정</h1>
      <p className="s-muted">7개관 1,238석. 좌석 배열은 실제 좌석표와 같습니다. 오른쪽 그림은 가운데 좌석에서 본 모습입니다.</p>
      <div className="hgrid">
        {[1, 2, 3, 4, 5, 6, 7].map(h => (
          <article key={h} className={'hall-item' + (h === 4 ? ' sp' : '')}>
            <div className="hi-map"><SeatMini hall={h} /></div>
            <div>
              <h2>{h}관{h === 4 ? ' 수퍼플렉스' : ''}</h2>
              <p>{TOTAL[h]}석<br />스크린 {INFO[h].screen}<br />{INFO[h].note}</p>
              <button className="s-btn" type="button" onClick={() => onTour(h)}>3D로 둘러보기</button>
            </div>
            <img src={`img/hall${h}.jpg`} alt={`${h}관 가운데 좌석에서 본 스크린`} loading="lazy" />
          </article>
        ))}
      </div>
      <Foot />
    </div>
  );
}
