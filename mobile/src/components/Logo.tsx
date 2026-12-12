import Svg, { G, Path, Rect } from 'react-native-svg';

/** Static N mark from brand/neto-logo.svg (final frame, no animation). */
const P1 = 'M30 94 C30 71.33 30 48.67 30 26 C35 31.67 40 37.33 45 43 C50 48.67 55 54.33 60 60';
const P2 = 'M60 60 C65 65.67 70 71.33 75 77 C80 82.67 85 88.33 90 94 C90 71.33 90 48.67 90 26';

export function Logo({ size = 40 }: { size?: number }) {
  const layer = (dx: number, dy: number, stroke: string, width: number, opacity = 1) => (
    <G transform={`translate(${dx} ${dy})`} stroke={stroke} strokeWidth={width} opacity={opacity} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <Path d={P1} />
      <Path d={P2} />
    </G>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect width={120} height={120} rx={28} fill="#17192b" />
      {layer(0, 3.5, '#a86f00', 17)}
      {layer(0, 0, '#f7b500', 17)}
      {layer(-2.2, -2.6, '#fff1b8', 5.5, 0.9)}
    </Svg>
  );
}
