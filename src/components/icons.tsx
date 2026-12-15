/**
 * Small line icons drawn with react-native-svg, used in place of emoji across the app.
 * Medals keep their emoji (see medal.tsx); everything else uses these or plain text.
 */
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const P = {
  pin: 'M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z',
  heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
  star: 'M12 3l2.8 5.8 6.2.8-4.5 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.8z',
} as const;

type Shape = () => React.ReactNode;

const SHAPES = {
  pin: () => (
    <>
      <Path d={P.pin} />
      <Circle cx={12} cy={9} r={2.5} />
    </>
  ),
  calendar: () => (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={2} />
      <Path d="M16 3v4M8 3v4M3 10h18" />
    </>
  ),
  clock: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  people: () => (
    <>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" />
      <Circle cx={17} cy={9} r={2.5} />
      <Path d="M17 14.5c2.4 0 4 1.6 4.5 4.5" />
    </>
  ),
  user: () => (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c1-4 4-6 8-6s7 2 8 6" />
    </>
  ),
  rupee: () => <Path d="M6 4h12M6 8h12M9 4c4 0 5.5 2 5.5 4s-1.5 4.5-5.5 4.5H7l8 7.5" />,
  note: () => <Path d="M5 3h10l4 4v14H5zM9 12h6M9 16h6" />,
  phone: () => <Path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
  chat: () => <Path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z" />,
  compass: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </>
  ),
  map: () => <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />,
  search: () => (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-4-4" />
    </>
  ),
  bell: () => <Path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20.5a2 2 0 0 0 4 0" />,
  settings: () => (
    <>
      <Path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <Circle cx={16} cy={6} r={2} />
      <Circle cx={10} cy={12} r={2} />
      <Circle cx={18} cy={18} r={2} />
    </>
  ),
  share: () => <Path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />,
  external: () => <Path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  edit: () => <Path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  shield: () => <Path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  exit: () => <Path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10" />,
  vibrate: () => (
    <>
      <Rect x={8} y={4} width={8} height={16} rx={2} />
      <Path d="M4 9v6M20 9v6" />
    </>
  ),
  image: () => (
    <>
      <Rect x={3} y={4} width={18} height={16} rx={2} />
      <Circle cx={9} cy={10} r={2} />
      <Path d="M21 16l-5-5-9 9" />
    </>
  ),
  camera: () => (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <Circle cx={12} cy={13} r={3.5} />
    </>
  ),
  star: () => <Path d={P.star} />,
  heart: () => <Path d={P.heart} />,
  trophy: () => <Path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M9 17h6" />,
  gavel: () => <Path d="M14 3l7 7-3 3-7-7zM12.5 8.5L4 17l3 3 8.5-8.5M13 21h8" />,
  live: () => (
    <>
      <Circle cx={12} cy={12} r={2} />
      <Path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13" />
    </>
  ),
  chart: () => <Path d="M4 17l5-5 4 3 7-7M15 8h5v5" />,
  coin: () => (
    <>
      <Circle cx={12} cy={12} r={8.5} />
      <Circle cx={12} cy={12} r={4.5} />
    </>
  ),
  counter: () => <Path d="M9 4L7 20M17 4l-2 16M4 9h16M3 15h16" />,
  board: () => (
    <>
      <Rect x={3} y={4} width={18} height={12} rx={2} />
      <Path d="M12 4v12M8 21h8M12 16v5" />
    </>
  ),
  ball: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M6 6c3.2 3.2 3.2 8.8 0 12M18 6c-3.2 3.2-3.2 8.8 0 12" />
    </>
  ),
  bat: () => (
    <>
      <Path d="M16 3l5 5-9 9-5-5zM9.5 14.5L4 20" />
      <Circle cx={18.5} cy={18.5} r={2} />
    </>
  ),
  hourglass: () => <Path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" />,
  check: () => <Path d="M5 12.5l4.5 4.5L19 7" />,
  close: () => <Path d="M6 6l12 12M18 6L6 18" />,
  flame: () => <Path d="M12 21c-4 0-7-2.8-7-6.5 0-4 4-6 4-10 3 1.5 4 4 4 6 1-1 1.5-2 1.5-3 2.5 2 3.5 4.5 3.5 7 0 3.7-2 6.5-6 6.5z" />,
  bulb: () => <Path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />,
  // A turf, seen from above: the pitch, its halfway line and centre circle, and a box at each end (his ask, 15 Dec
  // 2026: "turfs should feel like turfs not location").
  venue: () => (
    <>
      <Rect x={2.5} y={5} width={19} height={14} rx={1.5} />
      <Path d="M12 5v14M2.5 9.5h3v5h-3M21.5 9.5h-3v5h3" />
      <Circle cx={12} cy={12} r={2.4} />
    </>
  ),
  /** A roof over a ground: covered or partly covered. */
  roof: () => <Path d="M3 9l9-5 9 5M5 9v10M19 9v10M3 19h18M9 19v-5h6v5" />,
  inbox: () => <Path d="M3 13h5l1.5 3h5l1.5-3h5M6 5h12l3 8v6H3v-6z" />,
  warning: () => <Path d="M12 4l9 16H3zM12 10v4M12 17v.5" />,
  plus: () => <Path d="M12 5v14M5 12h14" />,
  archive: () => <Path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4" />,
  tag: () => (
    <>
      <Path d="M3 12V4h8l10 10-8 8z" />
      <Circle cx={7.5} cy={7.5} r={1.2} />
    </>
  ),
  megaphone: () => <Path d="M3 10v4h4l8 5V5L7 10zM18.5 9a4 4 0 0 1 0 6" />,
  grid: () => <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
  sun: () => (
    <>
      <Circle cx={12} cy={12} r={4} />
      <Path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: () => <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  sunrise: () => <Path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M4.9 10.9l1.4 1.4M19.1 10.9l-1.4 1.4M9.5 6.5L12 4l2.5 2.5" />,
  ticket: () => <Path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3zM14 4v12" />,
  sparkle: () => <Path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />,
  undo: () => <Path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  swap: () => <Path d="M7 20V4M3.5 7.5L7 4l3.5 3.5M17 4v16M13.5 16.5L17 20l3.5-3.5" />,
  football: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 8.5l3.3 2.4-1.3 3.9h-4l-1.3-3.9zM12 8.5V3M15.3 10.9l5.2-1.7M14 14.8l3.2 4.4M10 14.8l-3.2 4.4M8.7 10.9L3.5 9.2" />
    </>
  ),
  basketball: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M3 12h18M12 3v18M5.8 5.5c2.8 3.4 2.8 9.6 0 13M18.2 5.5c-2.8 3.4-2.8 9.6 0 13" />
    </>
  ),
  volleyball: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 3c-1.5 4-.5 7.5 3 9.5M20.6 14.5c-3.6-2.2-7.4-2-10.3.5M5 18c2.8-2.5 4.4-6 4-10" />
    </>
  ),
  shuttle: () => <Path d="M10 17h4l3-11H7zM12 17v3.5M9.5 6l-1-3M14.5 6l1-3M12 6V3M10.5 11h3" />,
  racket: () => (
    <>
      <Circle cx={14.5} cy={9.5} r={6} />
      <Path d="M10.3 13.7L3.5 20.5M11 7.5h7M11 11.5h7M13 4v11M16.5 4v11" />
    </>
  ),
  paddle: () => (
    <>
      <Circle cx={10} cy={10} r={6.5} />
      <Path d="M14.6 14.6l5.4 5.4" />
      <Circle cx={19} cy={5} r={1.8} />
    </>
  ),
} satisfies Record<string, Shape>;

export type IconName = keyof typeof SHAPES;

const FILLED: ReadonlySet<IconName> = new Set<IconName>(['heart', 'star']);

/**
 * A line icon. `filled` paints heart and star solid (a saved turf, a favourite tool).
 * Decorative by default: the text next to it carries the meaning for screen readers.
 */
export function Icon({ name, size = 20, color, filled = false, strokeWidth = 1.9 }: { name: IconName; size?: number; color: string; filled?: boolean; strokeWidth?: number }) {
  const fill = filled && FILLED.has(name) ? color : 'none';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" accessible={false} pointerEvents="none">
      {SHAPES[name]()}
    </Svg>
  );
}

/** A line icon for a sport name as the site writes it ('cricket', 'Box Cricket', '5v5 football'...). */
export function sportIconName(sport: string | null | undefined): IconName {
  const s = (sport ?? '').toLowerCase().replace(/[_-]/g, ' ');
  if (s.includes('cricket')) return 'bat';
  if (s.includes('basketball')) return 'basketball';
  if (s.includes('volleyball')) return 'volleyball';
  if (s.includes('football') || s.includes('futsal') || s.includes('soccer')) return 'football';
  if (s.includes('badminton')) return 'shuttle';
  if (s.includes('table tennis') || s.includes('pickleball')) return 'paddle';
  if (s.includes('tennis') || s.includes('padel')) return 'racket';
  return 'ball';
}

/**
 * A sport's own colour, so cards for different sports look different at a glance (Games list).
 * Used as a soft tint behind the sport (about 18 to 22 percent) and at full strength for its icon.
 */
export function sportHue(sport: string | null | undefined): string {
  const s = (sport ?? '').toLowerCase().replace(/[_-]/g, ' ');
  if (s.includes('cricket')) return '#5E9A4B';
  if (s.includes('basketball')) return '#D2773A';
  if (s.includes('volleyball')) return '#C49A2C';
  if (s.includes('football') || s.includes('futsal') || s.includes('soccer')) return '#2F9277';
  if (s.includes('badminton')) return '#8B70C8';
  if (s.includes('table tennis')) return '#C55448';
  if (s.includes('pickleball')) return '#3F86B0';
  if (s.includes('tennis') || s.includes('padel')) return '#A3A21E';
  return '#7D857C';
}
