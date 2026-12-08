/* 롯데시네마 파주운정 7개 관의 좌석 배열.
   열 이름, 좌석 번호, 통로 위치, 좌석 종류는 실제 예매 좌석표에서 옮겼다 (2026-12-08 기준).
   형식: '열들=시작-끝@왼쪽위치 ...;' (왼쪽위치는 화면 그리기에만 쓰이고 서버는 번호만 쓴다)
   web/index.html 의 HALLS 와 같은 값이어야 한다. test/store.test.ts 가 좌석 수를 검사한다. */

export interface HallDef {
  rows: string;
  wheel: [number, number]; // A열에서 장애인석인 번호 범위
  couple?: string;         // 커플석인 열
  label?: string;
}

export const HALLS: Record<number, HallDef> = {
  1: { wheel: [5, 8], rows: 'ABCDKLMN=1-4@0 5-12@36.47 13-16@103.53;E=13-16@103.53;FGHIJ=3-4@15.29 5-12@36.47 13-16@103.53' },
  2: { wheel: [3, 6], rows: 'ABCDKLM=1-2@0 3-10@21.18 11-13@88.24;E=1-2@0;FGHIJ=1-2@0 3-10@21.18' },
  3: { wheel: [8, 11], rows: 'ABCDKLM=1-3@0 4-11@28.82 12-13@96.06;E=12-13@96.06;FGHIJ=4-11@28.82 12-13@96.06' },
  4: { wheel: [17, 22], couple: 'M', label: '수퍼플렉스', rows: 'ABCDKLM=1-8@0 9-22@67.06 23-30@180;E=1-8@0;FGHIJ=1-8@0 9-22@67.06 23-28@180' },
  5: { wheel: [3, 6], rows: 'ABCDEFGHI=3-10@21.18 11-12@88.24;J=1-2@0 3-10@21.18 11-12@88.24' },
  6: { wheel: [7, 10], rows: 'ABCDEFGHI=1-2@0 3-10@21.18;J=1-2@0 3-10@21.18 11-12@88.65' },
  7: { wheel: [9, 12], rows: 'ABCDEFGHIJK=1-2@0 3-12@21.18;LMNO=1-2@0 3-12@21.18 13-14@103.53' },
};

export type SeatKind = 'normal' | 'foot' | 'wheel' | 'couple';

export interface Seat {
  id: string;      // 'C4' = C열 4번
  row: string;
  num: number;
  kind: SeatKind;
  price: number;
  pair?: string;   // 커플석이면 같이 팔리는 옆자리
}

const cache = new Map<number, Map<string, Seat>>();

export function isHall(hall: number): boolean {
  return Object.prototype.hasOwnProperty.call(HALLS, hall);
}

/** 상영관의 모든 좌석. 좌석 id 로 찾는다. */
export function seatsOf(hall: number): Map<string, Seat> {
  const hit = cache.get(hall);
  if (hit) return hit;
  const def = HALLS[hall];
  if (!def) throw new Error('unknown hall ' + hall);

  const rowNums = new Map<string, number[]>();
  for (const part of def.rows.split(';')) {
    const [letters, segs] = part.split('=');
    const nums: number[] = [];
    for (const seg of segs.split(' ')) {
      const [a, b] = seg.split('@')[0].split('-').map(Number);
      for (let n = a; n <= b; n++) nums.push(n);
    }
    for (const letter of letters) rowNums.set(letter, nums);
  }

  const out = new Map<string, Seat>();
  const letters = [...rowNums.keys()].sort();
  letters.forEach((row, r) => {
    for (const num of rowNums.get(row)!) {
      const wheel = r === 0 && num >= def.wheel[0] && num <= def.wheel[1];
      const couple = def.couple === row;
      const kind: SeatKind = couple ? 'couple' : wheel ? 'wheel' : r === 0 ? 'foot' : 'normal';
      const seat: Seat = { id: row + num, row, num, kind, price: couple ? 18000 : r < 3 ? 12000 : 15000 };
      if (couple) seat.pair = row + (num % 2 === 1 ? num + 1 : num - 1);
      out.set(seat.id, seat);
    }
  });
  cache.set(hall, out);
  return out;
}
