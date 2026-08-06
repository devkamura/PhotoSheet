// ===== ルートページ =====
// 環境構築直後のプレースホルダー。今後、要件確定後に実際の画面へ差し替える。
export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-zinc-50 px-6 text-center dark:bg-black">
      <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
        PhotSheet
      </h1>
      <p className="max-w-md text-zinc-600 dark:text-zinc-400">
        環境構築が完了しました。ここから機能を実装していきます。
      </p>
    </div>
  );
}
