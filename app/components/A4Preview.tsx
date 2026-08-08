'use client';

import { useMemo } from 'react';
import type { ImageItem } from '../types';
import { computeLayout, A4_W, A4_H } from '../utils/placement';

// 96dpi換算: 1mm = 96/25.4px
const MM_TO_PX = 96 / 25.4;

type Props = {
  images: ImageItem[];
  scale?: number;       // 画面表示用スケール（デフォルト0.5）
  printMode?: boolean;  // trueのときmm単位でレンダリング（実寸印刷用）
};

export default function A4Preview({ images, scale = 0.5, printMode = false }: Props) {
  const { placed, failedIndices } = useMemo(() => computeLayout(images), [images]);

  if (printMode) {
    // 印刷専用：CSSのmm単位で実寸レンダリング
    return (
      <div
        style={{
          position: 'relative',
          width: `${A4_W}mm`,
          height: `${A4_H}mm`,
          backgroundColor: 'white',
          overflow: 'hidden',
        }}
      >
        {placed.map(({ imageItem, x, y }) => (
          <CroppedImagePrint key={imageItem.id} item={imageItem} x={x} y={y} />
        ))}
      </div>
    );
  }

  // 画面表示用：pxスケールでレンダリング
  return (
    <div className="flex flex-col items-center gap-6">
      <div className="overflow-auto rounded shadow-2xl">
        <div
          className="relative bg-white"
          style={{
            width: A4_W * MM_TO_PX * scale,
            height: A4_H * MM_TO_PX * scale,
          }}
        >
          {placed.map(({ imageItem, x, y }) => (
            <CroppedImagePreview
              key={imageItem.id}
              item={imageItem}
              x={x * MM_TO_PX * scale}
              y={y * MM_TO_PX * scale}
              w={imageItem.targetWidthMm * MM_TO_PX * scale}
              h={imageItem.targetHeightMm * MM_TO_PX * scale}
            />
          ))}
        </div>
      </div>

      {/* 配置できなかった画像の警告 */}
      {failedIndices.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 max-w-lg w-full">
          <div className="flex items-start gap-3">
            <span className="text-amber-500 text-xl mt-0.5">⚠</span>
            <div>
              <p className="font-semibold text-amber-800">
                以下の画像は用紙に配置できません
              </p>
              <ul className="mt-2 space-y-1">
                {failedIndices.map(i => (
                  <li key={i} className="text-amber-700 text-sm">
                    画像 {i + 1}（
                    {Math.round(images[i].targetWidthMm * 10) / 10}mm ×{' '}
                    {Math.round(images[i].targetHeightMm * 10) / 10}mm
                    ）— 用紙の空きスペースが不足しています
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-amber-600">
                サイズを小さくするか、画像の順番を変えてください。
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 画面表示用クロップ適用画像
function CroppedImagePreview({
  item, x, y, w, h,
}: {
  item: ImageItem; x: number; y: number; w: number; h: number;
}) {
  const { crop } = item;
  const cropWRatio = (crop.right - crop.left) / 100;
  const cropHRatio = (crop.bottom - crop.top) / 100;

  // コンテナ(w×h)に対して画像全体を拡大表示し、クロップ部分だけを見せる
  const imgFullW = w / cropWRatio;
  const imgFullH = h / cropHRatio;
  const imgLeft = -(crop.left / 100) * imgFullW;
  const imgTop = -(crop.top / 100) * imgFullH;

  return (
    <div className="absolute overflow-hidden" style={{ left: x, top: y, width: w, height: h }}>
      <img
        src={item.url}
        alt=""
        style={{
          position: 'absolute',
          left: imgLeft,
          top: imgTop,
          width: imgFullW,
          height: imgFullH,
          // TailwindのPreflight（img { max-width: 100% }）がクロップ拡大表示を阻害するため無効化
          maxWidth: 'none',
        }}
        draggable={false}
      />
    </div>
  );
}

// 印刷専用クロップ適用画像（mm単位）
function CroppedImagePrint({ item, x, y }: { item: ImageItem; x: number; y: number }) {
  const { crop } = item;
  const cropWRatio = (crop.right - crop.left) / 100;
  const cropHRatio = (crop.bottom - crop.top) / 100;

  const wMm = item.targetWidthMm;
  const hMm = item.targetHeightMm;
  const imgFullWMm = wMm / cropWRatio;
  const imgFullHMm = hMm / cropHRatio;
  const imgLeftMm = -(crop.left / 100) * imgFullWMm;
  const imgTopMm = -(crop.top / 100) * imgFullHMm;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${x}mm`,
        top: `${y}mm`,
        width: `${wMm}mm`,
        height: `${hMm}mm`,
        overflow: 'hidden',
      }}
    >
      <img
        src={item.url}
        alt=""
        style={{
          position: 'absolute',
          left: `${imgLeftMm}mm`,
          top: `${imgTopMm}mm`,
          width: `${imgFullWMm}mm`,
          height: `${imgFullHMm}mm`,
          maxWidth: 'none',
        }}
      />
    </div>
  );
}
