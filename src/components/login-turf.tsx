import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * The sign-in card's picture: a five-a-side turf at night, floodlit, with net
 * fencing, a striped pitch, its lines and both goals. Drawn in the app (no
 * photo whose rights we'd need), in TapTurf's greens and cream.
 */
/** ball: the small white ball on the spot (off on the sign-in screen, where the tennis ball is the one to play with). */
export function LoginTurf({ width, height, ball = true }: { width: number; height: number; ball?: boolean }) {
  // The pitch in perspective: far edge at y 150 (narrow), near edge at y 330 (wide).
  const top = 150;
  const bot = 330;
  const xAt = (y: number, side: -1 | 1) => 180 + side * (95 + ((y - top) / (bot - top)) * 175);
  const stripe = (i: number, n: number) => {
    const y0 = top + ((bot - top) * i * i) / (n * n);
    const y1 = top + ((bot - top) * (i + 1) * (i + 1)) / (n * n);
    return `${xAt(y0, -1)},${y0} ${xAt(y0, 1)},${y0} ${xAt(y1, 1)},${y1} ${xAt(y1, -1)},${y1}`;
  };
  const midY = top + (bot - top) * 0.36;
  return (
    <Svg width={width} height={height} viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="tsky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0A120D" />
          <Stop offset="1" stopColor="#1A2A20" />
        </LinearGradient>
        <RadialGradient id="tglow" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFFDF6" stopOpacity="1" />
          <Stop offset="0.3" stopColor="#F6F1E7" stopOpacity="0.4" />
          <Stop offset="1" stopColor="#F6F1E7" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tpool" cx="0.5" cy="0.4" r="0.6">
          <Stop offset="0" stopColor="#F6F1E7" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#F6F1E7" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="tbeam" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#F6F1E7" stopOpacity="0.16" />
          <Stop offset="1" stopColor="#F6F1E7" stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="360" height="300" fill="url(#tsky)" />

      {/* Net fencing behind the far goal. */}
      <Rect x="0" y="92" width="360" height="62" fill="#132019" />
      {Array.from({ length: 37 }, (_, i) => (
        <Line key={`v${i}`} x1={i * 10} y1="92" x2={i * 10} y2="154" stroke="#F6F1E7" strokeOpacity="0.07" strokeWidth="1" />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Line key={`h${i}`} x1="0" y1={92 + i * 10} x2="360" y2={92 + i * 10} stroke="#F6F1E7" strokeOpacity="0.07" strokeWidth="1" />
      ))}
      <Line x1="0" y1="92" x2="360" y2="92" stroke="#F6F1E7" strokeOpacity="0.25" strokeWidth="1.5" />

      {/* Floodlights. */}
      <Polygon points="40,40 0,300 130,300" fill="url(#tbeam)" />
      <Polygon points="320,40 230,300 360,300" fill="url(#tbeam)" />
      <Line x1="40" y1="44" x2="40" y2="154" stroke="#06100A" strokeWidth="3" />
      <Line x1="320" y1="44" x2="320" y2="154" stroke="#06100A" strokeWidth="3" />
      <G>
        <Rect x="24" y="32" width="32" height="12" rx="2" fill="#FFFDF6" />
        <Rect x="304" y="32" width="32" height="12" rx="2" fill="#FFFDF6" />
        <Circle cx="40" cy="38" r="48" fill="url(#tglow)" />
        <Circle cx="320" cy="38" r="48" fill="url(#tglow)" />
      </G>

      {/* The pitch: mowed stripes and a pool of light. */}
      {Array.from({ length: 9 }, (_, i) => (
        <Polygon key={i} points={stripe(i, 9)} fill={i % 2 ? '#3E6B48' : '#345C3E'} />
      ))}
      <Ellipse cx="180" cy="225" rx="200" ry="95" fill="url(#tpool)" />

      {/* Lines: the outline, halfway, centre circle and the far box. */}
      <Polygon points={`${xAt(top + 4, -1) + 8},${top + 4} ${xAt(top + 4, 1) - 8},${top + 4} ${xAt(bot, 1) - 14},${bot} ${xAt(bot, -1) + 14},${bot}`} fill="none" stroke="#F6F1E7" strokeOpacity="0.85" strokeWidth="1.6" />
      <Line x1={xAt(midY, -1) + 10} y1={midY} x2={xAt(midY, 1) - 10} y2={midY} stroke="#F6F1E7" strokeOpacity="0.85" strokeWidth="1.6" />
      <Ellipse cx="180" cy={midY} rx="38" ry="13" fill="none" stroke="#F6F1E7" strokeOpacity="0.85" strokeWidth="1.6" />
      <Circle cx="180" cy={midY} r="2" fill="#F6F1E7" />
      <Path d={`M 140 ${top + 4} L 146 ${top + 22} L 214 ${top + 22} L 220 ${top + 4}`} fill="none" stroke="#F6F1E7" strokeOpacity="0.8" strokeWidth="1.4" />

      {/* The far goal: frame and net. */}
      <G>
        <Rect x="160" y="134" width="40" height="20" fill="#F6F1E7" fillOpacity="0.08" />
        {Array.from({ length: 9 }, (_, i) => (
          <Line key={`g${i}`} x1={160 + i * 5} y1="134" x2={160 + i * 5} y2="154" stroke="#F6F1E7" strokeOpacity="0.3" strokeWidth="0.6" />
        ))}
        <Path d="M 160 154 L 160 134 L 200 134 L 200 154" fill="none" stroke="#FFFDF6" strokeWidth="2" />
      </G>

      {/* The near goal, cut by the card's edge. */}
      <G>
        <Path d="M 110 300 L 116 262 L 244 262 L 250 300" fill="none" stroke="#FFFDF6" strokeWidth="4" />
        {Array.from({ length: 13 }, (_, i) => (
          <Line key={`n${i}`} x1={118 + i * 10} y1="262" x2={114 + i * 10.6} y2="300" stroke="#F6F1E7" strokeOpacity="0.25" strokeWidth="0.8" />
        ))}
      </G>

      {/* A ball on the spot. */}
      {ball ? (
        <>
          <Circle cx="198" cy="214" r="6" fill="#FFFDF6" />
          <Ellipse cx="198" cy="221" rx="7" ry="2" fill="#0A120D" opacity="0.35" />
        </>
      ) : null}
    </Svg>
  );
}
