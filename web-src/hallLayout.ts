/* 7개 관의 실제 좌석 배열 (예매 좌석표에서 옮김). 3D 화면(hall3d.js)과 서버(server/halls.ts)와 같은 값이다.
   형식: '열들=시작-끝@왼쪽위치 ...;'  왼쪽위치를 pitch 로 나누면 좌석 칸 단위가 된다. */
const LAYOUT: Record<number, { pitch: number; wheel: [number, number]; couple?: string; rows: string }> = {
  1: { pitch: 7.64, wheel: [5, 8], rows: 'ABCDKLMN=1-4@0 5-12@36.47 13-16@103.53;E=13-16@103.53;FGHIJ=3-4@15.29 5-12@36.47 13-16@103.53' },
  2: { pitch: 7.64, wheel: [3, 6], rows: 'ABCDKLM=1-2@0 3-10@21.18 11-13@88.24;E=1-2@0;FGHIJ=1-2@0 3-10@21.18' },
  3: { pitch: 7.41, wheel: [8, 11], rows: 'ABCDKLM=1-3@0 4-11@28.82 12-13@96.06;E=12-13@96.06;FGHIJ=4-11@28.82 12-13@96.06' },
  4: { pitch: 7.64, wheel: [17, 22], couple: 'M', rows: 'ABCDKLM=1-8@0 9-22@67.06 23-30@180;E=1-8@0;FGHIJ=1-8@0 9-22@67.06 23-28@180' },
  5: { pitch: 7.64, wheel: [3, 6], rows: 'ABCDEFGHI=3-10@21.18 11-12@88.24;J=1-2@0 3-10@21.18 11-12@88.24' },
  6: { pitch: 7.64, wheel: [7, 10], rows: 'ABCDEFGHI=1-2@0 3-10@21.18;J=1-2@0 3-10@21.18 11-12@88.65' },
  7: { pitch: 7.64, wheel: [9, 12], rows: 'ABCDEFGHIJK=1-2@0 3-12@21.18;LMNO=1-2@0 3-12@21.18 13-14@103.53' },
};

export interface Dot { x: number; r: number; kind: 'normal' | 'wheel' | 'couple' }

/** 좌석마다 가로 위치(좌석 칸 단위)와 열 번호 */
export function seatDots(hall: number): { dots: Dot[]; cols: number; rows: number } {
  const def = LAYOUT[hall];
  const rowSegs = new Map<string, string>();
  for (const part of def.rows.split(';')) {
    const [letters, segs] = part.split('=');
    for (const L of letters) rowSegs.set(L, segs);
  }
  const letters = [...rowSegs.keys()].sort();
  const dots: Dot[] = [];
  letters.forEach((L, r) => {
    for (const seg of rowSegs.get(L)!.split(' ')) {
      const [range, left] = seg.split('@');
      const [a, b] = range.split('-').map(Number);
      for (let c = a; c <= b; c++) {
        const wheel = r === 0 && c >= def.wheel[0] && c <= def.wheel[1];
        dots.push({ x: parseFloat(left) / def.pitch + (c - a), r, kind: def.couple === L ? 'couple' : wheel ? 'wheel' : 'normal' });
      }
    }
  });
  const minX = Math.min(...dots.map(d => d.x));
  for (const d of dots) d.x -= minX;
  return { dots, cols: Math.max(...dots.map(d => d.x)) + 1, rows: letters.length };
}
