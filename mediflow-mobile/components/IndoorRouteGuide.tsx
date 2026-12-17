import { createElement, memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, Switch, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { WebView } from 'react-native-webview';
import { floorLabel, type GuideEntry } from '../lib/hospital-guide';
import { indoor3DMapHtml, type Indoor3DSceneData } from '../lib/indoor-3d-html';
import { destinationKey, findIndoorRoute, routeSteps, type IndoorMap, type RouteLeg, type RoutePoint, type RouteStep } from '../lib/indoor-routing';
import { cardShadow, theme } from '../lib/theme';

const METERS_PER_UNIT = 0.5;
const WALK_SPEED = 1.2;
const CONNECTOR_SECONDS = { lift: 60, stairs: 30 } as const;

const C = {
  accent: theme.accent, ink: theme.ink, muted: theme.muted, pale: theme.lavender, line: theme.border,
  route: '#B6A3EF', start: '#16A34A', target: '#E0245E', corridor: '#ECE8F7', block: '#F3EFFC', door: '#D6CDEE',
};

type Route = NonNullable<ReturnType<typeof findIndoorRoute>>;
type Kind = 'start' | 'walk' | 'left' | 'right' | 'lift' | 'stairs' | 'target';
type GuideStep = RouteStep & { kind: Kind; legs: RouteLeg[]; first: number; meters: number; seconds: number; toFloor?: number };
type Box = { x: number; y: number; w: number; h: number };
type XY = { x: number; y: number };

const legLength = (leg: RouteLeg) => Math.hypot(leg.to.x - leg.from.x, leg.to.y - leg.from.y);
const floorShort = (floor: number) => (floor < 0 ? `B${-floor}` : floor === 0 ? 'Z' : `${floor}`);
const formatMeters = (m: number) => `~${Math.max(5, Math.round(m / 5) * 5)} m`;
const formatSeconds = (s: number) => (s < 50 ? `${Math.max(10, Math.round(s / 10) * 10)} sn` : `${Math.max(1, Math.round(s / 60))} dk`);

function buildSteps(route: Route): GuideStep[] {
  const raw = routeSteps(route);
  const path = [route.start, ...route.legs.map(leg => leg.to)];
  const indexes: number[] = [];
  let cursor = 0;
  for (const step of raw) {
    let index = path.findIndex((point, k) => k >= cursor && point.id === step.point.id);
    if (index < 0) index = cursor;
    indexes.push(index);
    cursor = index;
  }
  return raw.map((step, n) => {
    const first = indexes[n];
    const legs = route.legs.slice(first, n + 1 < raw.length ? indexes[n + 1] : first);
    const connector = legs.find(leg => leg.kind !== 'walk');
    const meters = legs.filter(leg => leg.kind === 'walk').reduce((sum, leg) => sum + legLength(leg), 0) * METERS_PER_UNIT;
    const floorsMoved = legs.filter(leg => leg.kind === 'stairs').length;
    const seconds = meters / WALK_SPEED + (connector?.kind === 'lift' ? CONNECTOR_SECONDS.lift : floorsMoved * CONNECTOR_SECONDS.stairs);
    const kind: Kind = n === 0 ? 'start' : n === raw.length - 1 ? 'target' : connector ? (connector.kind as 'lift' | 'stairs')
      : step.text.startsWith('Sola') ? 'left' : step.text.startsWith('Sağa') ? 'right' : 'walk';
    return { ...step, kind, legs, first, meters, seconds, toFloor: connector ? legs[legs.length - 1].to.floor : undefined };
  });
}

function chainsOf(legs: RouteLeg[]): XY[][] {
  const chains: XY[][] = [];
  let lastId: string | null = null;
  for (const leg of legs) {
    if (leg.from.id === lastId) chains[chains.length - 1].push(leg.to);
    else chains.push([leg.from, leg.to]);
    lastId = leg.to.id;
  }
  return chains;
}

const toPoints = (chain: XY[]) => chain.map(p => `${p.x},${p.y}`).join(' ');

function chevrons(chain: XY[], every = 24) {
  const out: { x: number; y: number; angle: number }[] = [];
  let walked = 0;
  let next = 12;
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1], b = chain[i], length = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    while (next <= walked + length - 4) {
      const k = (next - walked) / length;
      out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle });
      next += every;
    }
    walked += length;
  }
  return out;
}

function fit(x1: number, y1: number, x2: number, y2: number, aspect: number, minW = 0): Box {
  let w = Math.max(x2 - x1, minW), h = y2 - y1;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  return { x: (x1 + x2) / 2 - w / 2, y: (y1 + y2) / 2 - h / 2, w, h };
}

function boundsOf(points: XY[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

function IconPaths({ kind, color }: { kind: Kind; color: string }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  switch (kind) {
    case 'start': return <><Path d="M4 21h16M7 21V4h10v17" {...stroke} /><Circle cx={14} cy={12.5} r={1.2} fill={color} /></>;
    case 'left': return <Path d="M17 20v-7a4 4 0 0 0-4-4H6M10 5L6 9l4 4" {...stroke} />;
    case 'right': return <Path d="M7 20v-7a4 4 0 0 1 4-4h7M14 5l4 4-4 4" {...stroke} />;
    case 'lift': return <><Rect x={5} y={3} width={14} height={18} rx={2.5} {...stroke} /><Path d="M9 10l3-3 3 3zM9 14l3 3 3-3z" fill={color} /></>;
    case 'stairs': return <Path d="M3 20h5v-5h5v-5h5V5h3" {...stroke} />;
    case 'target': return <><Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" {...stroke} /><Circle cx={12} cy={9.5} r={2.4} fill={color} /></>;
    default: return <Path d="M12 20V5M6 11l6-6 6 6" {...stroke} />;
  }
}

function StepIcon({ kind, color, size = 26 }: { kind: Kind; color: string; size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24"><IconPaths kind={kind} color={color} /></Svg>;
}

function Label({ x, y, text, color = C.muted, weight = '600', size = 9, anchor = 'middle' }: {
  x: number; y: number; text: string; color?: string; weight?: '500' | '600' | '700' | '800'; size?: number; anchor?: 'start' | 'middle' | 'end';
}) {
  return (
    <G>
      <SvgText x={x} y={y} fontSize={size} fontWeight={weight} textAnchor={anchor} fill="#FFF" stroke="#FFF" strokeWidth={3.2} strokeLinejoin="round">{text}</SvgText>
      <SvgText x={x} y={y} fontSize={size} fontWeight={weight} textAnchor={anchor} fill={color}>{text}</SvgText>
    </G>
  );
}

function createViewport() {
  const tx = new Animated.Value(0);
  const ty = new Animated.Value(0);
  const scale = new Animated.Value(1);
  let state = { tx: 0, ty: 0, s: 1 };
  let base: Box = { x: 0, y: 0, w: 360, h: 260 };
  let size = { w: 340, h: 300 };
  let anim: Animated.CompositeAnimation | null = null;
  let gesture: { tx: number; ty: number; s: number; distance: number | null } | null = null;

  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  const clampState = (next: { tx: number; ty: number; s: number }) => {
    const s = clamp(next.s, 0.7, 3.2);
    const maxX = size.w * s * 0.6;
    const maxY = size.h * s * 0.6;
    return { s, tx: clamp(next.tx, -maxX, maxX), ty: clamp(next.ty, -maxY, maxY) };
  };
  const apply = (next: { tx: number; ty: number; s: number }) => {
    state = clampState(next);
    tx.setValue(state.tx);
    ty.setValue(state.ty);
    scale.setValue(state.s);
  };
  const stop = () => {
    anim?.stop();
    anim = null;
  };
  const boxToTransform = (target: Box) => {
    const pxPerUnit = size.w / base.w;
    const s = clamp(base.w / target.w, 0.7, 3.2);
    const baseCx = base.x + base.w / 2;
    const baseCy = base.y + base.h / 2;
    const targetCx = target.x + target.w / 2;
    const targetCy = target.y + target.h / 2;
    return clampState({ s, tx: -(targetCx - baseCx) * pxPerUnit * s, ty: -(targetCy - baseCy) * pxPerUnit * s });
  };
  const animateTo = (target: Box, instant = false) => {
    stop();
    const next = boxToTransform(target);
    if (instant) { apply(next); return; }
    state = next;
    const cfg = { duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    anim = Animated.parallel([
      Animated.timing(tx, { toValue: next.tx, ...cfg }),
      Animated.timing(ty, { toValue: next.ty, ...cfg }),
      Animated.timing(scale, { toValue: next.s, ...cfg }),
    ]);
    anim.start(() => { anim = null; });
  };
  const zoomTo = (nextScale: number, from = state, animate = false) => {
    const s = clamp(nextScale, 0.7, 3.2);
    const ratio = s / from.s;
    const next = clampState({ s, tx: from.tx * ratio, ty: from.ty * ratio });
    if (!animate) { apply(next); return; }
    stop();
    state = next;
    const cfg = { duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    anim = Animated.parallel([
      Animated.timing(tx, { toValue: next.tx, ...cfg }),
      Animated.timing(ty, { toValue: next.ty, ...cfg }),
      Animated.timing(scale, { toValue: next.s, ...cfg }),
    ]);
    anim.start(() => { anim = null; });
  };

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { stop(); gesture = { ...state, distance: null }; },
    onPanResponderMove: (event, gs) => {
      if (!gesture) return;
      const touches = event.nativeEvent.touches;
      if (touches.length >= 2) {
        const distance = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        if (!gesture.distance) { gesture = { ...state, distance }; return; }
        zoomTo(gesture.s * (distance / gesture.distance), gesture);
      } else if (!gesture.distance) {
        apply({ s: gesture.s, tx: gesture.tx + gs.dx, ty: gesture.ty + gs.dy });
      }
    },
    onPanResponderRelease: () => { gesture = null; },
    onPanResponderTerminate: () => { gesture = null; },
  });

  return {
    panHandlers: responder.panHandlers,
    style: { transform: [{ translateX: tx }, { translateY: ty }, { scale }] },
    configure: (nextBase: Box, nextSize: { w: number; h: number }) => { base = nextBase; size = nextSize; },
    animateTo, stop,
    zoom: (factor: number) => zoomTo(state.s * factor, state, true),
  };
}

const MapSvg = memo(function MapSvg({ map, route, steps, step, viewFloor, floorPoints, base, demo }: {
  map: IndoorMap; route: Route; steps: GuideStep[]; step: GuideStep; viewFloor: number; floorPoints: RoutePoint[]; base: Box; demo: boolean;
}) {
  const pointMap = new Map(floorPoints.map(point => [point.id, point]));
  const doors = new Set(Object.values(map.destinations));
  const connectorKind = new Map<string, 'lift' | 'stairs'>();
  for (const link of map.links) if (link.kind !== 'walk') { connectorKind.set(link.from, link.kind); connectorKind.set(link.to, link.kind); }
  const floorLegs = route.legs.map((leg, index) => ({ leg, index })).filter(({ leg }) => leg.kind === 'walk' && leg.from.floor === viewFloor);
  const allChains = chainsOf(floorLegs.map(item => item.leg));
  const doneChains = chainsOf(floorLegs.filter(item => item.index < step.first).map(item => item.leg));
  const currentChains = chainsOf(step.legs.filter(leg => leg.kind === 'walk' && leg.from.floor === viewFloor));
  const departures = new Map(route.legs.filter(leg => leg.kind !== 'walk' && leg.from.floor === viewFloor && leg.to.floor !== viewFloor).map(leg => [leg.from.id, leg]));
  const arrivals = new Set(route.legs.filter(leg => leg.kind !== 'walk' && leg.to.floor === viewFloor && leg.from.floor !== viewFloor).map(leg => leg.to.id));
  const departureTarget = (id: string) => steps.find(item => item.legs.some(leg => leg.from.id === id && leg.kind !== 'walk'))?.toFloor;
  const pois = floorPoints.filter(point => point.label && !doors.has(point.id));
  const target = route.target.floor === viewFloor ? route.target : null;
  const showRing = step.point.floor === viewFloor && step.kind !== 'start' && step.kind !== 'target';
  const blocks = demo ? [{ x: 17, label: 'A–B–C blokları' }, { x: 198, label: 'D–E–F blokları' }] : [];

  return (
    <Svg width="100%" height="100%" viewBox={`${base.x} ${base.y} ${base.w} ${base.h}`} accessible
      accessibilityLabel={`${floorLabel(viewFloor)} rota çizimi. ${step.text}`}>
      <Rect x={base.x - 400} y={base.y - 400} width={base.w + 800} height={base.h + 800} fill="#FBFAFE" />
      {demo ? <Rect x={7} y={8} width={346} height={245} rx={14} fill="#F7F5FC" stroke="#E4DDF3" strokeWidth={1.5} /> : null}
      {blocks.map(block => (
        <G key={block.label}>
          <Rect x={block.x} y={40} width={145} height={56} rx={8} fill={C.block} />
          <SvgText x={block.x + 72.5} y={53} fontSize={8} fontWeight="600" textAnchor="middle" fill="#A79FC0">{block.label}</SvgText>
        </G>
      ))}

      {map.links.filter(link => link.kind === 'walk' && pointMap.has(link.from) && pointMap.has(link.to)).map(link => {
        const from = pointMap.get(link.from)!, to = pointMap.get(link.to)!;
        const door = doors.has(link.from) || doors.has(link.to);
        return <Polyline key={`${link.from}/${link.to}`} points={toPoints([from, to])} stroke={door ? '#EFEBF8' : C.corridor}
          strokeWidth={door ? 5 : 18} strokeLinecap="round" fill="none" />;
      })}
      {floorPoints.filter(point => doors.has(point.id) && point.id !== target?.id).map(point => (
        <Rect key={point.id} x={point.x - 4} y={point.y - 2} width={8} height={4} rx={2} fill={C.door} />
      ))}

      {allChains.map((chain, i) => <Polyline key={`r${i}`} points={toPoints(chain)} stroke={C.route} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
      {doneChains.map((chain, i) => <Polyline key={`d${i}`} points={toPoints(chain)} stroke={C.accent} strokeOpacity={0.5} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
      {currentChains.map((chain, i) => (
        <G key={`c${i}`}>
          <Polyline points={toPoints(chain)} stroke={C.accent} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Polyline points={toPoints(chain)} stroke="#FFF" strokeWidth={2.4} strokeLinecap="round" strokeDasharray="3 7" fill="none" />
        </G>
      ))}
      {allChains.flatMap((chain, i) => chevrons(chain).map((c, j) => (
        <Path key={`a${i}-${j}`} d="M-2.4,-3 L1.6,0 L-2.4,3" transform={`translate(${c.x},${c.y}) rotate(${c.angle})`}
          stroke="#FFF" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      )))}

      {pois.map(point => {
        const kind = connectorKind.get(point.id);
        const isStart = point.id === route.start.id;
        const used = departures.has(point.id) || arrivals.has(point.id);
        if (kind) {
          const toFloor = departures.has(point.id) ? departureTarget(point.id) : undefined;
          return (
            <G key={point.id}>
              <Rect x={point.x - 9} y={point.y - 9} width={18} height={18} rx={5} fill={used ? C.pale : '#FFF'} stroke={used ? C.accent : '#CFC8E3'} strokeWidth={used ? 1.6 : 1.2} />
              <G transform={`translate(${point.x - 6.75},${point.y - 6.75}) scale(0.5625)`}><IconPaths kind={kind} color={used ? C.accent : '#A79FC0'} /></G>
              {toFloor !== undefined ? (
                <G>
                  <Rect x={point.x + 12} y={point.y - 8} width={28} height={16} rx={8} fill={C.accent} />
                  <SvgText x={point.x + 26} y={point.y + 3.2} fontSize={8.5} fontWeight="800" textAnchor="middle" fill="#FFF">
                    {`${toFloor > point.floor ? '↑' : '↓'} ${floorShort(toFloor)}`}
                  </SvgText>
                </G>
              ) : null}
              <Label x={point.x} y={point.y + 20} text={point.label!} color={used ? C.accent : C.muted} weight={used ? '700' : '500'} />
            </G>
          );
        }
        return (
          <G key={point.id}>
            {isStart ? <>
              <Circle cx={point.x} cy={point.y} r={12} fill={C.start} fillOpacity={0.16} />
              <Circle cx={point.x} cy={point.y} r={6.5} fill={C.start} stroke="#FFF" strokeWidth={2.5} />
            </> : <Circle cx={point.x} cy={point.y} r={4.5} fill="#FFF" stroke="#B9B2CE" strokeWidth={1.8} />}
            <Label x={point.x} y={point.y + 21} text={point.label!} color={isStart ? '#15803D' : C.muted} weight={isStart ? '700' : '500'} />
          </G>
        );
      })}

      {showRing ? <Circle cx={step.point.x} cy={step.point.y} r={12} fill="none" stroke={C.accent} strokeWidth={2} strokeDasharray="3 3" /> : null}

      {target ? (() => {
        const text = target.label ?? 'Hedef';
        const width = Math.max(50, text.length * 5.2 + 16);
        const x = Math.min(Math.max(target.x - width / 2, base.x + 4), base.x + base.w - width - 4);
        return (
          <G>
            <Path d={`M${target.x},${target.y + 1} c-2.5,-5 -8,-8.5 -8,-15 a8,8 0 1 1 16,0 c0,6.5 -5.5,10 -8,15z`} fill={C.target} stroke="#FFF" strokeWidth={1.6} />
            <Circle cx={target.x} cy={target.y - 14} r={3} fill="#FFF" />
            <Rect x={x} y={target.y - 46} width={width} height={18} rx={9} fill="#FFF" stroke={C.target} strokeWidth={1.2} />
            <SvgText x={x + width / 2} y={target.y - 34} fontSize={9} fontWeight="700" textAnchor="middle" fill="#BE123C">{text}</SvgText>
          </G>
        );
      })() : null}
    </Svg>
  );
});

function IndoorMapView({ map, route, steps, stepIndex, floors, demo, onToggle3D }: {
  map: IndoorMap; route: Route; steps: GuideStep[]; stepIndex: number; floors: number[]; demo: boolean; onToggle3D: () => void;
}) {
  const step = steps[stepIndex];
  const [override, setOverride] = useState<{ step: number; floor: number } | null>(null);
  const viewFloor = override && override.step === stepIndex ? override.floor : step.point.floor;
  const [size, setSize] = useState({ w: 340, h: 300 });
  const aspect = size.w / size.h;

  const floorPoints = useMemo(() => map.points.filter(point => point.floor === viewFloor), [map, viewFloor]);
  const base = useMemo(() => {
    const b = boundsOf(floorPoints.length ? floorPoints : [route.start]);
    return fit(b.x1 - 28, b.y1 - 58, b.x2 + 28, b.y2 + 42, aspect);
  }, [floorPoints, route.start, aspect]);
  const focus = useMemo(() => {
    if (step.point.floor !== viewFloor) return base;
    const pts: XY[] = [step.point, ...step.legs.filter(leg => leg.kind === 'walk' && leg.from.floor === viewFloor).flatMap(leg => [leg.from, leg.to])];
    const b = boundsOf(pts);
    const box = fit(b.x1 - 45, b.y1 - 58, b.x2 + 45, b.y2 + 40, aspect, 170);
    return box.w > base.w ? base : box;
  }, [step, viewFloor, base, aspect]);

  const [viewport] = useState(() => createViewport());
  useEffect(() => { viewport.configure(base, size); }, [viewport, base, size]);
  useEffect(() => { viewport.animateTo(focus); }, [viewport, focus]);
  useEffect(() => () => viewport.stop(), [viewport]);

  return (
    <View style={m.box} onLayout={(e: LayoutChangeEvent) => { const { width, height } = e.nativeEvent.layout; if (width && height) setSize({ w: width, h: height }); }}>
      <View style={StyleSheet.absoluteFill} {...viewport.panHandlers}>
        <Animated.View style={[StyleSheet.absoluteFill, viewport.style]} renderToHardwareTextureAndroid>
          <MapSvg map={map} route={route} steps={steps} step={step} viewFloor={viewFloor} floorPoints={floorPoints} base={base} demo={demo} />
        </Animated.View>
      </View>

      {floors.length > 1 ? (
        <View style={m.tabs}>
          {floors.map(floor => {
            const active = floor === viewFloor;
            return (
              <Pressable key={floor} accessibilityRole="button" accessibilityLabel={floorLabel(floor)} accessibilityState={{ selected: active }}
                onPress={() => setOverride({ step: stepIndex, floor })} style={[m.tab, active && m.tabActive]}>
                <Text style={[m.tabText, active && m.tabTextActive]}>{floorShort(floor)}</Text>
                {floor === route.target.floor ? <View style={m.tabDot} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={m.rightControls}>
        <Pressable accessibilityRole="button" accessibilityLabel="3D görünüme geç" onPress={onToggle3D} style={m.modeBtn}>
          <Text style={m.modeBtnText}>3D</Text>
        </Pressable>
        <View style={m.zoom}>
          <Pressable accessibilityRole="button" accessibilityLabel="Yakınlaştır" onPress={() => viewport.zoom(1.35)} style={m.zoomButton}><Text style={m.zoomText}>+</Text></Pressable>
          <View style={m.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel="Uzaklaştır" onPress={() => viewport.zoom(0.74)} style={m.zoomButton}><Text style={m.zoomText}>−</Text></Pressable>
          <View style={m.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel="Adıma odakla" onPress={() => viewport.animateTo(focus)} style={m.zoomButton}><Text style={[m.zoomText, m.zoomSmall]}>◎</Text></Pressable>
        </View>
      </View>

      <View style={m.badges} pointerEvents="none">
        <Text style={m.floorBadge}>{floorLabel(viewFloor)}</Text>
        {demo ? <Text style={m.infoBadge}>ⓘ Şematik</Text> : null}
      </View>
    </View>
  );
}

function IndoorMap3D({ map, route, steps, stepIndex, floors, demo, onToggle2D }: {
  map: IndoorMap; route: Route; steps: GuideStep[]; stepIndex: number; floors: number[]; demo: boolean; onToggle2D: () => void;
}) {
  const step = steps[stepIndex];
  const [override, setOverride] = useState<{ step: number; floor: number | 'all' } | null>(null);
  const mode = override && override.step === stepIndex ? override.floor : step.point.floor;
  const overview = mode === 'all';
  const viewFloor = overview ? step.point.floor : mode;
  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  const [webFrame, setWebFrame] = useState<HTMLIFrameElement | null>(null);

  const sceneFloors = useMemo(
    () => [...new Set([...floors, ...route.legs.flatMap(leg => [leg.from.floor, leg.to.floor])])].sort((a, b) => a - b),
    [floors, route.legs],
  );

  const html = useMemo(() => {
    const floorSet = new Set(sceneFloors);
    const doors = new Set(Object.values(map.destinations));
    const connectorKind = new Map<string, 'lift' | 'stairs'>();
    for (const link of map.links) {
      if (link.kind !== 'walk') {
        connectorKind.set(link.from, link.kind);
        connectorKind.set(link.to, link.kind);
      }
    }
    const floorLabels: Record<string, string> = {};
    for (const f of sceneFloors) floorLabels[String(f)] = floorLabel(f);

    const data: Indoor3DSceneData = {
      floors: sceneFloors,
      floorLabels,
      points: map.points.filter(p => floorSet.has(p.floor)).map(p => ({
        id: p.id, floor: p.floor, x: p.x, y: p.y, label: p.label,
        isDoor: doors.has(p.id), connector: connectorKind.get(p.id),
      })),
      links: map.links.filter(l => {
        const a = map.points.find(p => p.id === l.from);
        const b = map.points.find(p => p.id === l.to);
        return Boolean(a && b && floorSet.has(a.floor) && floorSet.has(b.floor));
      }).map(l => ({ from: l.from, to: l.to, kind: l.kind })),
      legs: route.legs.map(l => ({
        from: { id: l.from.id, floor: l.from.floor, x: l.from.x, y: l.from.y },
        to: { id: l.to.id, floor: l.to.floor, x: l.to.x, y: l.to.y },
        kind: l.kind,
      })),
      steps: steps.map(s => ({
        floor: s.point.floor, x: s.point.x, y: s.point.y,
        first: s.first, legCount: s.legs.length, kind: s.kind, toFloor: s.toFloor,
      })),
      startId: route.start.id,
      targetId: route.target.id,
      targetLabel: route.target.label ?? 'Hedef',
      demo,
      initialStep: 0,
      initialFloor: route.start.floor,
    };
    return indoor3DMapHtml(data);
  }, [map, route, steps, sceneFloors, demo]);

  const send = useCallback((payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    if (Platform.OS === 'web') {
      webFrame?.contentWindow?.postMessage(serialized, '*');
    } else {
      webViewRef.current?.injectJavaScript(`window.__handleIndoor3D && window.__handleIndoor3D(${serialized}); true;`);
    }
  }, [webFrame]);

  useEffect(() => {
    send({ type: 'state', stepIndex, viewFloor, overview });
  }, [send, stepIndex, viewFloor, overview]);

  return (
    <View style={[m.box, m.box3d]}>
      {Platform.OS === 'web' ? createElement('iframe', {
        title: `${floorLabel(viewFloor)} 3D hastane içi rota`,
        srcDoc: html,
        sandbox: 'allow-scripts',
        onLoad: (event: { currentTarget: HTMLIFrameElement }) => {
          setWebFrame(event.currentTarget);
          event.currentTarget.contentWindow?.postMessage(JSON.stringify({ type: 'state', stepIndex, viewFloor, overview }), '*');
        },
        style: { width: '100%', height: '100%', border: 0 },
      }) : (
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html }}
          nestedScrollEnabled
          javaScriptEnabled
          scrollEnabled={false}
          overScrollMode="never"
          onLoadEnd={() => send({ type: 'state', stepIndex, viewFloor, overview })}
          accessibilityLabel={`${floorLabel(viewFloor)} 3D rota çizimi. ${step.text}`}
          style={StyleSheet.absoluteFill}
        />
      )}

      {floors.length > 1 ? (
        <View style={m.tabs}>
          <Pressable accessibilityRole="button" accessibilityLabel="Tüm katları 3D gör" accessibilityState={{ selected: overview }}
            onPress={() => setOverride({ step: stepIndex, floor: 'all' })} style={[m.tab, overview && m.tabActive]}>
            <Text style={[m.tabText, overview && m.tabTextActive]}>Tümü</Text>
          </Pressable>
          {floors.map(floor => {
            const active = !overview && floor === viewFloor;
            return (
              <Pressable key={floor} accessibilityRole="button" accessibilityLabel={floorLabel(floor)} accessibilityState={{ selected: active }}
                onPress={() => setOverride({ step: stepIndex, floor })} style={[m.tab, active && m.tabActive]}>
                <Text style={[m.tabText, active && m.tabTextActive]}>{floorShort(floor)}</Text>
                {floor === route.target.floor ? <View style={m.tabDot} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={m.rightControls}>
        <Pressable accessibilityRole="button" accessibilityLabel="2D görünüme geç" onPress={onToggle2D} style={[m.modeBtn, m.modeBtnActive]}>
          <Text style={[m.modeBtnText, m.modeBtnTextActive]}>2D</Text>
        </Pressable>
        <View style={m.zoom}>
          <Pressable accessibilityRole="button" accessibilityLabel="Yakınlaştır" onPress={() => send({ type: 'zoom', factor: 0.78 })} style={m.zoomButton}><Text style={m.zoomText}>+</Text></Pressable>
          <View style={m.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel="Uzaklaştır" onPress={() => send({ type: 'zoom', factor: 1.28 })} style={m.zoomButton}><Text style={m.zoomText}>−</Text></Pressable>
          <View style={m.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel="Adıma odakla" onPress={() => { setOverride(null); send({ type: 'focus' }); }} style={m.zoomButton}><Text style={[m.zoomText, m.zoomSmall]}>◎</Text></Pressable>
        </View>
      </View>

      <View style={m.badges} pointerEvents="none">
        <Text style={m.floorBadge}>{overview ? 'Tüm katlar · 3D' : `${floorLabel(viewFloor)} · 3D`}</Text>
        {demo ? <Text style={m.infoBadge}>ⓘ Şematik</Text> : null}
      </View>
    </View>
  );
}

export default function IndoorRouteGuide({ map, destination, demo }: { map: IndoorMap; destination: GuideEntry; demo: boolean }) {
  const [start, setStart] = useState(map.starts[0]);
  const [avoidStairs, setAvoidStairs] = useState(true);
  const [stepIndex, setStepIndex] = useState(0);
  const [is3D, setIs3D] = useState(true);
  const target = map.destinations[destinationKey(destination)];
  const route = useMemo(() => findIndoorRoute(map, start, target, avoidStairs), [map, start, target, avoidStairs]);
  const steps = useMemo(() => (route ? buildSteps(route) : []), [route]);
  const step = steps[stepIndex];

  const totalMeters = steps.reduce((sum, item) => sum + item.meters, 0);
  const totalSeconds = steps.reduce((sum, item) => sum + item.seconds, 0);
  const transitions = steps.map((item, index) => ({ item, index })).filter(({ item }) => item.toFloor !== undefined);
  const floors = route ? [route.start.floor, ...transitions.map(({ item }) => item.toFloor!)] : [];
  const segment = transitions.filter(({ index }) => index < stepIndex).length;
  const inTransition = step?.toFloor !== undefined;
  const pointLabel = (id: string) => map.points.find((point: RoutePoint) => point.id === id)?.label ?? id;

  function chooseStart(id: string) { setStart(id); setStepIndex(0); }
  function toggleStairs(value: boolean) { setAvoidStairs(value); setStepIndex(0); }

  const meta = !step ? '' : step.kind === 'start' ? `Toplam ${formatMeters(totalMeters)} · ~${formatSeconds(totalSeconds)}`
    : step.kind === 'target' ? 'Varış noktası'
      : step.toFloor !== undefined ? `${floorLabel(step.point.floor)} → ${floorLabel(step.toFloor)} · ~${formatSeconds(step.seconds)}`
        : `${formatMeters(step.meters)} · ${formatSeconds(step.seconds)}`;
  const iconColor = step?.kind === 'target' ? C.target : step?.kind === 'start' ? C.start : C.accent;

  return (
    <>
      {route ? (
        <View style={g.summary}>
          <View style={g.flex}>
            <Text style={g.caption}>Hedef kat</Text>
            <Text style={g.summaryTitle}>{floorLabel(route.target.floor)}</Text>
          </View>
          <View style={g.summaryRight}>
            <Text style={g.summaryValue}>{formatMeters(totalMeters)}</Text>
            <Text style={g.caption}>yaklaşık {formatSeconds(totalSeconds)} yürüme</Text>
          </View>
        </View>
      ) : null}

      <Text style={g.label}>Başlangıç noktası</Text>
      <View style={g.segmented} accessibilityRole="radiogroup">
        {map.starts.map(id => {
          const active = id === start;
          return (
            <Pressable key={id} accessibilityRole="radio" accessibilityState={{ selected: active }} onPress={() => chooseStart(id)}
              style={[g.segment, active && g.segmentActive]}>
              <Text style={[g.segmentText, active && g.segmentTextActive]}>{pointLabel(id)}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={g.toggle}>
        <View style={g.flex}>
          <Text style={g.label}>♿ Merdivensiz rota</Text>
          <Text style={g.caption}>{avoidStairs ? 'Kat geçişlerinde yalnızca asansör kullanılır.' : 'En kısa yol; merdiven kullanılabilir.'}</Text>
        </View>
        <Switch value={avoidStairs} onValueChange={toggleStairs} accessibilityLabel="Merdivensiz rota"
          trackColor={{ false: '#D5CFE4', true: C.accent }} thumbColor="#FFF" ios_backgroundColor="#D5CFE4" />
      </View>

      {route && step ? (
        <>
          {is3D ? (
            <IndoorMap3D key={`3d/${start}/${avoidStairs}`} map={map} route={route} steps={steps} stepIndex={stepIndex} floors={floors} demo={demo} onToggle2D={() => setIs3D(false)} />
          ) : (
            <IndoorMapView key={`2d/${start}/${avoidStairs}`} map={map} route={route} steps={steps} stepIndex={stepIndex} floors={floors} demo={demo} onToggle3D={() => setIs3D(true)} />
          )}

          {floors.length > 1 ? (
            <View style={g.journey} accessibilityLabel={`Kat geçişi: ${floors.map(floorLabel).join(' → ')}`}>
              {floors.map((floor, i) => (
                <View key={`${floor}-${i}`} style={[g.journeyPart, i > 0 && g.flex]}>
                  {i > 0 ? (
                    <View style={g.journeyLink}>
                      <View style={g.dashed} />
                      <View style={[g.journeyIcon, inTransition && segment === i - 1 && g.journeyIconActive]}>
                        <StepIcon kind={transitions[i - 1].item.kind} size={16} color={inTransition && segment === i - 1 ? '#FFF' : C.accent} />
                      </View>
                      <View style={g.dashed} />
                    </View>
                  ) : null}
                  <Text style={[g.chip, !inTransition && segment === i && g.chipActive]}>{floorLabel(floor)}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={g.card} accessibilityLiveRegion="polite">
            <View style={g.cardHead}>
              <Text style={g.caption}>Adım {stepIndex + 1} / {steps.length}</Text>
              <Text style={g.caption}>{inTransition ? `${floorLabel(step.point.floor)} → ${floorLabel(step.toFloor!)}` : floorLabel(step.point.floor)}</Text>
            </View>
            <View style={g.progress}>
              {steps.map((_, i) => <View key={i} style={[g.progressPart, i <= stepIndex && g.progressDone]} />)}
            </View>
            <View style={g.stepRow}>
              <View style={[g.stepIcon, step.kind === 'target' && g.stepIconTarget, step.kind === 'start' && g.stepIconStart]}>
                <StepIcon kind={step.kind} color={iconColor} />
              </View>
              <View style={g.flex}>
                <Text style={g.stepText}>{step.text}</Text>
                <Text style={g.meta}>{meta}</Text>
              </View>
            </View>
          </View>

          <View style={g.row}>
            <Pressable accessibilityRole="button" disabled={stepIndex === 0} onPress={() => setStepIndex(stepIndex - 1)}
              style={({ pressed }) => [g.button, (pressed || stepIndex === 0) && g.dim]}>
              <Text style={g.buttonText}>‹ Önceki</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={stepIndex === steps.length - 1} onPress={() => setStepIndex(stepIndex + 1)}
              style={({ pressed }) => [g.button, g.primary, stepIndex === steps.length - 1 && g.arrived, pressed && g.dim]}>
              <Text style={[g.buttonText, g.primaryText]}>{stepIndex === steps.length - 1 ? 'Vardın ✓' : 'Sonraki adım ›'}</Text>
            </Pressable>
          </View>
        </>
      ) : <Text style={g.body}>Bu başlangıç noktası ve tercihle ulaşılabilen bir rota bulunamadı.</Text>}
    </>
  );
}

const m = StyleSheet.create({
  box: { height: 320, overflow: 'hidden', backgroundColor: '#FBFAFE', borderRadius: 18, borderWidth: 1, borderColor: C.line, boxShadow: cardShadow },
  box3d: { height: 360, backgroundColor: '#F3EFFB' },
  tabs: { position: 'absolute', top: 8, left: 8, padding: 4, gap: 4, backgroundColor: '#FFFFFFF2', borderRadius: 12, boxShadow: cardShadow },
  tab: { minWidth: 34, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tabActive: { backgroundColor: C.accent },
  tabText: { fontSize: 12, fontWeight: '800', color: C.muted },
  tabTextActive: { color: '#FFF' },
  tabDot: { position: 'absolute', top: 2, right: 2, width: 7, height: 7, borderRadius: 4, backgroundColor: C.target, borderWidth: 1, borderColor: '#FFF' },
  rightControls: { position: 'absolute', top: 8, right: 8, gap: 6, alignItems: 'center' },
  modeBtn: { width: 36, height: 32, borderRadius: 10, backgroundColor: '#FFFFFFF2', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, boxShadow: cardShadow },
  modeBtnActive: { backgroundColor: C.accent, borderColor: C.accent },
  modeBtnText: { fontSize: 12, fontWeight: '800', color: C.accent },
  modeBtnTextActive: { color: '#FFF' },
  zoom: { backgroundColor: '#FFFFFFF2', borderRadius: 12, boxShadow: cardShadow, overflow: 'hidden' },
  zoomButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  zoomText: { fontSize: 19, fontWeight: '600', color: C.ink },
  zoomSmall: { fontSize: 15 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.line },
  badges: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', gap: 6, alignItems: 'center' },
  floorBadge: { fontSize: 12, fontWeight: '700', color: '#FFF', backgroundColor: '#201940D9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  infoBadge: { fontSize: 12, color: C.muted, backgroundColor: '#FFFFFFE6', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
});

const g = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 8 },
  label: { fontSize: 14, fontWeight: '700', color: C.ink },
  caption: { fontSize: 12, lineHeight: 17, color: C.muted },
  body: { fontSize: 15, lineHeight: 22, color: C.ink },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: C.line, boxShadow: cardShadow },
  summaryTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  summaryRight: { alignItems: 'flex-end' },
  summaryValue: { fontSize: 16, fontWeight: '800', color: C.accent },
  segmented: { flexDirection: 'row', padding: 4, gap: 4, borderRadius: 14, backgroundColor: '#ECE6F7' },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingHorizontal: 8 },
  segmentActive: { backgroundColor: theme.surface, boxShadow: '0 1px 3px rgba(48, 28, 96, 0.14)' },
  segmentText: { fontSize: 13, fontWeight: '700', color: C.muted },
  segmentTextActive: { color: C.accent },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: C.line },
  journey: { flexDirection: 'row', alignItems: 'center' },
  journeyPart: { flexDirection: 'row', alignItems: 'center' },
  journeyLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  dashed: { flex: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#C9BFE6' },
  journeyIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.pale },
  journeyIconActive: { backgroundColor: C.accent },
  chip: { fontSize: 12, fontWeight: '700', color: C.muted, backgroundColor: '#ECE6F7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, overflow: 'hidden' },
  chipActive: { color: '#FFF', backgroundColor: C.accent },
  card: { gap: 10, padding: 15, borderRadius: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: C.line, boxShadow: cardShadow },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between' },
  progress: { flexDirection: 'row', gap: 3 },
  progressPart: { flex: 1, height: 5, borderRadius: 3, backgroundColor: '#ECE6F7' },
  progressDone: { backgroundColor: C.accent },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.pale },
  stepIconTarget: { backgroundColor: '#FDE8EF' },
  stepIconStart: { backgroundColor: '#E3F6EA' },
  stepText: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: C.ink },
  meta: { alignSelf: 'flex-start', marginTop: 6, fontSize: 12, fontWeight: '700', color: C.accent, backgroundColor: '#F3EEFF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  button: { minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, backgroundColor: theme.surface, borderWidth: 1, borderColor: C.line, borderRadius: 14 },
  primary: { flex: 1, backgroundColor: C.accent, borderColor: C.accent },
  buttonText: { color: C.ink, fontSize: 14, fontWeight: '700' },
  primaryText: { color: '#FFF' },
  arrived: { backgroundColor: '#15803D', borderColor: '#15803D' },
  dim: { opacity: 0.45 },
});
