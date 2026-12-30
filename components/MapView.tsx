'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { geoBounds, geoMercator, geoPath } from 'd3-geo';
import type { Feature, MultiPolygon } from 'geojson';

export type Shape = {
  id: string; feature: Feature<MultiPolygon, any>; fill: string; label: string; title: string;
  active: boolean; onClick: () => void;
};
export type Dot = { key: string; point: [number, number]; label: string; active: boolean; onClick: () => void };

type Props = {
  shapes: Shape[]; dots: Dot[]; focus: Feature<MultiPolygon, any>[]; context: Feature<MultiPolygon, any>[];
  focusKey: string; hover?: string;
};
type View = { k: number; x: number; y: number };
const HOME: View = { k: 1, x: 0, y: 0 };

export default function MapView({ shapes, dots, focus, context, focusKey, hover }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>(HOME);
  const [layer, setLayer] = useState<'original' | 'street' | 'satellite' | 'terrain'>('original');
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [showOffices, setShowOffices] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(0);

  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener('wheel', onWheel); };
  }, []);

  useEffect(() => setView(HOME), [focusKey, size.w, size.h]);

  function zoomAt(factor: number, cx: number, cy: number) {
    setView((v) => {
      const k = Math.min(40, Math.max(0.8, v.k * factor));
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k };
    });
  }

  const geo = useMemo(() => {
    if (!size.w || !size.h) return null;
    const pad = Math.min(size.w, size.h) * 0.06;
    const projection = geoMercator().fitExtent([[pad, pad], [size.w - pad, size.h - pad]],
      { type: 'FeatureCollection', features: focus });
    const path = geoPath(projection);
    const [[west, south], [east, north]] = geoBounds({ type: 'FeatureCollection', features: focus });
    const span = Math.max(0.15, east - west);
    const z = Math.max(5, Math.min(13, Math.round(Math.log2((size.w * 360) / (256 * span)))));
    const n = 2 ** z;
    const tileX = (lon: number) => Math.floor((lon + 180) / 360 * n);
    const tileY = (lat: number) => {
      const rad = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
      return Math.floor((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2 * n);
    };
    const lonAt = (x: number) => x / n * 360 - 180;
    const latAt = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
    const tiles = [];
    for (let x = tileX(west); x <= tileX(east); x++) for (let y = tileY(north); y <= tileY(south); y++) {
      const a = projection([lonAt(x), latAt(y)])!;
      const b = projection([lonAt(x + 1), latAt(y + 1)])!;
      const url = layer === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x
        : layer === 'terrain'
          ? 'https://tile.opentopomap.org/' + z + '/' + x + '/' + y + '.png'
          : layer === 'original'
            ? 'https://basemaps.cartocdn.com/rastertiles/voyager/' + z + '/' + x + '/' + y + '.png'
            : 'https://tile.openstreetmap.org/' + z + '/' + x + '/' + y + '.png';
      tiles.push({ x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1], url });
    }
    return {
      projection, tiles,
      context: context.map((f) => path(f) ?? ''),
      shapes: shapes.map((s) => ({ d: path(s.feature) ?? '', c: path.centroid(s.feature), area: path.area(s.feature) })),
    };
  }, [size, focus, context, shapes, layer]);

  // Greedy label placement in screen space: biggest areas first, skip overlaps. Zooming reveals more.
  const labels = useMemo(() => {
    if (!geo) return [];
    const placed: number[][] = [];
    const out: { key: string; x: number; y: number; text: string }[] = [];
    const tryPlace = (key: string, x: number, y: number, text: string) => {
      const w = text.length * 6.4 + 6;
      const b = [x - w / 2, y - 8, x + w / 2, y + 8];
      if (placed.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])) return;
      placed.push(b);
      out.push({ key, x, y, text });
    };
    const at = ([x, y]: [number, number]): [number, number] => [x * view.k + view.x, y * view.k + view.y];
    for (const d of dots) {
      if (!d.label) continue;
      const [x, y] = at(geo.projection(d.point)!);
      tryPlace(d.key, x, y - 14, d.label);
    }
    geo.shapes.map((g, i) => ({ g, s: shapes[i] }))
      .sort((a, b) => Number(b.s.active) - Number(a.s.active) || b.g.area - a.g.area)
      .forEach(({ g, s }) => {
        const [x, y] = at(g.c);
        tryPlace(s.id, x, y, s.label);
      });
    return out;
  }, [geo, shapes, dots, view]);

  return (
    <div className="map" ref={box}
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 1) dragged.current = 0;
      }}
      onPointerMove={(e) => {
        const prev = pointers.current.get(e.pointerId);
        if (!prev) return;
        const next = { x: e.clientX, y: e.clientY };
        const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
        pointers.current.set(e.pointerId, next);
        dragged.current += Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y);
        if (other) {
          const r = box.current!.getBoundingClientRect();
          const before = Math.hypot(prev.x - other.x, prev.y - other.y);
          const after = Math.hypot(next.x - other.x, next.y - other.y);
          if (before > 0) zoomAt(after / before, (next.x + other.x) / 2 - r.left, (next.y + other.y) / 2 - r.top);
        } else {
          setView((v) => ({ ...v, x: v.x + next.x - prev.x, y: v.y + next.y - prev.y }));
        }
      }}
      onPointerUp={(e) => pointers.current.delete(e.pointerId)}
      onPointerLeave={(e) => pointers.current.delete(e.pointerId)}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onClickCapture={(e) => { if (!(e.target as Element).closest?.(".map-controls, .zoom") && dragged.current > 8 && e.detail !== 0) { e.stopPropagation(); e.preventDefault(); } }}
    >
      {geo && (
        <svg width={size.w} height={size.h} role="group" aria-label="Map of Sri Lanka">
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {geo.tiles.map((t) => <image key={t.url} href={t.url} x={t.x} y={t.y} width={t.w} height={t.h} preserveAspectRatio="none" />)}
            {showBoundaries && geo.context.map((d, i) => <path key={i} d={d} className="context" />)}
            {showBoundaries && geo.shapes.map((g, i) => {
              const s = shapes[i];
              return (
                <g key={s.id}>
                  {s.active && <path d={g.d} className="shape-halo" aria-hidden="true" />}
                  <path d={g.d} fill={s.active ? '#ff4d35' : s.fill} tabIndex={0} role="button" aria-label={s.title}
                  className={`shape${s.active ? ' active' : ''}${hover === s.id ? ' hover' : ''}`}
                  onClick={s.onClick} onKeyDown={(e) => e.key === 'Enter' && s.onClick()}>
                    <title>{s.title}</title>
                  </path>
                </g>
              );
            })}
            {showOffices && dots.map((d) => {
              const [x, y] = geo.projection(d.point)!;
              return (
                <circle key={d.key} cx={x} cy={y} r={(d.active ? 6 : 3.5) / view.k}
                  className={d.active ? 'dot active' : 'dot'} onClick={d.onClick}>
                  {d.label && <title>{d.label}</title>}
                </circle>
              );
            })}
          </g>
          {showLabels && <g className="labels">{labels.map((l) => <text key={l.key} x={l.x} y={l.y}>{l.text}</text>)}</g>}
        </svg>
      )}
      <div className="map-controls" onPointerDown={(e) => e.stopPropagation()}>
        <div className="map-layers" aria-label="Map layers">
          {(['original', 'street', 'satellite', 'terrain'] as const).map((v) => <button key={v} className={layer === v ? 'selected' : ''} onClick={() => setLayer(v)}>{v === 'original' ? 'Original' : v[0].toUpperCase() + v.slice(1)}</button>)}
        </div>
        <div className="map-filters" aria-label="Map filters">
          <button aria-pressed={showBoundaries} className={showBoundaries ? 'active' : ''} onClick={() => setShowBoundaries((v) => !v)}>Boundaries</button>
          <button aria-pressed={showOffices} className={showOffices ? 'active' : ''} onClick={() => setShowOffices((v) => !v)}>Post offices</button>
          <button aria-pressed={showLabels} className={showLabels ? 'active' : ''} onClick={() => setShowLabels((v) => !v)}>Labels</button>
        </div>
      </div>
      <div className="map-attribution">{layer === 'original' ? '© CARTO · © OpenStreetMap contributors' : layer === 'street' ? '© OpenStreetMap contributors' : layer === 'terrain' ? '© OpenTopoMap · © OpenStreetMap' : 'Tiles © Esri'}</div>
      <div className="zoom" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-label="Zoom in" onClick={() => zoomAt(1.5, size.w / 2, size.h / 2)}>+</button>
        <button aria-label="Zoom out" onClick={() => zoomAt(1 / 1.5, size.w / 2, size.h / 2)}>−</button>
        <button aria-label="Reset view" onClick={() => setView(HOME)}>⟲</button>
      </div>
    </div>
  );
}
