import { useEffect, useRef } from 'react';
import { APP_HTML } from '../appHtml';
import { buildHall } from '../hall3d';
import type { HallBridge } from '../types';

interface Props {
  /** 회차가 바뀌면 달라지는 값. 달라질 때마다 3D 화면을 새로 만든다. */
  ctxKey: string;
  active: boolean;
  makeBridge(): HallBridge;
  onReady(bridge: HallBridge | null): void;
}

/** 3D 좌석 화면을 감싼다. 안쪽은 hall3d.js 가 직접 그리므로 React 는 이 div 안을 건드리지 않는다. */
export function Seats({ ctxKey, active, makeBridge, onReady }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const bridge = useRef<HallBridge | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    el.className = '';
    el.innerHTML = APP_HTML;
    const b = makeBridge();
    bridge.current = b;
    buildHall(b);
    onReady(b);
    return () => {
      b.three?.dispose();
      bridge.current = null;
      onReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctxKey]);

  // 다른 화면에 있다가 돌아오면 크기를 다시 맞춘다
  useEffect(() => {
    if (active) bridge.current?.onSeats?.();
  }, [active, ctxKey]);

  return <div id="app" ref={host} />;
}
