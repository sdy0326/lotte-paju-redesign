import type { Ctx, Movie } from './types';

export const TOTAL: Record<number, number> = { 1: 202, 2: 143, 3: 143, 4: 358, 5: 102, 6: 102, 7: 188 };
export const DOW = ['화', '수', '목', '금', '토', '일', '월', '화', '수', '목'];

/* 영화 제목과 순위는 2026-12-08 롯데시네마 웹 참고. 상영 시간은 예시. s = [상영관, 시작 시간] */
export const MOVIES: Movie[] = [
  { id: 'doomsday', t: '어벤져스: 둠스데이', g: '12', from: 16, bg: '#20311f', s: [[4, '10:30'], [4, '14:00'], [4, '17:30'], [4, '21:00'], [7, '13:40'], [7, '20:20']] },
  { id: 'dune3', t: '듄: 파트 3', g: '12', from: 16, bg: '#5a3d22', s: [[1, '10:00'], [1, '14:10'], [1, '18:20']] },
  { id: 'snow', t: '폭설', g: '15', from: 8, bg: '#2c3a47', s: [[2, '10:20'], [2, '13:30'], [2, '16:40'], [5, '19:00']] },
  { id: 'shinchan', t: '극장판 짱구는 못말려: 기기괴괴! 나의 요괴 바캉스', g: 'ALL', from: 8, bg: '#c8572c', s: [[3, '10:10'], [3, '12:30'], [3, '14:50']] },
  { id: 'chiikawa', t: '극장판 치이카와: 인어 섬의 비밀', g: 'ALL', from: 8, bg: '#3f8fb0', s: [[6, '10:20'], [6, '12:40'], [6, '15:00'], [5, '11:00']] },
  { id: 'soon', t: '머지않아, 이별입니다', g: '12', from: 8, bg: '#7a4a58', s: [[4, '11:20'], [4, '17:05'], [2, '20:10']] },
  { id: 'reaping', t: '헝거게임 50번째 추첨의 날', g: '15', from: 8, bg: '#5b2a24', s: [[4, '14:10'], [4, '19:30'], [1, '12:00'], [1, '21:20'], [7, '10:30'], [7, '16:40']] },
];

/** 관람등급 이름 */
export const GRADE_NAME: Record<string, string> = { ALL: '전체 관람가', '12': '12세 이상 관람가', '15': '15세 이상 관람가', '19': '청소년 관람불가' };
/** 오늘(12월 8일) 기준 개봉까지 남은 날. 이미 개봉했으면 null */
export const dday = (from: number): string | null => (from > 8 ? 'D-' + (from - 8) : null);
/** 이 영화를 상영하는 상영관 번호들 */
export const hallsOf = (mi: number): number[] => [...new Set(MOVIES[mi].s.map(x => x[0]))].sort((a, b) => a - b);

export const won = (n: number): string => n.toLocaleString('ko-KR') + '원';
export const hallName = (h: number): string => h + '관' + (h === 4 ? ' 수퍼플렉스' : '');
export const dateLabel = (d: number): string => '12월 ' + d + '일(' + DOW[d - 8] + ')';

export function hash(s: string | number): number {
  let x = 2166136261;
  const str = String(s);
  for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

/** 회차마다 예시 예매율을 정한다 (같은 회차는 항상 같은 값). */
export const fillOf = (m: number, d: number, h: number, t: string): number =>
  0.12 + (hash(m + '|' + d + '|' + h + '|' + t) % 1000) / 1000 * 0.55;

export function times(mi: number, d: number): Array<[number, string]> {
  const m = MOVIES[mi];
  if (d < m.from) return [];
  return m.s.filter(x => !(m.from === 8 && d >= 16 && (x[0] === 4 || x[0] === 1)));
}

export const tourCtx = (hall: number): Ctx => ({ m: -1, d: 8, time: '', hall, tour: true, fill: 0.4 });
