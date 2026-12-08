import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** 옆으로 넘기는 줄. 넘칠 때만 양쪽에 둥근 화살표 버튼이 나온다 (롯데시네마 홈과 같은 방식). */
export function Carousel({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const update = () => setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => { el.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
  }, []);

  const move = (dir: number) => {
    const el = box.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <div className="carousel" role="region" aria-label={label}>
      <div ref={box} className={className}>{children}</div>
      {!edge.start && <button className="nav-arrow prev" type="button" aria-label="이전" onClick={() => move(-1)} />}
      {!edge.end && <button className="nav-arrow next" type="button" aria-label="다음" onClick={() => move(1)} />}
    </div>
  );
}
