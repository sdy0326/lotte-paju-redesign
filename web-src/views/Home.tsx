import { useState } from 'react';
import { MOVIES, TOTAL } from '../data';
import { PosterCard } from './Common';
import { Foot } from './Foot';
import { Carousel } from './Carousel';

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

  // 배너 그림: 영화는 포스터 자리와 같은 AI 분위기 그림, 나머지는 직접 만든 상영관 렌더와 2D 좌석표 화면
  const kv: Array<{ img: string; pos?: string; title: string; sub: string; go(): void }> = [
    { img: 'posters/doomsday.jpg', pos: '50% 30%', title: '<어벤져스: 둠스데이>\n12월 16일 개봉', sub: '4관 수퍼플렉스, 7관', go: () => onBook(0) },
    { img: 'img/hall2.jpg', title: '앉기 전에\n내 자리 시야부터', sub: '좌석을 누르면 그 자리에서 본 스크린', go: onBooking },
    { img: 'posters/dune3.jpg', pos: '50% 40%', title: '<듄: 파트 3>\n12월 16일 개봉', sub: '1관', go: () => onBook(1) },
    { img: 'img/kv-hall4-wide.jpg', title: '수퍼플렉스 358석\n스크린 21.7m', sub: '4관 3D로 둘러보기', go: () => onTour(4) },
    { img: 'posters/shinchan.jpg', pos: '50% 35%', title: '<극장판 짱구는 못말려>\n상영 중', sub: '전체 관람가, 3관', go: () => onBook(3) },
    { img: 'img/kv-seatmap.jpg', title: '3D가 불편하면\n2D 좌석표로', sub: '좌석 화면에서 언제든 바꿀 수 있어요', go: onBooking },
    { img: 'posters/reaping.jpg', pos: '50% 35%', title: '<헝거게임\n50번째 추첨의 날>', sub: '4관 수퍼플렉스, 1관, 7관', go: () => onBook(6) },
    { img: 'img/hall7.jpg', title: '파주운정 7개관\n1,238석', sub: '좌석 배열은 실제 좌석표 그대로', go: onHalls },
  ];

  return (
    <div className="home">
      <Carousel className="kvis" label="주요 안내">
        {kv.map(k => (
          <button key={k.title} className="kv-card" type="button" onClick={k.go}>
            <img src={k.img} alt="" style={k.pos ? { objectPosition: k.pos } : undefined} />
            <span className="kv-text">
              <strong>{k.title}</strong>
              <span>{k.sub}</span>
            </span>
          </button>
        ))}
      </Carousel>

      <div className="sec-head">
        <h2 className="sec-title">지금 인기있는</h2>
        <div className="pills" role="group" aria-label="상영 상태">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>
      </div>
      <Carousel className="prow" label="지금 인기있는 영화">
        {list.map(({ mi }) => <PosterCard key={mi} mi={mi} rank={mi + 1} onBook={onBook} />)}
      </Carousel>

      <div className="sec-head">
        <h2 className="sec-title">파주운정 상영관</h2>
        <button className="link" type="button" onClick={onHalls}>전체 보기</button>
      </div>
      <Carousel className="hrow" label="상영관">
        {[4, 1, 7, 2, 3, 5, 6].map(h => (
          <button key={h} className="hcard" type="button" onClick={() => onTour(h)} aria-label={`${h}관 3D로 둘러보기`}>
            <img src={`img/hall${h}.jpg`} alt="" loading="lazy" />
            <span className="hc-text">
              <b>{h === 4 ? '수퍼플렉스' : h + '관'}</b>
              <span>{h === 4 ? '4관 ' : ''}{TOTAL[h]}석, 스크린 {SCREEN[h]}</span>
            </span>
          </button>
        ))}
      </Carousel>
      <Foot />
    </div>
  );
}
