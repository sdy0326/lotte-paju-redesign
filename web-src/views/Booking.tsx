import { useState } from 'react';
import { DOW, MOVIES, TOTAL, dateLabel, fillOf, times } from '../data';
import type { Ctx } from '../types';
import { Grade, StepRail } from './Common';
import { Foot } from './Foot';

interface Props {
  movie: number;
  day: number;
  onChange(movie: number, day: number): void;
  onPick(ctx: Ctx): void;
}

type Filter = 'all' | 'special' | 'after13' | 'after19';
const FILTERS: Array<[Filter, string]> = [['all', '전체'], ['special', '스페셜관'], ['after13', '13시 이후'], ['after19', '19시 이후']];

/**
 * 예매 01단계: 영화, 날짜, 시간. 롯데시네마 예매 화면과 같은 칸 구성이되,
 * 파주운정 전용이라 영화관 칸이 없고, 시간을 누르면 바로 좌석 화면으로 간다.
 */
export function Booking({ movie, day, onChange, onPick }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const m = MOVIES[movie];
  const shows = times(movie, day).filter(([hall, t]) =>
    filter === 'all' || (filter === 'special' ? hall === 4 : Number(t.slice(0, 2)) >= (filter === 'after13' ? 13 : 19)));
  const byHall = new Map<number, string[]>();
  for (const [hall, t] of shows) byHall.set(hall, [...(byHall.get(hall) ?? []), t]);

  return (
    <div className="bk-shell">
      <StepRail step={1} />
      <div className="bk">
        <div className="bk-bar">
          <span>파주운정</span>
          <span>{m.t}</span>
          <span>{dateLabel(day)}</span>
        </div>
        <div className="bk-cols">
          <section className="bk-movies" aria-label="영화">
            <h2 className="sr">영화</h2>
            <p className="bk-sort">예매순</p>
            <ul>
              {MOVIES.map((x, i) => {
                const off = times(i, day).length === 0;
                return (
                  <li key={x.id}>
                    <button type="button" aria-pressed={i === movie} className={off ? 'off' : undefined}
                      onClick={() => onChange(i, off ? x.from : day)}>
                      <Grade g={x.g} small /><span>{x.t}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="bk-time" aria-label="날짜와 시간">
            <div className="bk-dates" role="group" aria-label="날짜">
              <span className="month">12월</span>
              {DOW.map((w, i) => {
                const d = 8 + i;
                const off = times(movie, d).length === 0;
                return (
                  <button key={d} type="button" aria-pressed={d === day} disabled={off}
                    className={w === '토' ? 'sat' : w === '일' ? 'sun' : undefined} onClick={() => onChange(movie, d)}>
                    <b>{d}</b><span>{i === 0 ? '오늘' : w}</span>
                  </button>
                );
              })}
            </div>
            <div className="bk-filters" role="group" aria-label="시간 조건">
              {FILTERS.map(([k, label]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
              ))}
            </div>
            <div className="bk-shows">
              <h3><Grade g={m.g} small />{m.t}</h3>
              {times(movie, day).length === 0 && (
                <p className="empty">12월 {m.from}일부터 상영합니다.
                  <button className="s-btn" type="button" onClick={() => onChange(movie, m.from)}>{m.from}일 시간 보기</button></p>
              )}
              {times(movie, day).length > 0 && byHall.size === 0 && <p className="empty">조건에 맞는 상영이 없습니다.</p>}
              {[...byHall].map(([hall, list]) => (
                <div key={hall} className="bk-hall">
                  <p className="fmt">2D{hall === 4 ? ' 수퍼플렉스' : ''}</p>
                  <div className="slots">
                    {list.map(t => {
                      const fill = fillOf(movie, day, hall, t);
                      const left = Math.round(TOTAL[hall] * (1 - fill));
                      return (
                        <button key={t} type="button" className="slot"
                          aria-label={`${t} ${hall}관, 남은 좌석 ${left}석 / ${TOTAL[hall]}석`}
                          onClick={() => onPick({ m: movie, d: day, time: t, hall, tour: false, fill })}>
                          <b>{t}</b>
                          <span><em>{left}</em>/{TOTAL[hall]}</span>
                          <span>{hall}관</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
        <Foot />
      </div>
    </div>
  );
}
