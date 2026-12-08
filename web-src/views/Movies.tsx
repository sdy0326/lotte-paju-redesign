import { useState } from 'react';
import { MOVIES } from '../data';
import { PosterCard } from './Common';
import { Foot } from './Foot';

/** 영화 목록. 현재 상영작과 개봉 예정작을 예매 순위 순서로 보여 준다. */
export function Movies({ onBook }: { onBook(mi: number): void }) {
  const [soon, setSoon] = useState(false);
  const list = MOVIES.map((m, mi) => ({ m, mi })).filter(({ m }) => (soon ? m.from > 8 : m.from <= 8));
  return (
    <div className="s-wrap">
      <div className="tabs" role="tablist">
        <button role="tab" type="button" aria-selected={!soon} onClick={() => setSoon(false)}>현재 상영작</button>
        <button role="tab" type="button" aria-selected={soon} onClick={() => setSoon(true)}>개봉 예정작</button>
      </div>
      <div className="pgrid">
        {list.map(({ mi }, i) => <PosterCard key={mi} mi={mi} rank={i + 1} onBook={onBook} />)}
      </div>
      <Foot />
    </div>
  );
}
