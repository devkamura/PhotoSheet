'use client';

import { useState, useCallback, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faImage, faCropSimple, faTrash, faLock, faLockOpen,
  faFilePdf, faPrint, faEye, faXmark, faUpload, faSpinner,
  faTrashCan, faChevronDown, faChevronUp, faGripVertical, faRotateLeft,
} from '@fortawesome/free-solid-svg-icons';
import type { ImageItem, CropPercent } from './types';
import ImageCropper from './components/ImageCropper';
import A4Preview from './components/A4Preview';
import { computeLayout } from './utils/placement';

const DEFAULT_CROP: CropPercent = { left: 0, top: 0, right: 100, bottom: 100 };
const SCREEN_DPI = 96;
const A4_AREA_W_MM = 190;
const A4_AREA_H_MM = 277;

function calcDefaultSizeMm(naturalW: number, naturalH: number): { w: number; h: number } {
  let w = naturalW * 25.4 / SCREEN_DPI;
  let h = naturalH * 25.4 / SCREEN_DPI;
  if (w > A4_AREA_W_MM || h > A4_AREA_H_MM) {
    const scale = Math.min(A4_AREA_W_MM / w, A4_AREA_H_MM / h);
    w *= scale;
    h *= scale;
  }
  return { w, h };
}

function cropAspect(img: ImageItem): number {
  const w = img.naturalWidth * (img.crop.right - img.crop.left) / 100;
  const h = img.naturalHeight * (img.crop.bottom - img.crop.top) / 100;
  return w / h;
}

async function cropToDataUrl(item: ImageItem): Promise<string> {
  const { crop, naturalWidth, naturalHeight, url } = item;
  const sx = Math.round(naturalWidth * crop.left / 100);
  const sy = Math.round(naturalHeight * crop.top / 100);
  const sw = Math.round(naturalWidth * (crop.right - crop.left) / 100);
  const sh = Math.round(naturalHeight * (crop.bottom - crop.top) / 100);
  const canvas = document.createElement('canvas');
  canvas.width = sw; canvas.height = sh;
  const ctx = canvas.getContext('2d')!;
  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => { ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); resolve(); };
    img.onerror = reject;
    img.src = url;
  });
  return canvas.toDataURL('image/jpeg', 0.92);
}

export default function Home() {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [cropTargetId, setCropTargetId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [bulkWidth, setBulkWidth] = useState('');
  const [bulkHeight, setBulkHeight] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((files: FileList | File[]) => {
    Array.from(files).filter(f => f.type.startsWith('image/')).forEach(file => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const { w, h } = calcDefaultSizeMm(img.naturalWidth, img.naturalHeight);
        setImages(prev => [...prev, {
          id: crypto.randomUUID(), file, url,
          naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
          crop: DEFAULT_CROP, targetWidthMm: w, targetHeightMm: h,
        }]);
      };
      img.src = url;
    });
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false); addFiles(e.dataTransfer.files);
  };

  const handleCropConfirm = (crop: CropPercent) => {
    if (!cropTargetId) return;
    setImages(prev => prev.map(img => {
      if (img.id !== cropTargetId) return img;
      const cropW = img.naturalWidth * (crop.right - crop.left) / 100;
      const cropH = img.naturalHeight * (crop.bottom - crop.top) / 100;
      return { ...img, crop, targetHeightMm: img.targetWidthMm / (cropW / cropH) };
    }));
    setCropTargetId(null);
  };

  const updateSize = (id: string, w: number, h: number) =>
    setImages(prev => prev.map(img => img.id === id ? { ...img, targetWidthMm: w, targetHeightMm: h } : img));

  const removeImage = (id: string) => {
    setImages(prev => { const t = prev.find(i => i.id === id); if (t) URL.revokeObjectURL(t.url); return prev.filter(i => i.id !== id); });
  };

  const removeAllImages = () => {
    setImages(prev => { prev.forEach(i => URL.revokeObjectURL(i.url)); return []; });
    setExpandedIds(new Set());
  };

  // クロップ後のサイズを基準にデフォルト配置サイズへリセット
  const defaultSizeFor = (img: ImageItem) => {
    const cropW = img.naturalWidth * (img.crop.right - img.crop.left) / 100;
    const cropH = img.naturalHeight * (img.crop.bottom - img.crop.top) / 100;
    return calcDefaultSizeMm(cropW, cropH);
  };

  const resetSize = (id: string) =>
    setImages(prev => prev.map(img => {
      if (img.id !== id) return img;
      const { w, h } = defaultSizeFor(img);
      return { ...img, targetWidthMm: w, targetHeightMm: h };
    }));

  const resetAllSizes = () =>
    setImages(prev => prev.map(img => {
      const { w, h } = defaultSizeFor(img);
      return { ...img, targetWidthMm: w, targetHeightMm: h };
    }));

  // 並び替えドラッグ&ドロップ
  // dataTransfer にIDを持たせることでReact状態の非同期更新問題を回避する
  const handleCardDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggingId(id);
  };
  const handleCardDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (id !== draggingId) setDragOverId(id);
  };
  const handleCardDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const fromId = e.dataTransfer.getData('text/plain');
    if (fromId && fromId !== targetId) {
      setImages(prev => {
        const from = prev.findIndex(i => i.id === fromId);
        const to = prev.findIndex(i => i.id === targetId);
        if (from === -1 || to === -1) return prev;
        const next = [...prev];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        return next;
      });
    }
    setDraggingId(null);
    setDragOverId(null);
  };
  const handleCardDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // 幅を統一（各画像の縦横比を維持して高さ自動計算）
  const applyBulkWidth = () => {
    const w = Math.max(1, Math.min(A4_AREA_W_MM, Number(bulkWidth)));
    if (!w) return;
    setImages(prev => prev.map(img => ({ ...img, targetWidthMm: w, targetHeightMm: w / cropAspect(img) })));
  };

  // 高さを統一（各画像の縦横比を維持して幅自動計算）
  const applyBulkHeight = () => {
    const h = Math.max(1, Math.min(A4_AREA_H_MM, Number(bulkHeight)));
    if (!h) return;
    setImages(prev => prev.map(img => ({ ...img, targetWidthMm: h * cropAspect(img), targetHeightMm: h })));
  };

  const handleDownloadPdf = async () => {
    const { placed } = computeLayout(images);
    if (placed.length === 0) return;
    setIsPdfLoading(true);
    try {
      const jsPDF = (await import('jspdf')).default;
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      for (const { imageItem, x, y } of placed) {
        const dataUrl = await cropToDataUrl(imageItem);
        pdf.addImage(dataUrl, 'JPEG', x, y, imageItem.targetWidthMm, imageItem.targetHeightMm);
      }
      pdf.save('photsheet.pdf');
    } finally { setIsPdfLoading(false); }
  };

  const cropTarget = images.find(img => img.id === cropTargetId);
  const previewTarget = images.find(img => img.id === previewId);
  const { placed, failedIndices } = computeLayout(images);

  return (
    <>
      {cropTarget && (
        <ImageCropper
          imageUrl={cropTarget.url} initialCrop={cropTarget.crop}
          onConfirm={handleCropConfirm} onCancel={() => setCropTargetId(null)}
        />
      )}
      {previewTarget && (
        <ImagePreviewModal image={previewTarget} onClose={() => setPreviewId(null)} />
      )}

      {/* 印刷専用エリア */}
      <div id="print-area" className="hidden">
        <A4Preview images={images} printMode />
      </div>

      <div className="h-screen flex flex-col print:hidden">
        {/* ヘッダー */}
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex-shrink-0">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900">PhotSheet</h1>
            {images.length > 0 && (
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-800 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <FontAwesomeIcon icon={faPrint} /> 印刷
                </button>
                <button
                  onClick={handleDownloadPdf}
                  disabled={isPdfLoading || placed.length === 0}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  {isPdfLoading ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faFilePdf} />}
                  {isPdfLoading ? '生成中...' : 'PDFダウンロード'}
                </button>
              </div>
            )}
          </div>
        </header>

        {/* メインコンテンツ（2カラム） */}
        <div className="flex flex-1 overflow-hidden">

          {/* 左パネル（編集） */}
          <div className="w-[380px] flex-shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50">
            <div className="p-4 space-y-3">

              {/* コンパクトアップロードエリア */}
              <div
                className={`flex items-center gap-3 border-2 border-dashed rounded-xl px-4 py-3 cursor-pointer transition-colors text-sm
                  ${isDragging ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-gray-300 hover:border-blue-400 bg-white text-gray-600'}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                <FontAwesomeIcon icon={isDragging ? faUpload : faImage} className="text-lg flex-shrink-0" />
                <span>画像を追加（ドラッグ or クリック）</span>
                <input ref={fileInputRef} type="file" multiple accept="image/*" onChange={handleFileChange} className="hidden" />
              </div>

              {/* 一括サイズ変更 */}
              {images.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">一括サイズ変更</p>

                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600 w-16 flex-shrink-0">幅を統一</span>
                    <input
                      type="number" value={bulkWidth} min={1} max={190} step={0.5}
                      onChange={e => setBulkWidth(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && applyBulkWidth()}
                      placeholder="例: 165"
                      className="flex-1 border border-gray-300 bg-white text-gray-900 rounded-md px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <span className="text-xs text-gray-400 flex-shrink-0">mm</span>
                    <button
                      onClick={applyBulkWidth}
                      disabled={!bulkWidth}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs rounded-lg transition-colors flex-shrink-0"
                    >
                      適用
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600 w-16 flex-shrink-0">高さを統一</span>
                    <input
                      type="number" value={bulkHeight} min={1} max={277} step={0.5}
                      onChange={e => setBulkHeight(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && applyBulkHeight()}
                      placeholder="例: 95"
                      className="flex-1 border border-gray-300 bg-white text-gray-900 rounded-md px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    <span className="text-xs text-gray-400 flex-shrink-0">mm</span>
                    <button
                      onClick={applyBulkHeight}
                      disabled={!bulkHeight}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs rounded-lg transition-colors flex-shrink-0"
                    >
                      適用
                    </button>
                  </div>

                  <p className="text-xs text-gray-400">各画像の縦横比を保ったまま変更します</p>

                  <div className="pt-1 border-t border-gray-100">
                    <button
                      onClick={resetAllSizes}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition-colors w-full justify-center"
                    >
                      <FontAwesomeIcon icon={faRotateLeft} />
                      全画像をデフォルトサイズに戻す
                    </button>
                  </div>
                </div>
              )}

              {/* 画像一覧ヘッダー */}
              {images.length > 0 && (
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs text-gray-500">{images.length}枚の画像</span>
                  <button
                    onClick={removeAllImages}
                    className="flex items-center gap-1.5 text-xs px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition-colors"
                  >
                    <FontAwesomeIcon icon={faTrashCan} /> 全削除
                  </button>
                </div>
              )}

              {/* 画像カード（アコーディオン） */}
              {images.map((img, idx) => (
                <ImageCard
                  key={img.id}
                  image={img}
                  index={idx + 1}
                  isExpanded={expandedIds.has(img.id)}
                  isDragging={draggingId === img.id}
                  isDragOver={dragOverId === img.id && draggingId !== img.id}
                  onToggleExpand={() => toggleExpand(img.id)}
                  onPreview={() => setPreviewId(img.id)}
                  onCrop={() => setCropTargetId(img.id)}
                  onRemove={() => removeImage(img.id)}
                  onSizeChange={(w, h) => updateSize(img.id, w, h)}
                  onResetSize={() => resetSize(img.id)}
                  onDragStart={e => handleCardDragStart(e, img.id)}
                  onDragOver={e => handleCardDragOver(e, img.id)}
                  onDrop={e => handleCardDrop(e, img.id)}
                  onDragEnd={handleCardDragEnd}
                />
              ))}

              {images.length === 0 && (
                <div className="text-center py-16 text-gray-400 text-sm">
                  <FontAwesomeIcon icon={faImage} className="text-4xl mb-3 block" />
                  画像をアップロードしてください
                </div>
              )}
            </div>
          </div>

          {/* 右パネル（A4プレビュー常時表示） */}
          <div className="flex-1 overflow-auto bg-gray-100 flex flex-col items-center py-6 px-4 gap-4">
            {images.length > 0 ? (
              <>
                <div className="text-sm text-gray-500">
                  配置: {placed.length}枚
                  {failedIndices.length > 0 && (
                    <span className="ml-2 text-amber-600 font-medium">/ {failedIndices.length}枚が配置不可</span>
                  )}
                </div>
                <A4Preview images={images} scale={0.5} />
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
                <div className="text-center">
                  <FontAwesomeIcon icon={faImage} className="text-5xl mb-3 block opacity-30" />
                  <p>A4プレビューがここに表示されます</p>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
}

// ---- 画像プレビューモーダル ----
function ImagePreviewModal({ image, onClose }: { image: ImageItem; onClose: () => void }) {
  const { crop } = image;
  const cropWRatio = (crop.right - crop.left) / 100;
  const cropHRatio = (crop.bottom - crop.top) / 100;
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="relative max-w-4xl rounded-xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-10 w-9 h-9 flex items-center justify-center bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
        <div className="overflow-hidden" style={{ maxWidth: '80vw', maxHeight: '80vh' }}>
          <div className="relative" style={{ paddingTop: `${(cropHRatio / cropWRatio) * 100}%` }}>
            <img
              src={image.url} alt="プレビュー"
              style={{
                position: 'absolute',
                top: `${-crop.top / cropHRatio}%`, left: `${-crop.left / cropWRatio}%`,
                width: `${100 / cropWRatio}%`, height: `${100 / cropHRatio}%`,
                maxWidth: 'none',
              }}
            />
          </div>
        </div>
        <div className="bg-black/70 text-white text-xs px-4 py-2 flex gap-4">
          <span>{image.file.name}</span>
          <span>{image.naturalWidth} × {image.naturalHeight} px</span>
          <span>
            クロップ後 {Math.round(image.naturalWidth * (crop.right - crop.left) / 100)} ×{' '}
            {Math.round(image.naturalHeight * (crop.bottom - crop.top) / 100)} px
          </span>
        </div>
      </div>
    </div>
  );
}

// ---- 画像カード（アコーディオン＋ドラッグ並び替え） ----
type ImageCardProps = {
  image: ImageItem; index: number;
  isExpanded: boolean; onToggleExpand: () => void;
  isDragging?: boolean; isDragOver?: boolean;
  onPreview: () => void; onCrop: () => void; onRemove: () => void;
  onSizeChange: (w: number, h: number) => void;
  onResetSize: () => void;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onDragEnd?: () => void;
};

function ImageCard({ image, index, isExpanded, onToggleExpand, isDragging, isDragOver, onPreview, onCrop, onRemove, onSizeChange, onResetSize, onDragStart, onDragOver, onDrop, onDragEnd }: ImageCardProps) {
  const [lockAspect, setLockAspect] = useState(true);
  const aspect = cropAspect(image);

  const handleWidthChange = (v: number) => {
    const w = Math.max(1, Math.min(A4_AREA_W_MM, v));
    onSizeChange(w, lockAspect ? w / aspect : image.targetHeightMm);
  };
  const handleHeightChange = (v: number) => {
    const h = Math.max(1, Math.min(A4_AREA_H_MM, v));
    onSizeChange(lockAspect ? h * aspect : image.targetWidthMm, h);
  };

  const cropWRatio = (image.crop.right - image.crop.left) / 100;
  const cropHRatio = (image.crop.bottom - image.crop.top) / 100;

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`bg-white rounded-xl border overflow-hidden shadow-sm transition-all duration-150
        ${isDragging ? 'opacity-40 scale-[0.98]' : ''}
        ${isDragOver ? 'border-blue-400 border-2 shadow-md' : 'border-gray-200'}
      `}
    >
      {/* カードヘッダー行 */}
      <div className="flex items-center gap-2 p-3">
        {/* ドラッグハンドル */}
        <div className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-400 flex-shrink-0 px-0.5 select-none">
          <FontAwesomeIcon icon={faGripVertical} />
        </div>
        {/* サムネイル（クリックでプレビュー） */}
        <div
          className="w-16 h-10 rounded overflow-hidden flex-shrink-0 cursor-pointer relative group bg-gray-100"
          onClick={onPreview}
        >
          <img
            src={image.url} alt={`画像${index}`} draggable={false}
            style={{
              position: 'absolute',
              width: `${100 / cropWRatio}%`, height: `${100 / cropHRatio}%`,
              left: `${-image.crop.left / cropWRatio}%`, top: `${-image.crop.top / cropHRatio}%`,
              maxWidth: 'none',
            }}
          />
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
            <FontAwesomeIcon icon={faEye} className="text-white opacity-0 group-hover:opacity-100 transition-opacity text-sm" />
          </div>
        </div>

        {/* 画像番号＋サイズ */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-700">画像 {index}</p>
          <p className="text-xs text-gray-400">
            {Math.round(image.targetWidthMm * 10) / 10} × {Math.round(image.targetHeightMm * 10) / 10} mm
          </p>
        </div>

        {/* 操作ボタン */}
        <button onClick={onCrop} title="トリミング"
          className="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors">
          <FontAwesomeIcon icon={faCropSimple} className="text-sm" />
        </button>
        <button onClick={onRemove} title="削除"
          className="w-8 h-8 flex items-center justify-center rounded-lg bg-red-50 hover:bg-red-100 text-red-500 transition-colors">
          <FontAwesomeIcon icon={faTrash} className="text-sm" />
        </button>
        <button onClick={onToggleExpand} title={isExpanded ? '閉じる' : 'サイズ変更'}
          className="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-500 transition-colors">
          <FontAwesomeIcon icon={isExpanded ? faChevronUp : faChevronDown} className="text-sm" />
        </button>
      </div>

      {/* アコーディオン（サイズ変更） */}
      {isExpanded && (
        <div className="border-t border-gray-100 px-3 pb-3 pt-2 bg-gray-50 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500 font-medium">サイズ変更</p>
            <button
              onClick={onResetSize}
              title="デフォルトサイズに戻す"
              className="flex items-center gap-1 text-xs px-2 py-1 bg-gray-100 hover:bg-gray-200 text-gray-500 rounded-md transition-colors"
            >
              <FontAwesomeIcon icon={faRotateLeft} />
              リセット
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1">
              <span className="text-gray-500 text-xs font-medium w-4">幅</span>
              <input
                type="number" value={Math.round(image.targetWidthMm * 10) / 10}
                min={1} max={190} step={0.5}
                onChange={e => handleWidthChange(Number(e.target.value))}
                className="w-[68px] border border-gray-300 bg-white text-gray-900 rounded-md px-2 py-1.5 text-center text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <span className="text-gray-400 text-xs">mm</span>
            </div>
            <button
              onClick={() => setLockAspect(!lockAspect)}
              title={lockAspect ? '縦横比ロック中' : '縦横比フリー'}
              className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${lockAspect ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-400'}`}
            >
              <FontAwesomeIcon icon={lockAspect ? faLock : faLockOpen} className="text-sm" />
            </button>
            <div className="flex items-center gap-1">
              <span className="text-gray-500 text-xs font-medium w-4">高</span>
              <input
                type="number" value={Math.round(image.targetHeightMm * 10) / 10}
                min={1} max={277} step={0.5}
                onChange={e => handleHeightChange(Number(e.target.value))}
                className="w-[68px] border border-gray-300 bg-white text-gray-900 rounded-md px-2 py-1.5 text-center text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
              <span className="text-gray-400 text-xs">mm</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
