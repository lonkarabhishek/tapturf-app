import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Line, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * The sign-in screen's picture: a turf at night under floodlights, the pitch
 * and stumps in the middle, a bail flying and a white ball streaking past.
 * Drawn here (no photo whose rights we'd need), in TapTurf's colours: pine,
 * oatmeal, cream and lilac. It fills its box and fades into the pine below.
 */
export function LoginHero({ width, height }: { width: number; height: number }) {
  const stripes = 8;
  // The field in perspective: the horizon at y 250, the near edge below the box.
  const band = (i: number) => {
    const y0 = 250 + (i * i * 330) / (stripes * stripes);
    const y1 = 250 + ((i + 1) * (i + 1) * 330) / (stripes * stripes);
    const w0 = 120 + (y0 - 250) * 1.9;
    const w1 = 120 + (y1 - 250) * 1.9;
    return `${195 - w0},${y0} ${195 + w0},${y0} ${195 + w1},${y1} ${195 - w1},${y1}`;
  };
  return (
    <Svg width={width} height={height} viewBox="0 0 390 580" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0C130F" />
          <Stop offset="0.45" stopColor="#1D2A22" />
          <Stop offset="1" stopColor="#2A3B30" />
        </LinearGradient>
        <RadialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#F6F1E7" stopOpacity="0.95" />
          <Stop offset="0.25" stopColor="#F6F1E7" stopOpacity="0.35" />
          <Stop offset="1" stopColor="#F6F1E7" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#F6F1E7" stopOpacity="0.22" />
          <Stop offset="1" stopColor="#F6F1E7" stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id="pitch" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#DCD0B8" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#DCD0B8" stopOpacity="0.9" />
        </LinearGradient>
        <LinearGradient id="trail" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#B5A2DC" stopOpacity="0" />
          <Stop offset="1" stopColor="#B5A2DC" stopOpacity="0.9" />
        </LinearGradient>
        <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#141E18" stopOpacity="0" />
          <Stop offset="1" stopColor="#141E18" stopOpacity="1" />
        </LinearGradient>
        <RadialGradient id="spot" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#F6F1E7" stopOpacity="0.18" />
          <Stop offset="1" stopColor="#F6F1E7" stopOpacity="0" />
        </RadialGradient>
      </Defs>

      <Rect x="0" y="0" width="390" height="580" fill="url(#sky)" />

      {/* Floodlights: two towers, their glow and beams. */}
      <G>
        <Polygon points="30,112 0,580 150,580" fill="url(#beam)" />
        <Polygon points="360,112 240,580 390,580" fill="url(#beam)" />
        <Line x1="30" y1="112" x2="30" y2="250" stroke="#0A100C" strokeWidth="4" />
        <Line x1="360" y1="112" x2="360" y2="250" stroke="#0A100C" strokeWidth="4" />
        <Rect x="12" y="100" width="36" height="16" rx="3" fill="#F6F1E7" />
        <Rect x="342" y="100" width="36" height="16" rx="3" fill="#F6F1E7" />
        <Circle cx="30" cy="108" r="70" fill="url(#glow)" />
        <Circle cx="360" cy="108" r="70" fill="url(#glow)" />
      </G>

      {/* The field: mowed stripes in perspective, a light pool in the middle. */}
      {Array.from({ length: stripes }, (_, i) => (
        <Polygon key={i} points={band(i)} fill={i % 2 ? '#2F4335' : '#263629'} />
      ))}
      <Ellipse cx="195" cy="400" rx="230" ry="120" fill="url(#spot)" />

      {/* The pitch and its creases. */}
      <Polygon points="180,262 210,262 248,580 142,580" fill="url(#pitch)" />
      <Line x1="168" y1="300" x2="222" y2="300" stroke="#F6F1E7" strokeOpacity="0.8" strokeWidth="1.5" />
      <Line x1="140" y1="470" x2="250" y2="470" stroke="#F6F1E7" strokeOpacity="0.9" strokeWidth="2.5" />

      {/* Far stumps, small. */}
      <G opacity="0.85">
        <Rect x="190" y="276" width="2" height="22" fill="#F6F1E7" />
        <Rect x="194" y="276" width="2" height="22" fill="#F6F1E7" />
        <Rect x="198" y="276" width="2" height="22" fill="#F6F1E7" />
      </G>

      {/* Near stumps, struck: the middle one leaning, a bail in the air. */}
      <G>
        <Rect x="176" y="392" width="7" height="82" rx="3" fill="#F6F1E7" />
        <Rect x="207" y="392" width="7" height="82" rx="3" fill="#F6F1E7" />
        <G rotation="-14" origin="195,474">
          <Rect x="191.5" y="390" width="7" height="84" rx="3" fill="#F6F1E7" />
        </G>
        <G rotation="-38" origin="168,360">
          <Rect x="156" y="356" width="24" height="6" rx="3" fill="#DCD0B8" />
        </G>
        <G rotation="24" origin="232,340">
          <Rect x="220" y="337" width="24" height="6" rx="3" fill="#DCD0B8" />
        </G>
      </G>

      {/* The ball, flying out with a lilac trail. */}
      <Path d="M 20 330 Q 150 360 262 392" stroke="url(#trail)" strokeWidth="10" strokeLinecap="round" fill="none" opacity="0.55" />
      <Path d="M 70 352 Q 170 372 262 392" stroke="url(#trail)" strokeWidth="4" strokeLinecap="round" fill="none" />
      <Circle cx="272" cy="394" r="13" fill="#F6F1E7" />
      <Path d="M 264 384 Q 270 394 264 404" stroke="#B5A2DC" strokeWidth="1.6" fill="none" />
      <Path d="M 280 384 Q 274 394 280 404" stroke="#B5A2DC" strokeWidth="1.6" fill="none" />

      <Rect x="0" y="380" width="390" height="200" fill="url(#fade)" />
    </Svg>
  );
}
