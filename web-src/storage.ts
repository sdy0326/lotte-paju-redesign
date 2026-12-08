import type { TestRow } from './types';

export function load<T>(key: string): T | null {
  try { const v = sessionStorage.getItem(key); return v ? JSON.parse(v) as T : null; } catch { return null; }
}
export function save(key: string, value: unknown): boolean {
  try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export function drop(key: string): void {
  try { sessionStorage.removeItem(key); } catch { /* 저장소를 못 쓰는 환경 */ }
}

/** 탭마다 다른 값. 서버가 "누가 잡은 좌석인지" 구분하는 데 쓴다. */
export function clientId(): string {
  let id = load<string>('lc-client');
  if (!id) { id = 'c-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); save('lc-client', id); }
  return id;
}

/* 사용성 테스트 기록은 탭을 닫아도 남도록 localStorage 에 둔다 */
export function loadTests(): TestRow[] {
  try { return JSON.parse(localStorage.getItem('lc-tests') || '[]') as TestRow[]; } catch { return []; }
}
export function saveTests(rows: TestRow[]): void {
  try { localStorage.setItem('lc-tests', JSON.stringify(rows)); } catch { /* 무시 */ }
}
