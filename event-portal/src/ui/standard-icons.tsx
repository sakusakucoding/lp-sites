import type { Color } from "@/lib/model";

// 標準アイコン18種。どれも 100×100 で、背景 = 選んだ色、絵 = 白、細部 = その色のこい色と淡い色で描く。
// 絵柄ごとに画像ファイルは作らず、参加者には絵柄の番号と色の番号だけを保存する。
// 番号は DB に入るので、並べ替えたり差し替えたりしない（増やすときは末尾に足し、DB の check も広げる）。

type Draw = (c: Color) => React.ReactNode;

const eyes = (c: Color, y: number, dx: number, r = 4.6) => (
  <g fill={c.ink}>
    <circle cx={50 - dx} cy={y} r={r} />
    <circle cx={50 + dx} cy={y} r={r} />
  </g>
);
const cheeks = (c: Color, y: number, dx: number) => (
  <g fill={c.main} opacity=".38">
    <ellipse cx={50 - dx} cy={y} rx="5.4" ry="3.8" />
    <ellipse cx={50 + dx} cy={y} rx="5.4" ry="3.8" />
  </g>
);
const stroke = (c: Color, w = 3) => ({ fill: "none", stroke: c.ink, strokeWidth: w, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
/** 鼻の下の「ω」の口 */
const muzzle = (c: Color, y: number) => <path d={`M42 ${y}q0 5 4 5t4-5q0 5 4 5t4-5`} {...stroke(c, 2.8)} />;

export const STANDARD_ICONS: { name: string; draw: Draw }[] = [
  {
    name: "ねこ",
    draw: (c) => (
      <>
        <path d="M21 45 22 21q.5-6 6-3l13 9q9-2 18 0l13-9q5.5-3 6 3l1 24q5 8 5 16 0 24-34 24T16 61q0-8 5-16Z" fill="#fff" />
        <path d="m27 36 .6-9q.2-2.5 2.2-1.2l7 5Zm46 0-.6-9q-.2-2.5-2.2-1.2l-7 5Z" fill={c.main} opacity=".55" />
        {eyes(c, 55, 15)}
        {cheeks(c, 65, 24)}
        <path d="M46.5 61h7L50 65Z" fill={c.ink} stroke={c.ink} strokeWidth="1.5" strokeLinejoin="round" />
        {muzzle(c, 66)}
      </>
    ),
  },
  {
    name: "いぬ",
    draw: (c) => (
      <>
        <path d="M50 20c20 0 30 12 30 34 0 20-12 31-30 31S20 74 20 54c0-22 10-34 30-34Z" fill="#fff" />
        <path d="M30 24c-13-5-22 6-21 22 .6 11 5 18 11 17 8-1 6-14 9-24 1.5-5 5-12 1-15Zm40 0c13-5 22 6 21 22-.6 11-5 18-11 17-8-1-6-14-9-24-1.5-5-5-12-1-15Z" fill={c.ink} />
        {eyes(c, 50, 13)}
        <ellipse cx="50" cy="67" rx="15" ry="12" fill={c.tint} />
        <ellipse cx="50" cy="60.5" rx="6" ry="4.5" fill={c.ink} />
        {muzzle(c, 67)}
      </>
    ),
  },
  {
    name: "うさぎ",
    draw: (c) => (
      <>
        <rect x="28" y="6" width="17" height="48" rx="8.5" fill="#fff" transform="rotate(-6 36 30)" />
        <rect x="55" y="6" width="17" height="48" rx="8.5" fill="#fff" transform="rotate(6 64 30)" />
        <rect x="32.5" y="13" width="8" height="30" rx="4" fill={c.main} opacity=".5" transform="rotate(-6 36 30)" />
        <rect x="59.5" y="13" width="8" height="30" rx="4" fill={c.main} opacity=".5" transform="rotate(6 64 30)" />
        <ellipse cx="50" cy="64" rx="31" ry="25" fill="#fff" />
        {eyes(c, 60, 14)}
        {cheeks(c, 70, 22)}
        <ellipse cx="50" cy="66" rx="3.6" ry="2.6" fill={c.ink} />
        {muzzle(c, 69)}
      </>
    ),
  },
  {
    name: "くま",
    draw: (c) => (
      <>
        <circle cx="25" cy="30" r="13" fill="#fff" />
        <circle cx="75" cy="30" r="13" fill="#fff" />
        <circle cx="25" cy="30" r="6.5" fill={c.main} opacity=".5" />
        <circle cx="75" cy="30" r="6.5" fill={c.main} opacity=".5" />
        <ellipse cx="50" cy="54" rx="35" ry="32" fill="#fff" />
        {eyes(c, 48, 15)}
        <ellipse cx="50" cy="64" rx="15" ry="12" fill={c.tint} />
        <ellipse cx="50" cy="58" rx="5.5" ry="4" fill={c.ink} />
        <path d="M50 62v5m-6 1q6 5 12 0" {...stroke(c, 2.8)} />
      </>
    ),
  },
  {
    name: "パンダ",
    draw: (c) => (
      <>
        <circle cx="24" cy="29" r="13" fill={c.ink} />
        <circle cx="76" cy="29" r="13" fill={c.ink} />
        <ellipse cx="50" cy="54" rx="36" ry="32" fill="#fff" />
        <ellipse cx="34" cy="51" rx="9" ry="11.5" fill={c.ink} transform="rotate(28 34 51)" />
        <ellipse cx="66" cy="51" rx="9" ry="11.5" fill={c.ink} transform="rotate(-28 66 51)" />
        <circle cx="36" cy="49" r="3.4" fill="#fff" />
        <circle cx="64" cy="49" r="3.4" fill="#fff" />
        <ellipse cx="50" cy="63" rx="5" ry="3.6" fill={c.ink} />
        {muzzle(c, 68)}
      </>
    ),
  },
  {
    name: "きつね",
    draw: (c) => (
      <>
        <path d="M14 20q0-6 6-4l19 11q11-3 22 0l19-11q6-2 6 4l-2 30q-3 20-34 38Q19 70 16 50Z" fill="#fff" />
        <path d="m21 37-.5-10q0-3 2.5-1.5L33 31Zm58 0 .5-10q0-3-2.5-1.5L67 31Z" fill={c.ink} />
        <path d="M16.5 52Q38 50 50 74 62 50 83.5 52 79 71 50 88 21 71 16.5 52Z" fill={c.main} opacity=".42" />
        {eyes(c, 48, 15)}
        <ellipse cx="50" cy="80" rx="6" ry="4.6" fill={c.ink} />
      </>
    ),
  },
  {
    name: "ペンギン",
    draw: (c) => (
      <>
        <path d="M50 12c22 0 32 17 32 41 0 22-11 35-32 35S18 75 18 53c0-24 10-41 32-41Z" fill={c.ink} />
        <path d="M37 29c6 0 10 3 13 8 3-5 7-8 13-8 8 0 12 7 12 17 0 24-7 36-25 36S25 70 25 46c0-10 4-17 12-17Z" fill="#fff" />
        {eyes(c, 46, 13)}
        {cheeks(c, 56, 19)}
        <path d="M42 53q8-6 16 0-3 8-8 8t-8-8Z" fill={c.main} />
      </>
    ),
  },
  {
    name: "ひよこ",
    draw: (c) => (
      <>
        <path d="M50 22q-9-5-7-13 5 2 7 7 2-7 9-9 2 9-6 15Z" fill="#fff" />
        <circle cx="50" cy="54" r="34" fill="#fff" />
        <path d="M17 58q-9 3-9 12 9 2 15-3Zm66 0q9 3 9 12-9 2-15-3Z" fill="#fff" />
        {eyes(c, 50, 16)}
        {cheeks(c, 61, 25)}
        <path d="M40 57q10-9 20 0-10 12-20 0Z" fill={c.main} />
        <path d="M40.5 57.5h19" {...stroke(c, 2.2)} />
      </>
    ),
  },
  {
    name: "ふくろう",
    draw: (c) => (
      <>
        <path d="M19 17q8 6 17 5 14-3 28 0 9 1 17-5 3 9 1 17 3 10 3 22 0 31-35 31T15 56q0-12 3-22-2-8 1-17Z" fill="#fff" />
        <circle cx="34" cy="45" r="15" fill={c.tint} />
        <circle cx="66" cy="45" r="15" fill={c.tint} />
        <circle cx="35" cy="45" r="7.5" fill={c.ink} />
        <circle cx="65" cy="45" r="7.5" fill={c.ink} />
        <circle cx="37.5" cy="42.5" r="2.4" fill="#fff" />
        <circle cx="67.5" cy="42.5" r="2.4" fill="#fff" />
        <path d="M44.5 53h11L50 63Z" fill={c.main} stroke={c.main} strokeWidth="3" strokeLinejoin="round" />
        <path d="M34 71q4 4 8 0m16 0q4 4 8 0m-20 7q4 4 8 0" {...stroke({ ...c, ink: c.main }, 3)} />
      </>
    ),
  },
  {
    name: "かえる",
    draw: (c) => (
      <>
        <circle cx="29" cy="31" r="15" fill="#fff" />
        <circle cx="71" cy="31" r="15" fill="#fff" />
        <ellipse cx="50" cy="58" rx="39" ry="28" fill="#fff" />
        <circle cx="29" cy="31" r="7.5" fill={c.ink} />
        <circle cx="71" cy="31" r="7.5" fill={c.ink} />
        <circle cx="31.5" cy="28.5" r="2.4" fill="#fff" />
        <circle cx="73.5" cy="28.5" r="2.4" fill="#fff" />
        <circle cx="46" cy="52" r="1.8" fill={c.ink} />
        <circle cx="54" cy="52" r="1.8" fill={c.ink} />
        {cheeks(c, 62, 29)}
        <path d="M31 63q19 15 38 0" {...stroke(c, 3.2)} />
      </>
    ),
  },
  {
    name: "くじら",
    draw: (c) => (
      <g transform="translate(4.5 7) scale(.9)">
        <path d="M43 27q-1-10-10-12m10 12q1-10 10-12" {...stroke({ ...c, ink: "#fff" }, 4.5)} />
        <path d="M10 60c0-18 13-29 33-29 19 0 29 11 34 22 4-2 6-7 5-13-6-1-10-5-11-11 7-1 12 1 15 6 3-5 7-7 13-6-1 7-4 10-9 12 2 27-13 43-42 43-24 0-38-9-38-24Z" fill="#fff" />
        <path d="M11 64q18 9 47 4-4 14-14 16-31-1-33-20Z" fill={c.main} opacity=".4" />
        <path d="M11 64q18 9 47 4" {...stroke(c, 2.8)} />
        <circle cx="29" cy="54" r="4.6" fill={c.ink} />
      </g>
    ),
  },
  {
    name: "かめ",
    draw: (c) => (
      <g transform="translate(9.5 8) scale(.83)">
        <ellipse cx="29" cy="74" rx="9" ry="8" fill="#fff" />
        <ellipse cx="59" cy="74" rx="9" ry="8" fill="#fff" />
        <path d="M12 66q-7 1-8 7 7 2 13-2Z" fill="#fff" />
        <circle cx="80" cy="52" r="14" fill="#fff" />
        <path d="M66 60h12v12H60Z" fill="#fff" />
        <path d="M10 70q0-42 34-42t34 42q0 3-4 3H14q-4 0-4-3Z" fill={c.ink} />
        <path d="m44 37 11 7v12l-11 7-11-7V44Z" fill={c.main} />
        <path d="M44 37v-8M55 44l9-6M33 44l-9-6M55 56l14 9M33 56l-14 9M44 63v10" {...stroke({ ...c, ink: c.main }, 3)} />
        <circle cx="84" cy="49" r="3.8" fill={c.ink} />
        <path d="M83 58q4 1 7-2" {...stroke(c, 2.6)} />
      </g>
    ),
  },
  {
    name: "さくら",
    draw: (c) => (
      <>
        {[0, 72, 144, 216, 288].map((a) => (
          <path key={a} d="M50 52Q30 38 35 22q2-8 9-10l6 7 6-7q7 2 9 10 5 16-15 30Z" fill="#fff" transform={`rotate(${a} 50 52)`} />
        ))}
        {[0, 72, 144, 216, 288].map((a) => (
          <g key={a} transform={`rotate(${a} 50 52)`}>
            <path d="M50 50V34" {...stroke({ ...c, ink: c.main }, 2.6)} />
            <circle cx="50" cy="33" r="3" fill={c.main} />
          </g>
        ))}
        <circle cx="50" cy="52" r="6" fill={c.ink} />
      </>
    ),
  },
  {
    name: "よつば",
    draw: (c) => (
      <>
        <path d="M51 54q3 20 17 33" {...stroke({ ...c, ink: "#fff" }, 6)} />
        {[45, 135, 225, 315].map((a) => (
          <g key={a} transform={`rotate(${a} 50 47)`}>
            <path d="M50 47Q29 35 31 20q2-10 11-9 6 1 8 7 2-6 8-7 9-1 11 9 2 15-19 27Z" fill="#fff" />
            <path d="M50 42V27" {...stroke({ ...c, ink: c.main }, 2.8)} />
          </g>
        ))}
      </>
    ),
  },
  {
    name: "サボテン",
    draw: (c) => (
      <>
        <path d="M27 38v9q0 11 13 11m33-28v9q0 11-13 11" {...stroke({ ...c, ink: "#fff" }, 13)} />
        <rect x="36" y="14" width="28" height="58" rx="14" fill="#fff" />
        <path d="M45 26v5m10 4v5M45 58v5" {...stroke({ ...c, ink: c.main }, 2.8)} />
        <circle cx="44" cy="45" r="3.4" fill={c.ink} />
        <circle cx="56" cy="45" r="3.4" fill={c.ink} />
        <path d="M46.5 51q3.5 3 7 0" {...stroke(c, 2.6)} />
        <path d="M30 68h40l-4 19q-1 3-4 3H38q-3 0-4-3Z" fill={c.ink} />
        <rect x="26" y="65" width="48" height="9" rx="4.5" fill={c.ink} />
        <circle cx="50" cy="13" r="6" fill={c.tint} />
      </>
    ),
  },
  {
    name: "コーヒー",
    draw: (c) => (
      <g transform="translate(7.5 4) scale(.9)">
        <path d="M36 31q-6-6 0-12t0-11m15 23q-6-6 0-12t0-11" {...stroke({ ...c, ink: "#fff" }, 4.2)} opacity=".9" />
        <path d="M69 48h5q11 0 11 10.5T74 69h-7" {...stroke({ ...c, ink: "#fff" }, 7)} />
        <path d="M15 40h57v21q0 21-21 21H36q-21 0-21-21Z" fill="#fff" />
        <path d="M15 40h57v5H15Z" fill={c.ink} />
        <circle cx="35" cy="59" r="3.8" fill={c.ink} />
        <circle cx="53" cy="59" r="3.8" fill={c.ink} />
        <path d="M40 66q4 4 8 0" {...stroke(c, 2.8)} />
        <rect x="11" y="85" width="65" height="6" rx="3" fill={c.ink} />
      </g>
    ),
  },
  {
    name: "おにぎり",
    draw: (c) => (
      <>
        <path d="M50 14q8 0 13 9l22 41q8 20-12 21H27Q7 84 15 64l22-41q5-9 13-9Z" fill="#fff" />
        <path d="M33 61h34v24H33Z" fill={c.ink} />
        <circle cx="40" cy="45" r="4.2" fill={c.ink} />
        <circle cx="60" cy="45" r="4.2" fill={c.ink} />
        {cheeks(c, 53, 19)}
        <path d="M45 51q5 4 10 0" {...stroke(c, 2.8)} />
      </>
    ),
  },
  {
    name: "ロケット",
    draw: (c) => (
      <g transform="translate(8.5 8) scale(.86) rotate(38 50 50)">
        <path d="M41 78q9 22 18 0Z" fill={c.tint} />
        <path d="M34 50 20 66q-2 9 2 12l14-7Zm32 0 14 16q2 9-2 12l-14-7Z" fill={c.ink} />
        <path d="M50 4q19 16 19 42 0 17-7 32H38q-7-15-7-32Q31 20 50 4Z" fill="#fff" />
        <path d="M50 4q10 8.4 15 20H35Q40 12.4 50 4Z" fill={c.main} opacity=".5" />
        <circle cx="50" cy="44" r="10.5" fill={c.ink} />
        <circle cx="50" cy="44" r="6" fill={c.tint} />
      </g>
    ),
  },
];
