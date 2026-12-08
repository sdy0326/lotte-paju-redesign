import { useState } from 'react';
import { GRADE_NAME, MOVIES, dday } from '../data';

/** 관람등급 표시 (전체 초록, 12 노랑, 15 주황, 19 빨강) */
export function Grade({ g, small }: { g: string; small?: boolean }) {
  return <span className={'grade g' + g + (small ? ' sm' : '')} title={GRADE_NAME[g]} aria-label={GRADE_NAME[g]}>{g}</span>;
}

/**
 * 포스터 자리. web/posters/<영화 id>.jpg 그림 위에 제목을 얹는다. 그림이 없으면 단색 제목 카드가 된다.
 * 지금 그림은 영화마다 분위기만 살려 AI로 만든 이미지이며, 실제 포스터가 아니다.
 */
export function PosterArt({ mi }: { mi: number }) {
  const m = MOVIES[mi];
  const [img, setImg] = useState(true);
  return (
    <span className="p-art" style={{ background: m.bg }}>
      {img && <img src={`posters/${m.id}.jpg`} alt="" loading="lazy" onError={() => setImg(false)} />}
      <span className={'p-title' + (img ? ' on-img' : '')}>{m.t}</span>
    </span>
  );
}

interface CardProps {
  mi: number;
  rank?: number;
  onBook(mi: number): void;
}

/** 포스터 카드: 등급, 마우스를 올리면 예매하기, 아래에 순위와 제목 */
export function PosterCard({ mi, rank, onBook }: CardProps) {
  const m = MOVIES[mi];
  const d = dday(m.from);
  return (
    <div className="pcard">
      <div className="p-frame">
        <PosterArt mi={mi} />
        <Grade g={m.g} />
        <div className="p-hover">
          <p>{GRADE_NAME[m.g]}<br />{m.from > 8 ? `12월 ${m.from}일 개봉` : '상영 중'}</p>
          <button className="s-btn red" type="button" onClick={() => onBook(mi)}>예매하기</button>
        </div>
      </div>
      <div className="p-meta">
        {rank !== undefined && <span className="p-rank">{rank}</span>}
        <span className="p-text">
          {d && <span className="p-dday">{d}</span>}
          <span className="p-name" title={m.t}>{m.t}</span>
        </span>
      </div>
    </div>
  );
}

const STEPS = ['상영시간', '인원/좌석', '결제', '결제완료'];

/** 예매 단계 표시. 지금 단계만 빨간 칸이고, 지나온 단계는 눌러서 돌아갈 수 있다. */
export function StepRail({ step, onStep }: { step: 1 | 2 | 3 | 4; onStep?(step: number): void }) {
  return (
    <ol className="rail" aria-label="예매 단계">
      {STEPS.map((s, i) => {
        const n = i + 1;
        const label = <><b>{String(n).padStart(2, '0')}</b><span>{s}</span></>;
        const back = n < step && onStep;
        return (
          <li key={s} aria-current={n === step ? 'step' : undefined} className={n < step ? 'done' : undefined}>
            {back ? <button type="button" onClick={() => onStep(n)} aria-label={`${s} 단계로 돌아가기`}>{label}</button> : label}
          </li>
        );
      })}
    </ol>
  );
}
