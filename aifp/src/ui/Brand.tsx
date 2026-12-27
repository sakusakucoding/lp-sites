/** アイコンとアプリ名。アイコンは飾りなので読み上げない */
export function Brand({ large = false }: { large?: boolean }) {
  const size = large ? 72 : 32;
  return (
    <span className="brand">
      {/* eslint-disable-next-line @next/next/no-img-element -- 静的書き出しでは next/image の最適化が使えない */}
      <img src="/icon-192.png" alt="" width={size} height={size} />
      AIFP
    </span>
  );
}
