import { useEffect, useRef } from 'react';
import { OceanScene } from '../game/OceanScene.ts';
import type { Vec2 } from '../../shared/types.ts';

export default function BattleField({ quality, onReady, onDrag }: {
  quality: 'low' | 'high';
  onReady: (scene: OceanScene) => void;
  onDrag: (target: Vec2 | null, stop: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef(onDrag); dragRef.current = onDrag;
  const readyRef = useRef(onReady); readyRef.current = onReady;
  useEffect(() => {
    if (!canvasRef.current) return;
    const scene = new OceanScene(canvasRef.current, quality);
    scene.onDrag = (target, stop) => dragRef.current(target, stop);
    readyRef.current(scene);
    return () => scene.dispose();
  }, [quality]);
  return <div className="battlefield"><canvas ref={canvasRef} aria-label="3D sailing battlefield" /></div>;
}
