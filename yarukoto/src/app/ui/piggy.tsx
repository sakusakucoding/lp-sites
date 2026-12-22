/** 貯金箱のイラスト。drop をつけると、10円玉がスロットに落ちて、ぶたがぴょんとはねる */
export function Piggy({ yen, drop = false, className = "" }: { yen?: number; drop?: boolean; className?: string }) {
  const ln = "#3b2a2a";
  return (
    <svg className={`piggy ${drop ? "drop" : ""} ${className}`} viewBox="0 0 200 170" role="img" aria-label="貯金箱">
      {/* 落ちてくるコイン（ぶたの後ろに描いて、スロットに入るように見せる） */}
      <g className="piggy-coin">
        <circle cx="100" cy="30" r="17" fill="#ffd54a" stroke={ln} strokeWidth="4" />
        <circle cx="100" cy="30" r="11" fill="none" stroke="#e0a800" strokeWidth="2" />
        <text x="100" y="36" textAnchor="middle" fontSize="16" fontWeight="900" fill={ln} fontFamily="inherit">{yen ?? 10}</text>
      </g>
      <g className="piggy-body">
        {/* しっぽ */}
        <path d="M40 96c-12-2-16-14-8-20 6-4 10 2 6 6" fill="none" stroke={ln} strokeWidth="4" strokeLinecap="round" />
        {/* あし */}
        <rect x="64" y="124" width="22" height="30" rx="9" fill="#ff9db8" stroke={ln} strokeWidth="4" />
        <rect x="118" y="124" width="22" height="30" rx="9" fill="#ff9db8" stroke={ln} strokeWidth="4" />
        {/* みみ */}
        <path d="M122 56 134 34l16 20z" fill="#ff9db8" stroke={ln} strokeWidth="4" strokeLinejoin="round" />
        {/* からだ */}
        <ellipse cx="100" cy="98" rx="64" ry="48" fill="#ffb7cb" stroke={ln} strokeWidth="4" />
        {/* ほっぺ */}
        <ellipse cx="136" cy="104" rx="8" ry="5" fill="#ff8fb0" opacity=".7" />
        {/* はな */}
        <ellipse cx="164" cy="100" rx="17" ry="14" fill="#ff9db8" stroke={ln} strokeWidth="4" />
        <circle cx="158" cy="100" r="2.6" fill={ln} />
        <circle cx="170" cy="100" r="2.6" fill={ln} />
        {/* め */}
        <circle cx="140" cy="82" r="4.5" fill={ln} />
        <circle cx="141.5" cy="80.5" r="1.4" fill="#fff" />
        {/* スロット */}
        <rect x="78" y="56" width="44" height="8" rx="4" fill={ln} />
        {/* ハイライト */}
        <path d="M58 90c2-14 12-24 26-28" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".6" />
      </g>
    </svg>
  );
}

/** お祝いの画面用：コインが落ちて、ぶたがはねる */
export function PiggyDrop({ yen }: { yen?: number }) {
  return <Piggy yen={yen} drop className="big" />;
}
