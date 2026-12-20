import type { ShopPalette } from "@/constant/quiz";

// The 開店人格 shop drawing, ported 1:1 from the issue #134 prototype's
// shopG() / draw(). Geometry is in the prototype's 400×300 viewBox; only the
// palette and the sign text change per result.

const INK = "#1c1a17";
const STROKE = { stroke: INK, strokeWidth: 1.5 };
// * next/font registers Noto Sans TC under a hashed family name, exposed as
// * this variable on <html>; a literal 'Noto Sans TC' only works if installed
const SIGN_FONT = {
  fontFamily: "var(--font-noto-sans-tc), 'Noto Sans TC', sans-serif",
};

// * the night sky's stars: the prototype's seeded Park–Miller generator, so
// * every render (and the OG image) draws the same sky
const STARS = (() => {
  const stars: { x: number; y: number; radius: number }[] = [];
  let seed = 7;
  for (let index = 0; index < 22; index++) {
    seed = (seed * 16807) % 2147483647;
    const x = seed % 400;
    seed = (seed * 16807) % 2147483647;
    const y = seed % 120;
    stars.push({ x, y, radius: 1 + (seed % 3) / 2 });
  }
  return stars;
})();

export default function ShopIllustration({
  palette,
  sign,
  label = "店面插畫",
}: {
  palette: ShopPalette;
  sign: string;
  label?: string;
}) {
  const { motif } = palette;
  return (
    <svg
      viewBox="0 0 400 300"
      preserveAspectRatio="xMidYMax slice"
      role="img"
      aria-label={label}
      width="100%"
      height="100%"
    >
      <rect width="400" height="300" fill={palette.sky} />
      {motif === "stars" ? (
        <>
          {STARS.map((star, index) => (
            <circle
              key={index}
              cx={star.x}
              cy={star.y}
              r={star.radius}
              fill="#f6f2e9"
              opacity=".75"
            />
          ))}
          <circle cx="330" cy="46" r="18" fill="#f3dc9a" />
          <circle cx="338" cy="40" r="16" fill={palette.sky} />
        </>
      ) : (
        <circle
          cx="332"
          cy="50"
          r="24"
          fill="#fff"
          opacity=".55"
          stroke={INK}
          strokeWidth="1.2"
          strokeDasharray="3 4"
        />
      )}
      <rect y="262" width="400" height="38" fill={palette.ground} />
      <line x1="0" y1="262" x2="400" y2="262" {...STROKE} />
      {motif === "multi" && (
        <>
          <Shop palette={palette} sign={sign} x={70} y={160} scale={0.47} />
          <Shop palette={palette} sign={sign} x={330} y={160} scale={0.47} />
        </>
      )}
      <Shop palette={palette} sign={sign} x={200} y={64} scale={0.98} front />
      {motif === "stars" &&
        [82, 318].map((x) => (
          <g key={x}>
            <line
              x1={x}
              y1="128"
              x2={x}
              y2="142"
              stroke="#f6f2e9"
              opacity=".6"
            />
            <ellipse
              cx={x}
              cy="156"
              rx="11"
              ry="15"
              fill="#b33a1d"
              stroke="#f6f2e9"
              strokeWidth="1.2"
            />
          </g>
        ))}
      {motif === "plant" && (
        <>
          <rect
            x="70"
            y="236"
            width="26"
            height="26"
            rx="2"
            fill="#b5764b"
            {...STROKE}
          />
          <ellipse
            cx="83"
            cy="226"
            rx="20"
            ry="16"
            fill="#2a6f4d"
            {...STROKE}
          />
        </>
      )}
      {motif === "menu" && (
        <>
          <path d="M310 262 L318 214 L344 214 L352 262" fill={INK} />
          <rect
            x="319"
            y="220"
            width="24"
            height="26"
            fill="#fff"
            {...STROKE}
          />
          <rect x="323" y="226" width="16" height="3" fill="#b33a1d" />
          <rect x="323" y="233" width="12" height="3" fill={INK} />
        </>
      )}
    </svg>
  );
}

// * one shop front; the small background shops (multi) have no sign text,
// * shorter noren and no shutter
function Shop({
  palette,
  sign,
  x,
  y,
  scale,
  front = false,
}: {
  palette: ShopPalette;
  sign: string;
  x: number;
  y: number;
  scale: number;
  front?: boolean;
}) {
  const isNoren = palette.motif === "noren";
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="8" cy="201" rx="132" ry="8" fill={INK} opacity=".18" />
      <rect
        x="-110"
        y="-10"
        width="220"
        height="210"
        fill={palette.wall}
        {...STROKE}
      />
      <rect
        x="88"
        y="-10"
        width="22"
        height="210"
        fill={palette.side}
        {...STROKE}
      />
      <rect
        x="-120"
        y="-22"
        width="240"
        height="14"
        rx="2"
        fill={palette.side}
        {...STROKE}
      />
      <rect
        x="-92"
        y="6"
        width="184"
        height="46"
        rx="4"
        fill={palette.sign}
        {...STROKE}
      />
      {front && (
        <text
          x="0"
          y="38"
          textAnchor="middle"
          style={SIGN_FONT}
          fontWeight="900"
          fontSize="22"
          fill={palette.signInk}
        >
          {sign}
        </text>
      )}
      {isNoren ? (
        <>
          <rect
            x="-100"
            y="100"
            width="82"
            height="96"
            fill={palette.glow}
            {...STROKE}
          />
          <rect
            x="-10"
            y="100"
            width="98"
            height="96"
            fill={palette.door}
            {...STROKE}
          />
          <rect
            x="-110"
            y="62"
            width="220"
            height="10"
            fill={palette.awning}
            {...STROKE}
          />
          {[0, 1, 2, 3].map((index) => (
            <rect
              key={index}
              x={-8 + index * 24}
              y="72"
              width="22"
              height={front ? 54 : 40}
              fill={palette.awning}
              {...STROKE}
            />
          ))}
        </>
      ) : (
        <>
          <rect
            x="-98"
            y="112"
            width="82"
            height="84"
            fill={palette.glow}
            {...STROKE}
          />
          <rect
            x="-4"
            y="112"
            width="92"
            height="84"
            fill={palette.door}
            {...STROKE}
          />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
            <path
              key={index}
              d={`M${-110 + index * 27.5} 62 h27.5 v28 a13.75 13.75 0 0 1 -27.5 0 z`}
              fill={index % 2 ? palette.awningAlt : palette.awning}
              {...STROKE}
            />
          ))}
        </>
      )}
      <line x1="-57" y1="112" x2="-57" y2="196" {...STROKE} />
      {palette.motif === "shutter" && front && (
        <>
          <rect
            x="-110"
            y="100"
            width="198"
            height="56"
            fill="#d9d2c3"
            {...STROKE}
          />
          {[1, 2, 3, 4, 5, 6, 7, 8].map((index) => (
            <line
              key={index}
              x1="-110"
              y1={100 + index * 6.2}
              x2="88"
              y2={100 + index * 6.2}
              stroke={INK}
              strokeWidth=".8"
              opacity=".5"
            />
          ))}
          <g transform="rotate(-4 -14 138)">
            <rect
              x="-48"
              y="116"
              width="68"
              height="42"
              fill="#fff"
              {...STROKE}
            />
            <text
              x="-14"
              y="144"
              textAnchor="middle"
              style={SIGN_FONT}
              fontWeight="900"
              fontSize="18"
              fill="#b33a1d"
            >
              頂讓
            </text>
          </g>
        </>
      )}
    </g>
  );
}
