export interface Movie {
  id: string;                   // 포스터 파일 이름 (web/posters/<id>.jpg)
  t: string;                    // 제목
  g: 'ALL' | '12' | '15' | '19';  // 관람등급
  from: number;                 // 12월 며칠부터 상영하는지
  bg: string;                   // 포스터 이미지가 없을 때 제목 카드 배경색
  s: Array<[number, string]>;   // [상영관, 시작 시간]
}

/** 지금 보고 있는 회차. tour 가 true 면 예매가 아니라 상영관 둘러보기다. */
export interface Ctx { m: number; d: number; time: string; hall: number; tour: boolean; fill: number }

export type View = 'home' | 'movies' | 'booking' | 'halls' | 'seats' | 'pay' | 'done' | 'tests';

export interface PickStats { secs: number; previews: number; picks2d: number; zones: string[] }
export interface Pending { seats: string[]; count: number; total: number; stats?: PickStats }
export interface Booking {
  no: string; title: string; when: string; hall: string;
  seats: string[]; count: number; total: number; shot?: string;
}
export interface TestRow {
  when: string; title: string; hall: string; seats: string; zones: string;
  secs: number; previews: number; picks2d: number;
}

/** 3D 좌석 화면이 바깥에 내놓는 기능 */
export interface Hall3D {
  holdLeft(): number;                           // 선점이 끝나기까지 남은 밀리초
  confirm(): { shot: string } | null;           // 예매 확정 표시 + 좌석 시점 이미지
  dispose(): void;
  book?: () => Promise<{ bookingNo: string }>;  // 서버에 연결됐을 때만 있다
}

/** React 쪽과 3D 좌석 화면(hall3d.js)이 주고받는 통로 */
export interface HallBridge {
  ctx: Ctx;
  api: string;
  client: string;
  readonly view: View;
  showKey(): string;
  movieTitle(): string;
  /** 스크린에 띄울 그림: 예매 중이면 그 영화, 둘러보기면 그 관에서 상영하는 첫 영화의 포스터 아트 */
  screenArt(): string;
  dateLabel(): string;
  seedExtra(): number;
  fillK(): number;
  toPay(p: Pending): void;
  go(v: View): void;
  three: Hall3D | null;
  onSeats: (() => void) | null;
}
