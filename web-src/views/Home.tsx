import { useState } from 'react';
import { MOVIES, TOTAL } from '../data';
import { PosterCard } from './Common';
import { Foot } from './Foot';

interface Props {
  onBook(mi: number): void;
  onBooking(): void;
  onTour(hall: number): void;
  onHalls(): void;
}

type Tab = 'all' | 'now' | 'soon';
const TABS: Array<[Tab, string]> = [['all', '전체'], ['now', '상영중'], ['soon', '개봉예정']];

const SCREEN: Record<number, string> = { 1: '11.3m', 2: '9.4m', 3: '9.6m', 4: '21.7m', 5: '8.7m', 6: '8.7m', 7: '10.0m' };

/** 홈. 맨 위 큰 이미지 카드, 지금 인기있는 영화, 상영관 순서. 이미지는 직접 만든 상영관 렌더다. */
export function Home({ onBook, onBooking, onTour, onHalls }: Props) {
  const [tab, setTab] = useState<Tab>('all');
  const list = MOVIES.map((m, mi) => ({ m, mi })).filter(({ m }) =>
    tab === 'all' || (tab === 'now' ? m.from <= 8 : m.from > 8));

  const kv = [
    { img: 'img/hall4.jpg', title: '<어벤져스: 둠스데이>\n12월 16일 개봉', sub: '4관 수퍼플렉스, 7관 상영', cta: '예매하기', go: () => onBook(0) },
    { img: 'img/hall2.jpg', title: '앉기 전에\n내 자리 시야부터', sub: '좌석을 누르면 그 자리에서 본 스크린이 보여요', cta: '예매하러 가기', go: onBooking },
    { img: 'img/hall1.jpg', title: '<듄: 파트 3>\n12월 16일 개봉', sub: '1관 상영', cta: '예매하기', go: () => onBook(1) },
    { img: 'img/hall7.jpg', title: '파주운정 7개관\n1,238석', sub: '좌석 배열은 실제 좌석표와 같아요', cta: '상영관 보기', go: onHalls },
  ];

  return (
    <>
      <div className="kvis" role="region" aria-label="주요 안내">
        {kv.map(k => (
          <article key={k.img + k.title} className="kv-card">
            <img src={k.img} alt="" />
            <div className="kv-text">
              <h2>{k.title}</h2>
              <p>{k.sub}</p>
              <button className="s-btn red" type="button" onClick={k.go}>{k.cta}</button>
            </div>
          </article>
        ))}
      </div>

      <div className="s-wrap">
        <div className="sec-head">
          <h2 className="sec-title">지금 인기있는</h2>
          <div className="pills" role="group" aria-label="상영 상태">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="prow">
          {list.map(({ mi }) => <PosterCard key={mi} mi={mi} rank={mi + 1} onBook={onBook} />)}
        </div>

        <div className="sec-head">
          <h2 className="sec-title">파주운정 상영관</h2>
          <button className="link" type="button" onClick={onHalls}>전체 보기</button>
        </div>
        <div className="hrow">
          {[4, 1, 7, 2, 3, 5, 6].map(h => (
            <button key={h} className="hcard" type="button" onClick={() => onTour(h)} aria-label={`${h}관 3D로 둘러보기`}>
              <img src={`img/hall${h}.jpg`} alt="" loading="lazy" />
              <span className="hc-text">
                <b>{h === 4 ? '수퍼플렉스' : h + '관'}</b>
                <span>{h === 4 ? '4관 ' : ''}{TOTAL[h]}석, 스크린 {SCREEN[h]}</span>
              </span>
            </button>
          ))}
        </div>
        <Foot />
      </div>
    </>
  );
}
