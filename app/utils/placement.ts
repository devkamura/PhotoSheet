import type { ImageItem, PlacedImage } from '../types';

// A4用紙の設定（mm）
export const A4_W = 210;
export const A4_H = 297;
const MARGIN = 10; // 余白
const GAP = 3;     // 画像間のすきま

const AREA_W = A4_W - MARGIN * 2; // 190mm
const AREA_H = A4_H - MARGIN * 2; // 277mm

export type LayoutResult = {
  placed: PlacedImage[];
  failedIndices: number[]; // 配置できなかった画像のインデックス
};

// 上から下へ縦に積み、横は中央揃えで配置する
export function computeLayout(images: ImageItem[]): LayoutResult {
  const placed: PlacedImage[] = [];
  const failedIndices: number[] = [];

  let curY = 0;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const w = img.targetWidthMm;
    const h = img.targetHeightMm;

    // 単体でエリアに収まらない場合は配置不可
    if (w > AREA_W || h > AREA_H) {
      failedIndices.push(i);
      continue;
    }

    // 縦方向に収まらない場合は配置不可
    if (curY + h > AREA_H) {
      failedIndices.push(i);
      continue;
    }

    // 水平中央揃えで配置
    const x = MARGIN + (AREA_W - w) / 2;
    placed.push({ imageItem: img, x, y: MARGIN + curY });
    curY += h + GAP;
  }

  return { placed, failedIndices };
}
