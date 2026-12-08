import { seatDots } from '../hallLayout';

/** 상영관의 실제 좌석 배열을 작은 점 그림으로 보여 준다. 위쪽 선이 스크린이다. */
export function SeatMini({ hall }: { hall: number }) {
  const { dots, cols, rows } = seatDots(hall);
  const top = 3.2;
  const w = cols, h = rows * 1.25 + top;
  return (
    <svg className="seatmini" viewBox={`-0.6 -0.4 ${w + 1.2} ${h + 0.6}`} role="img" aria-label={`${hall}관 좌석 배열`}>
      <path d={`M ${w * 0.08} 1.4 Q ${w / 2} 0 ${w * 0.92} 1.4`} className="sm-screen" />
      {dots.map((d, i) => (
        <rect key={i} x={d.x + 0.1} y={top + d.r * 1.25} width={0.8} height={0.8} rx={0.18} className={'sm-' + d.kind} />
      ))}
    </svg>
  );
}
