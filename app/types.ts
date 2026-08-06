// クロップ領域（0〜100のパーセント）
export type CropPercent = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

// 各画像の状態
export type ImageItem = {
  id: string;
  file: File;
  url: string;           // ObjectURL
  naturalWidth: number;
  naturalHeight: number;
  crop: CropPercent;
  targetWidthMm: number;  // 配置サイズ（mm）
  targetHeightMm: number;
};

// A4上に配置された画像
export type PlacedImage = {
  imageItem: ImageItem;
  x: number; // mm（A4左端からの距離）
  y: number; // mm（A4上端からの距離）
};
