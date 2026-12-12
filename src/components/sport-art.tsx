import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

/**
 * A sport's playing area drawn from above in thin lines: a cricket pitch,
 * a football field, a basketball court, a net court. Used behind the game
 * page's title when the game has no turf photo. Pure decoration.
 */

type Kind = 'cricket' | 'football' | 'basketball' | 'volleyball' | 'net' | 'table' | 'other';

export function courtKind(sport: string | null | undefined): Kind {
  const s = (sport ?? '').toLowerCase().replace(/[_-]/g, ' ');
  if (s.includes('cricket')) return 'cricket';
  if (s.includes('basket')) return 'basketball';
  if (s.includes('volley')) return 'volleyball';
  if (s.includes('table')) return 'table';
  if (s.includes('foot') || s.includes('futsal') || s.includes('soccer')) return 'football';
  if (s.includes('badminton') || s.includes('tennis') || s.includes('pickle') || s.includes('padel')) return 'net';
  return 'other';
}

export function SportArt({ sport, color, width = 320, height = 200 }: { sport: string | null | undefined; color: string; width?: number; height?: number }) {
  const k = courtKind(sport);
  const p = { stroke: color, strokeWidth: 1.6, fill: 'none' as const };
  return (
    <Svg width={width} height={height} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">
      {k === 'cricket' ? (
        <>
          {/* Boundary, 30-yard circle, the pitch with its creases and stumps. */}
          <Circle cx={160} cy={100} r={150} {...p} opacity={0.5} />
          <Circle cx={160} cy={100} r={92} {...p} strokeDasharray="4 6" />
          <Rect x={147} y={42} width={26} height={116} {...p} />
          <Line x1={140} y1={56} x2={180} y2={56} {...p} />
          <Line x1={140} y1={144} x2={180} y2={144} {...p} />
          <Line x1={147} y1={48} x2={173} y2={48} {...p} />
          <Line x1={147} y1={152} x2={173} y2={152} {...p} />
          {[154, 160, 166].map((x) => (
            <Circle key={`t${x}`} cx={x} cy={48} r={1.8} fill={color} />
          ))}
          {[154, 160, 166].map((x) => (
            <Circle key={`b${x}`} cx={x} cy={152} r={1.8} fill={color} />
          ))}
        </>
      ) : k === 'football' ? (
        <>
          <Rect x={20} y={20} width={280} height={160} {...p} />
          <Line x1={160} y1={20} x2={160} y2={180} {...p} />
          <Circle cx={160} cy={100} r={28} {...p} />
          <Circle cx={160} cy={100} r={2.5} fill={color} />
          <Rect x={20} y={58} width={44} height={84} {...p} />
          <Rect x={20} y={80} width={16} height={40} {...p} />
          <Rect x={256} y={58} width={44} height={84} {...p} />
          <Rect x={284} y={80} width={16} height={40} {...p} />
          <Path d="M64 84a18 18 0 0 1 0 32M256 84a18 18 0 0 0 0 32" {...p} />
        </>
      ) : k === 'basketball' ? (
        <>
          <Rect x={20} y={20} width={280} height={160} {...p} />
          <Line x1={160} y1={20} x2={160} y2={180} {...p} />
          <Circle cx={160} cy={100} r={24} {...p} />
          <Rect x={20} y={74} width={58} height={52} {...p} />
          <Rect x={242} y={74} width={58} height={52} {...p} />
          <Path d="M78 82a18 18 0 0 1 0 36M242 82a18 18 0 0 0 0 36" {...p} />
          <Path d="M20 32h18a68 68 0 0 1 0 136H20M300 32h-18a68 68 0 0 0 0 136h18" {...p} />
          <Circle cx={30} cy={100} r={4} {...p} />
          <Circle cx={290} cy={100} r={4} {...p} />
        </>
      ) : k === 'volleyball' ? (
        <>
          <Rect x={40} y={34} width={240} height={132} {...p} />
          <Line x1={160} y1={24} x2={160} y2={176} stroke={color} strokeWidth={3} />
          <Line x1={120} y1={34} x2={120} y2={166} {...p} />
          <Line x1={200} y1={34} x2={200} y2={166} {...p} />
        </>
      ) : k === 'net' ? (
        <>
          {/* Doubles and singles lines, service lines, centre line, the net. */}
          <Rect x={30} y={34} width={260} height={132} {...p} />
          <Line x1={30} y1={50} x2={290} y2={50} {...p} />
          <Line x1={30} y1={150} x2={290} y2={150} {...p} />
          <Line x1={100} y1={50} x2={100} y2={150} {...p} />
          <Line x1={220} y1={50} x2={220} y2={150} {...p} />
          <Line x1={100} y1={100} x2={220} y2={100} {...p} />
          <Line x1={160} y1={26} x2={160} y2={174} stroke={color} strokeWidth={3} />
        </>
      ) : k === 'table' ? (
        <>
          <Rect x={70} y={50} width={180} height={100} rx={4} {...p} />
          <Line x1={70} y1={100} x2={250} y2={100} {...p} />
          <Line x1={160} y1={42} x2={160} y2={158} stroke={color} strokeWidth={3} />
        </>
      ) : (
        <>
          <Rect x={30} y={30} width={260} height={140} rx={12} {...p} />
          <Line x1={160} y1={30} x2={160} y2={170} {...p} />
          <Circle cx={160} cy={100} r={26} {...p} />
        </>
      )}
    </Svg>
  );
}
