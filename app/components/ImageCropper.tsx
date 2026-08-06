'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import type { CropPercent } from '../types';

// 8つのハンドル識別子
type Handle = 'tl' | 'tc' | 'tr' | 'ml' | 'mr' | 'bl' | 'bc' | 'br';

type Props = {
  imageUrl: string;
  initialCrop: CropPercent;
  onConfirm: (crop: CropPercent) => void;
  onCancel: () => void;
};

const CURSOR_MAP: Record<Handle, string> = {
  tl: 'nw-resize', tc: 'n-resize',  tr: 'ne-resize',
  ml: 'w-resize',                    mr: 'e-resize',
  bl: 'sw-resize', bc: 's-resize',  br: 'se-resize',
};

// クロップ枠の最小サイズ（%）
const MIN_CROP = 5;

export default function ImageCropper({ imageUrl, initialCrop, onConfirm, onCancel }: Props) {
  const [crop, setCrop] = useState<CropPercent>(initialCrop);
  const draggingRef = useRef<Handle | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // クライアント座標 → コンテナ内パーセント変換
  const toPercent = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { px: 0, py: 0 };
    return {
      px: Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)),
      py: Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100)),
    };
  }, []);

  // グローバルポインタイベントでドラッグを追跡
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const { px, py } = toPercent(e.clientX, e.clientY);
      const h = draggingRef.current;

      setCrop(prev => {
        const n = { ...prev };
        // 左端ハンドル
        if (h === 'tl' || h === 'ml' || h === 'bl') {
          n.left = Math.max(0, Math.min(px, prev.right - MIN_CROP));
        }
        // 右端ハンドル
        if (h === 'tr' || h === 'mr' || h === 'br') {
          n.right = Math.min(100, Math.max(px, prev.left + MIN_CROP));
        }
        // 上端ハンドル
        if (h === 'tl' || h === 'tc' || h === 'tr') {
          n.top = Math.max(0, Math.min(py, prev.bottom - MIN_CROP));
        }
        // 下端ハンドル
        if (h === 'bl' || h === 'bc' || h === 'br') {
          n.bottom = Math.min(100, Math.max(py, prev.top + MIN_CROP));
        }
        return n;
      });
    };
    const onUp = () => { draggingRef.current = null; };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [toPercent]);

  const startDrag = (handle: Handle) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = handle;
  };

  // 各ハンドルの位置
  const cx = (crop.left + crop.right) / 2;
  const cy = (crop.top + crop.bottom) / 2;
  const handles: Array<{ id: Handle; left: number; top: number }> = [
    { id: 'tl', left: crop.left, top: crop.top },
    { id: 'tc', left: cx,        top: crop.top },
    { id: 'tr', left: crop.right, top: crop.top },
    { id: 'ml', left: crop.left, top: cy },
    { id: 'mr', left: crop.right, top: cy },
    { id: 'bl', left: crop.left, top: crop.bottom },
    { id: 'bc', left: cx,        top: crop.bottom },
    { id: 'br', left: crop.right, top: crop.bottom },
  ];

  return (
    <div
      className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4"
      style={{ touchAction: 'none' }}
    >
      <div className="w-full max-w-2xl flex flex-col gap-4">
        <h2 className="text-white text-center text-lg font-semibold tracking-wide">
          トリミング
        </h2>

        {/* 画像 + クロップUI */}
        {/* overflow-hidden を外してハンドルが端でクリップされないようにする */}
        <div
          ref={containerRef}
          className="relative select-none"
          style={{ touchAction: 'none', userSelect: 'none' }}
        >
          <img src={imageUrl} alt="" className="w-full h-auto block rounded-lg" draggable={false} />

          {/* クロップ外を暗くするオーバーレイ（4辺） */}
          <div className="absolute inset-x-0 top-0 bg-black/60 pointer-events-none"
               style={{ height: `${crop.top}%` }} />
          <div className="absolute inset-x-0 bottom-0 bg-black/60 pointer-events-none"
               style={{ height: `${100 - crop.bottom}%` }} />
          <div className="absolute left-0 bg-black/60 pointer-events-none"
               style={{ top: `${crop.top}%`, bottom: `${100 - crop.bottom}%`, width: `${crop.left}%` }} />
          <div className="absolute right-0 bg-black/60 pointer-events-none"
               style={{ top: `${crop.top}%`, bottom: `${100 - crop.bottom}%`, width: `${100 - crop.right}%` }} />

          {/* クロップ枠（白い境界線 + 3x3グリッド） */}
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${crop.left}%`,
              top: `${crop.top}%`,
              width: `${crop.right - crop.left}%`,
              height: `${crop.bottom - crop.top}%`,
              border: '2px solid rgba(255,255,255,0.9)',
              boxSizing: 'border-box',
            }}
          >
            {/* 補助グリッド線 */}
            <div className="absolute inset-0" style={{
              backgroundImage: [
                'linear-gradient(to right, rgba(255,255,255,0.25) 1px, transparent 1px)',
                'linear-gradient(to bottom, rgba(255,255,255,0.25) 1px, transparent 1px)',
              ].join(', '),
              backgroundSize: '33.33% 33.33%',
            }} />
          </div>

          {/* ドラッグハンドル（iPhoneスタイルのL字形コーナー + 辺バー） */}
          {handles.map(({ id, left, top }) => {
            const isL = id.includes('l');
            const isR = id.includes('r');
            const isT = id.startsWith('t');
            const isB = id.startsWith('b');
            const isCorner = (isL || isR) && (isT || isB);

            return (
              <div
                key={id}
                className="absolute"
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  transform: 'translate(-50%, -50%)',
                  width: 32,
                  height: 32,
                  cursor: CURSOR_MAP[id],
                  zIndex: 20,
                  touchAction: 'none',
                }}
                onPointerDown={startDrag(id)}
              >
                {/* L字形コーナーハンドル */}
                {isCorner && isT && isL && (
                  <>
                    <div className="absolute bg-white" style={{ top: '50%', left: '50%', width: 18, height: 3, transform: 'translateY(-50%)' }} />
                    <div className="absolute bg-white" style={{ top: '50%', left: '50%', width: 3, height: 18, transform: 'translateX(-50%)' }} />
                  </>
                )}
                {isCorner && isT && isR && (
                  <>
                    <div className="absolute bg-white" style={{ top: '50%', right: '50%', width: 18, height: 3, transform: 'translateY(-50%)' }} />
                    <div className="absolute bg-white" style={{ top: '50%', right: '50%', width: 3, height: 18, transform: 'translateX(50%)' }} />
                  </>
                )}
                {isCorner && isB && isL && (
                  <>
                    <div className="absolute bg-white" style={{ bottom: '50%', left: '50%', width: 18, height: 3, transform: 'translateY(50%)' }} />
                    <div className="absolute bg-white" style={{ bottom: '50%', left: '50%', width: 3, height: 18, transform: 'translateX(-50%)' }} />
                  </>
                )}
                {isCorner && isB && isR && (
                  <>
                    <div className="absolute bg-white" style={{ bottom: '50%', right: '50%', width: 18, height: 3, transform: 'translateY(50%)' }} />
                    <div className="absolute bg-white" style={{ bottom: '50%', right: '50%', width: 3, height: 18, transform: 'translateX(50%)' }} />
                  </>
                )}
                {/* 辺中央バーハンドル */}
                {id === 'tc' && <div className="absolute bg-white rounded-full" style={{ top: '50%', left: '50%', width: 28, height: 4, transform: 'translate(-50%, -50%)' }} />}
                {id === 'bc' && <div className="absolute bg-white rounded-full" style={{ top: '50%', left: '50%', width: 28, height: 4, transform: 'translate(-50%, -50%)' }} />}
                {id === 'ml' && <div className="absolute bg-white rounded-full" style={{ top: '50%', left: '50%', width: 4, height: 28, transform: 'translate(-50%, -50%)' }} />}
                {id === 'mr' && <div className="absolute bg-white rounded-full" style={{ top: '50%', left: '50%', width: 4, height: 28, transform: 'translate(-50%, -50%)' }} />}
              </div>
            );
          })}
        </div>

        <div className="flex justify-center gap-4">
          <button
            onClick={onCancel}
            className="px-8 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl font-medium transition-colors"
          >
            キャンセル
          </button>
          <button
            onClick={() => onConfirm(crop)}
            className="px-8 py-2.5 bg-blue-500 hover:bg-blue-600 text-white rounded-xl font-medium transition-colors"
          >
            確定
          </button>
        </div>
      </div>
    </div>
  );
}
