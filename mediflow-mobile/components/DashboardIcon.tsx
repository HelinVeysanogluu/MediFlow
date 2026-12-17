import Svg, { Path } from 'react-native-svg';

const paths = {
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0z',
  layers: 'm12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5',
  building: 'M4 21V5h10v16M14 10h6v11M2 21h20M7 8h4M7 12h4M7 16h4M17 13v2M17 17v2',
  heart: 'M20 5c-3-3-6-1-8 1C10 4 7 2 4 5c-4 4 0 9 8 15 8-6 12-11 8-15zM3 12h5l2-4 4 8 2-4h5',
  home: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
  calendar: 'M8 3v4m8-4v4M4 10h16M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm2 9h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  bell: 'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9zm-8 12a2 2 0 0 0 4 0',
  queue: 'M10 5h10m-10 7h10m-10 7h10M4 4l2-1v5M4 13c0-2 3-2 3 0 0 1-3 2-3 4h3',
  people: 'M14 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM4 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M17 5.2a3 3 0 0 1 0 5.6M22 20v-2a4 4 0 0 0-2.5-3.7',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2',
  check: 'm5 12 4 4L19 6',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  back: 'm15 5-7 7 7 7',
};

export type DashboardIconName = keyof typeof paths;

export default function DashboardIcon({ name, size = 22, color }: {
  name: DashboardIconName;
  size?: number;
  color: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path d={paths[name]} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
