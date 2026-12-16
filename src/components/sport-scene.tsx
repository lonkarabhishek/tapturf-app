import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * A drawn scene for a sport, shown where a turf or a game has no photo (the site owner, 16 Dec 2026: "If turf photos
 * arent available can we show lovely art for say in the example nice box cricket clipart or an art something which
 * shows this is box cricket? Similar for other games as well"). Original flat art drawn here in SVG (no clipart):
 * a netted box under floodlights for box cricket, an open ground for cricket, a street wall for gully cricket, and a
 * goal, a net, a hoop or a table for the others. The objects sit up and to the right, so titles laid over the bottom
 * left stay readable. Pure decoration (hidden from screen readers by the caller's label).
 */

export type SceneKind = 'box' | 'cricket' | 'gully' | 'football' | 'badminton' | 'pickleball' | 'tennis' | 'basketball' | 'volleyball' | 'tabletennis' | 'other';

export function sceneKind(sport: string | null | undefined): SceneKind {
  const s = (sport ?? '').toLowerCase().replace(/[_-]/g, ' ');
  if (s.includes('box')) return 'box';
  if (s.includes('gully') || s.includes('street') || s.includes('tennis ball')) return 'gully';
  if (s.includes('cricket')) return 'cricket';
  if (s.includes('foot') || s.includes('futsal') || s.includes('soccer')) return 'football';
  if (s.includes('badminton')) return 'badminton';
  if (s.includes('pickle')) return 'pickleball';
  if (s.includes('table')) return 'tabletennis';
  if (s.includes('tennis') || s.includes('padel')) return 'tennis';
  if (s.includes('basket')) return 'basketball';
  if (s.includes('volley')) return 'volleyball';
  return 'other';
}

const CREAM = '#F6F1E7';
const RED = '#C8463D';
const LILAC = '#B9A6E0';
const GRASS = '#4E7A5E';
const GRASS_LIGHT = '#6E9A7C';
const PINE = '#16211A';

/** The night sky and floodlight glow every scene sits in. */
function Backdrop({ id, floor = GRASS }: { id: string; floor?: string }) {
  return (
    <>
      <Defs>
        <LinearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1E2C23" />
          <Stop offset="1" stopColor={PINE} />
        </LinearGradient>
        <RadialGradient id={`${id}glow`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFF6D8" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#FFF6D8" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={`${id}floor`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={floor} />
          <Stop offset="1" stopColor="#2A3B30" />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={320} height={200} fill={`url(#${id}sky)`} />
      <Circle cx={36} cy={22} r={46} fill={`url(#${id}glow)`} />
      <Circle cx={292} cy={18} r={52} fill={`url(#${id}glow)`} />
      <Rect x={33} y={14} width={8} height={5} rx={1.5} fill={CREAM} opacity={0.9} />
      <Rect x={288} y={10} width={8} height={5} rx={1.5} fill={CREAM} opacity={0.9} />
    </>
  );
}

function Stumps({ x, y, h = 34, color = CREAM }: { x: number; y: number; h?: number; color?: string }) {
  return (
    <G>
      {[0, 7, 14].map((d) => (
        <Rect key={d} x={x + d} y={y} width={3.4} height={h} rx={1.2} fill={color} />
      ))}
      <Rect x={x - 1} y={y - 2.5} width={8} height={2} rx={1} fill={color} />
      <Rect x={x + 8} y={y - 2.5} width={8} height={2} rx={1} fill={color} />
    </G>
  );
}

function Ball({ cx, cy, r = 7, color = RED, seam = true }: { cx: number; cy: number; r?: number; color?: string; seam?: boolean }) {
  return (
    <G>
      <Circle cx={cx} cy={cy} r={r} fill={color} />
      {seam ? <Path d={`M ${cx - r * 0.55} ${cy - r * 0.8} Q ${cx + r * 0.2} ${cy} ${cx - r * 0.55} ${cy + r * 0.8}`} stroke={CREAM} strokeWidth={1} fill="none" opacity={0.8} /> : null}
      <Circle cx={cx - r * 0.35} cy={cy - r * 0.35} r={r * 0.28} fill="#fff" opacity={0.25} />
    </G>
  );
}

function Bat({ x, y, angle = -28, color = '#E9D6A8' }: { x: number; y: number; angle?: number; color?: string }) {
  return (
    <G transform={`rotate(${angle} ${x} ${y})`}>
      <Rect x={x - 2} y={y - 30} width={4} height={18} rx={2} fill="#3A2A1C" />
      <Rect x={x - 6} y={y - 13} width={12} height={44} rx={5} fill={color} />
      <Rect x={x - 6} y={y - 13} width={4} height={44} rx={2} fill="#fff" opacity={0.25} />
    </G>
  );
}

function BoxCricket() {
  return (
    <>
      <Backdrop id="bx" />
      {/* The floor of the box, then the net cage over it. */}
      <Path d="M 40 200 L 92 92 L 300 92 L 320 120 L 320 200 Z" fill="url(#bxfloor)" />
      <Path d="M 150 200 L 176 92 L 212 92 L 214 200 Z" fill={GRASS_LIGHT} opacity={0.55} />
      <G stroke={CREAM} strokeWidth={0.8} opacity={0.32}>
        {Array.from({ length: 13 }, (_, i) => 92 + i * 18).map((x) => (
          <Line key={`v${x}`} x1={x} y1={40} x2={x} y2={92} />
        ))}
        {[40, 53, 66, 79, 92].map((y) => (
          <Line key={`h${y}`} x1={92} y1={y} x2={308} y2={y} />
        ))}
        <Line x1={92} y1={40} x2={40} y2={200} />
        <Line x1={308} y1={40} x2={320} y2={70} />
      </G>
      <Path d="M 92 40 Q 200 22 308 40" stroke={CREAM} strokeWidth={1.4} fill="none" opacity={0.45} />
      <Stumps x={186} y={62} h={30} />
      <Bat x={246} y={104} angle={-34} />
      <Ball cx={150} cy={118} r={7} />
      <Ellipse cx={194} cy={93} rx={16} ry={2.5} fill={PINE} opacity={0.5} />
    </>
  );
}

function OpenCricket() {
  return (
    <>
      <Defs>
        <LinearGradient id="ocsky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3C5A48" />
          <Stop offset="1" stopColor="#22342A" />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={320} height={200} fill="url(#ocsky)" />
      <Circle cx={262} cy={34} r={16} fill="#F2D99A" opacity={0.85} />
      {/* Trees on the far side, the ground, the rope and the pitch. */}
      {[10, 40, 70, 100, 130, 160, 190, 220, 250, 280, 310].map((x, i) => (
        <Ellipse key={x} cx={x} cy={84} rx={20} ry={12 + (i % 3) * 3} fill="#1E2C23" />
      ))}
      <Ellipse cx={160} cy={160} rx={240} ry={84} fill={GRASS} />
      <Ellipse cx={160} cy={160} rx={200} ry={62} fill="none" stroke={CREAM} strokeWidth={1.2} strokeDasharray="5 6" opacity={0.5} />
      <Path d="M 186 92 L 210 92 L 224 200 L 168 200 Z" fill="#C9B98A" opacity={0.8} />
      <Stumps x={190} y={70} h={24} />
      <Bat x={250} y={120} angle={-20} />
      <Ball cx={132} cy={130} r={6.5} />
    </>
  );
}

function Gully() {
  return (
    <>
      <Backdrop id="gl" floor="#5C5148" />
      {/* A street wall with bricks, chalked stumps on it, a tennis ball and a bat. */}
      <Rect x={70} y={30} width={250} height={110} fill="#6B4F45" />
      <G stroke="#4A352E" strokeWidth={1.2}>
        {[48, 66, 84, 102, 120].map((y) => (
          <Line key={y} x1={70} y1={y} x2={320} y2={y} />
        ))}
        {[30, 48, 66, 84, 102, 120].map((y, r) => Array.from({ length: 9 }, (_, i) => 70 + i * 30 + (r % 2 ? 15 : 0)).map((x) => <Line key={`${x}-${y}`} x1={x} y1={y} x2={x} y2={y + 18} />))}
      </G>
      <Rect x={0} y={140} width={320} height={60} fill="#3E3A36" />
      <Line x1={0} y1={170} x2={320} y2={170} stroke={CREAM} strokeWidth={2} strokeDasharray="14 12" opacity={0.35} />
      <G stroke={CREAM} strokeWidth={3} strokeLinecap="round" opacity={0.92}>
        <Line x1={190} y1={84} x2={190} y2={138} />
        <Line x1={202} y1={84} x2={202} y2={138} />
        <Line x1={214} y1={84} x2={214} y2={138} />
        <Line x1={186} y1={80} x2={218} y2={80} />
      </G>
      <Bat x={262} y={128} angle={-14} />
      <Ball cx={140} cy={150} r={7.5} color="#D7E35A" seam={false} />
      <Path d="M 133 148 Q 140 152 147 148" stroke="#fff" strokeWidth={1} fill="none" opacity={0.8} />
    </>
  );
}

function Football() {
  return (
    <>
      <Backdrop id="fb" />
      <Path d="M 0 120 L 320 100 L 320 200 L 0 200 Z" fill="url(#fbfloor)" />
      <Path d="M 0 150 Q 160 120 320 132" stroke={CREAM} strokeWidth={1.4} fill="none" opacity={0.4} />
      {/* The goal and its net. */}
      <G stroke={CREAM} strokeWidth={0.8} opacity={0.4}>
        {Array.from({ length: 11 }, (_, i) => 172 + i * 12).map((x) => (
          <Line key={x} x1={x} y1={48} x2={x + 6} y2={104} />
        ))}
        {[58, 70, 82, 94].map((y) => (
          <Line key={y} x1={172} y1={y} x2={298} y2={y - 2} />
        ))}
      </G>
      <Path d="M 166 106 L 166 44 L 300 40 L 300 102" stroke={CREAM} strokeWidth={4} fill="none" strokeLinejoin="round" />
      {/* The ball. */}
      <Circle cx={128} cy={136} r={20} fill="#fff" />
      <Path d="M 128 126 L 136 132 L 133 141 L 123 141 L 120 132 Z" fill={PINE} />
      <Path d="M 110 128 L 117 131 M 146 128 L 139 131 M 121 152 L 123 144 M 135 152 L 133 144" stroke={PINE} strokeWidth={1.6} />
      <Ellipse cx={128} cy={158} rx={18} ry={3} fill={PINE} opacity={0.5} />
    </>
  );
}

function NetCourt({ id, floor }: { id: string; floor: string }) {
  return (
    <>
      <Backdrop id={id} floor={floor} />
      <Path d="M 0 132 L 320 112 L 320 200 L 0 200 Z" fill={`url(#${id}floor)`} />
      <Path d="M 30 186 L 70 128 M 290 186 L 268 116" stroke={CREAM} strokeWidth={1.2} opacity={0.45} />
      {/* The net across the court. */}
      <Line x1={40} y1={88} x2={40} y2={136} stroke={CREAM} strokeWidth={3} />
      <Line x1={300} y1={74} x2={300} y2={118} stroke={CREAM} strokeWidth={3} />
      <G stroke={CREAM} strokeWidth={0.7} opacity={0.4}>
        {Array.from({ length: 22 }, (_, i) => 40 + i * 12).map((x) => (
          <Line key={x} x1={x} y1={90 - (x - 40) * 0.054} x2={x} y2={110 - (x - 40) * 0.054} />
        ))}
        <Line x1={40} y1={100} x2={300} y2={86} />
      </G>
      <Line x1={40} y1={90} x2={300} y2={76} stroke={CREAM} strokeWidth={2.4} />
    </>
  );
}

function Badminton() {
  return (
    <>
      <NetCourt id="bd" floor="#3F6B57" />
      {/* A shuttlecock in flight and a racket. */}
      <G transform="rotate(-30 150 60)">
        <Path d="M 140 40 L 160 40 L 166 78 L 134 78 Z" fill={CREAM} opacity={0.95} />
        <G stroke="#C9BFA8" strokeWidth={0.9}>
          <Line x1={145} y1={40} x2={141} y2={78} />
          <Line x1={150} y1={40} x2={150} y2={78} />
          <Line x1={155} y1={40} x2={159} y2={78} />
        </G>
        <Path d="M 140 40 Q 150 28 160 40 Z" fill="#fff" />
        <Rect x={141} y={34} width={18} height={8} rx={4} fill={RED} />
      </G>
      <G transform="rotate(28 250 120)">
        <Ellipse cx={250} cy={96} rx={20} ry={26} fill="none" stroke={LILAC} strokeWidth={4} />
        <G stroke={CREAM} strokeWidth={0.6} opacity={0.7}>
          {[-12, -6, 0, 6, 12].map((d) => (
            <Line key={`a${d}`} x1={250 + d} y1={72} x2={250 + d} y2={120} />
          ))}
          {[-16, -8, 0, 8, 16].map((d) => (
            <Line key={`b${d}`} x1={232} y1={96 + d} x2={268} y2={96 + d} />
          ))}
        </G>
        <Rect x={248} y={122} width={4} height={36} rx={2} fill={LILAC} />
        <Rect x={246.5} y={146} width={7} height={18} rx={3} fill="#2A2A2A" />
      </G>
    </>
  );
}

function Pickleball() {
  return (
    <>
      <NetCourt id="pk" floor="#3E6488" />
      {/* A solid paddle and the holed ball. */}
      <G transform="rotate(-24 236 104)">
        <Rect x={212} y={62} width={48} height={60} rx={20} fill={LILAC} />
        <Rect x={218} y={68} width={14} height={48} rx={7} fill="#fff" opacity={0.18} />
        <Rect x={230} y={120} width={12} height={34} rx={5} fill="#2A2A2A" />
      </G>
      <Circle cx={138} cy={64} r={13} fill="#E8DA4E" />
      {[
        [133, 58],
        [143, 58],
        [138, 66],
        [131, 69],
        [145, 69],
      ].map(([x, y]) => (
        <Circle key={`${x}${y}`} cx={x} cy={y} r={2} fill="#B8AA2E" />
      ))}
    </>
  );
}

function Tennis() {
  return (
    <>
      <NetCourt id="tn" floor="#4C6E8C" />
      <G transform="rotate(30 244 106)">
        <Ellipse cx={244} cy={80} rx={24} ry={30} fill="none" stroke={CREAM} strokeWidth={4} />
        <G stroke={CREAM} strokeWidth={0.6} opacity={0.6}>
          {[-16, -8, 0, 8, 16].map((d) => (
            <Line key={`a${d}`} x1={244 + d} y1={52} x2={244 + d} y2={108} />
          ))}
          {[-20, -10, 0, 10, 20].map((d) => (
            <Line key={`b${d}`} x1={222} y1={80 + d} x2={266} y2={80 + d} />
          ))}
        </G>
        <Rect x={241} y={110} width={6} height={42} rx={3} fill={LILAC} />
      </G>
      <Circle cx={140} cy={62} r={12} fill="#D7E35A" />
      <Path d="M 130 56 Q 140 64 130 70 M 150 56 Q 140 62 150 70" stroke="#fff" strokeWidth={1.4} fill="none" opacity={0.85} />
    </>
  );
}

function Basketball() {
  return (
    <>
      <Backdrop id="bb" floor="#8A5A3C" />
      <Path d="M 0 140 L 320 124 L 320 200 L 0 200 Z" fill="url(#bbfloor)" />
      <Path d="M 120 200 Q 170 150 250 148" stroke={CREAM} strokeWidth={1.4} fill="none" opacity={0.4} />
      {/* Backboard, rim and net. */}
      <Rect x={214} y={28} width={76} height={50} rx={3} fill={CREAM} opacity={0.92} />
      <Rect x={238} y={46} width={28} height={22} fill="none" stroke={RED} strokeWidth={2} />
      <Ellipse cx={252} cy={80} rx={18} ry={4} fill="none" stroke={RED} strokeWidth={3} />
      <Path d="M 236 82 L 242 104 L 262 104 L 268 82 M 244 82 L 248 104 M 252 82 L 252 104 M 260 82 L 256 104" stroke={CREAM} strokeWidth={1} fill="none" opacity={0.8} />
      <Rect x={248} y={78} width={8} height={2} fill={RED} />
      {/* The ball. */}
      <Circle cx={140} cy={112} r={22} fill="#D9772B" />
      <Path d="M 118 112 L 162 112 M 140 90 L 140 134 M 124 96 Q 140 112 124 128 M 156 96 Q 140 112 156 128" stroke={PINE} strokeWidth={1.6} fill="none" />
    </>
  );
}

function Volleyball() {
  return (
    <>
      <NetCourt id="vb" floor="#7A6440" />
      <Circle cx={150} cy={58} r={20} fill={CREAM} />
      <Path d="M 150 38 Q 138 58 150 78 M 131 52 Q 150 54 168 46 M 134 70 Q 152 62 168 70" stroke={LILAC} strokeWidth={2.4} fill="none" />
    </>
  );
}

function TableTennis() {
  return (
    <>
      <Backdrop id="tt" floor="#2F4F6E" />
      <Path d="M 40 150 L 110 98 L 300 98 L 300 150 Z" fill="#2F5E8C" />
      <Path d="M 40 150 L 300 150 L 300 158 L 40 158 Z" fill="#244A6E" />
      <Line x1={205} y1={98} x2={170} y2={150} stroke={CREAM} strokeWidth={1.4} opacity={0.6} />
      <Path d="M 75 124 L 300 124" stroke={CREAM} strokeWidth={0} />
      <Path d="M 102 104 L 300 104 L 300 92 L 110 92 Z" fill={CREAM} opacity={0.35} />
      <G transform="rotate(-20 250 70)">
        <Circle cx={250} cy={60} r={22} fill={RED} />
        <Rect x={246} y={80} width={8} height={24} rx={3} fill="#5A3A22" />
      </G>
      <Circle cx={150} cy={64} r={6} fill="#fff" />
    </>
  );
}

function Other() {
  return (
    <>
      <Backdrop id="ot" />
      <Path d="M 0 120 L 320 100 L 320 200 L 0 200 Z" fill="url(#otfloor)" />
      <Path d="M 160 106 L 160 200 M 0 160 Q 160 130 320 140" stroke={CREAM} strokeWidth={1.2} fill="none" opacity={0.35} />
      <Circle cx={160} cy={150} r={24} fill="none" stroke={CREAM} strokeWidth={1.2} opacity={0.35} />
    </>
  );
}

const SCENES: Record<SceneKind, () => React.JSX.Element> = {
  box: BoxCricket,
  cricket: OpenCricket,
  gully: Gully,
  football: Football,
  badminton: Badminton,
  pickleball: Pickleball,
  tennis: Tennis,
  basketball: Basketball,
  volleyball: Volleyball,
  tabletennis: TableTennis,
  other: Other,
};

/** The scene for a sport, filling its box (cropped from the middle). */
export function SportScene({ sport, kind, width = '100%', height = '100%' }: { sport?: string | null; kind?: SceneKind; width?: number | string; height?: number | string }) {
  const Scene = SCENES[kind ?? sceneKind(sport)];
  return (
    <Svg width={width} height={height} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Scene />
    </Svg>
  );
}
