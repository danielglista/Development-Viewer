import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './style.css';
import type { Kind, Polygon, Project, Status } from '../shared/schema.ts';
import { fallbackBasemap, googleBasemap, type Basemap } from './basemap.ts';

const STATUS: Record<Exclude<Status, 'complete'>, { label: string; color: string }> = {
  proposed: { label: 'Proposed', color: '#f2c200' },
  approved: { label: 'Approved', color: '#2f7de1' },
  under_construction: { label: 'Under construction', color: '#e8590c' },
};
const KIND: Record<Kind, string> = { new: 'New building', conversion: 'Conversion (office to residential)' };
const HOME = { lon: -77.1025, lat: 38.8810, range: 9500, heading: 0, pitch: -42 };

// Rings after the first are holes (courtyards).
const positions = (ring: number[][]) => ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));
const hierarchyOf = (polygon: Polygon) =>
  new Cesium.PolygonHierarchy(
    positions(polygon.coordinates[0]),
    polygon.coordinates.slice(1).map((hole) => new Cesium.PolygonHierarchy(positions(hole))),
  );

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Partial<HTMLElementTagNameMap[K]> = {}): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  Object.assign(node, props as object);
  return node;
}

function banner(message: string) {
  const node = $('banner');
  node.textContent = node.hidden ? message : `${node.textContent} ${message}`;
  node.hidden = false;
}

const viewer = new Cesium.Viewer('map', {
  animation: false,
  timeline: false,
  geocoder: false,
  homeButton: false,
  sceneModePicker: false,
  baseLayerPicker: false,
  navigationHelpButton: false,
  fullscreenButton: false,
  infoBox: false,
  selectionIndicator: false,
  baseLayer: false,
});
viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
viewer.scene.screenSpaceCameraController.maximumZoomDistance = 20000;
viewer.scene.screenSpaceCameraController.minimumZoomDistance = 5;

function flyTo(lon: number, lat: number, height: number, range: number, duration = 1.2, pitch = HOME.pitch) {
  const sphere = new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(lon, lat, height), 1);
  const offset = new Cesium.HeadingPitchRange(
    Cesium.Math.toRadians(HOME.heading),
    Cesium.Math.toRadians(pitch),
    range,
  );
  viewer.camera.flyToBoundingSphere(sphere, { offset, duration });
}

async function loadBasemap(projects: Project[]): Promise<Basemap> {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (import.meta.env.VITE_BASEMAP === 'google') {
    try {
      if (!key) throw new Error('VITE_GOOGLE_MAPS_API_KEY is not set');
      return await googleBasemap(viewer, key);
    } catch (error) {
      console.error(error);
      banner('Photorealistic view unavailable right now. Showing the simplified map.');
    }
  }
  viewer.imageryLayers.addImageryProvider(
    new Cesium.OpenStreetMapImageryProvider({
      url: 'https://tile.openstreetmap.org/',
      credit: new Cesium.Credit('© OpenStreetMap contributors · Buildings: Arlington County GIS', true),
    }),
  );
  return fallbackBasemap(viewer, projects, banner);
}

async function start() {
  const response = await fetch('/projects.json');
  if (!response.ok) throw new Error('projects.json is missing. Run "npm run data".');
  const projects: Project[] = await response.json();

  flyTo(HOME.lon, HOME.lat, 0, HOME.range, 0);
  const basemap = await loadBasemap(projects);

  let selected: Project | null = null;
  const enabled = new Set<Status>(Object.keys(STATUS) as Status[]);
  const enabledKinds = new Set<Kind>(Object.keys(KIND) as Kind[]);
  const entities = new Map<string, Cesium.Entity[]>();
  const owner = new Map<Cesium.Entity, Project>();

  for (const p of projects) {
    if (p.status === 'complete') continue;
    const ground = basemap.groundFor(p);
    const color = Cesium.Color.fromCssColorString(STATUS[p.status].color);
    entities.set(
      p.id,
      p.masses.map((mass) => {
        const entity = viewer.entities.add({
          polygon: {
            hierarchy: hierarchyOf(mass.footprint),
            height: ground + mass.baseM,
            extrudedHeight: ground + mass.topM,
            material: color.withAlpha(0.88),
            outline: mass.outline !== false,
            outlineColor: Cesium.Color.BLACK.withAlpha(0.6),
          },
        });
        owner.set(entity, p);
        return entity;
      }),
    );
  }

  const visible = () => projects.filter((p) => p.status !== 'complete' && enabled.has(p.status) && enabledKinds.has(p.kind));

  function center(p: Project) {
    const ring = p.demolition[0].coordinates[0];
    const mean = (i: 0 | 1) => ring.reduce((sum, c) => sum + c[i], 0) / ring.length;
    return [mean(0), mean(1)] as const;
  }

  const isMobile = () => window.matchMedia('(max-width: 768px)').matches;
  // On mobile the card stays hidden after flying to a project until the structure is tapped.
  let cardVisible = true;

  const span = (nums: number[], unit: string) => {
    const lo = Math.min(...nums);
    const hi = Math.max(...nums);
    return lo === hi ? `${lo} ${unit}` : `${lo}–${hi} ${unit}`;
  };

  /** Height and stories for the whole project; a range when its buildings differ. */
  function heightSummary(p: Project) {
    const parts = p.structures;
    if (!parts || parts.length < 2) return { ft: `${Math.round(p.heightFt)} ft`, stories: `${p.stories} stories` };
    const stories = parts.every((s) => s.stories) ? span(parts.map((s) => s.stories!), 'stories') : undefined;
    return { ft: span(parts.map((s) => Math.round(s.heightFt)), 'ft'), stories };
  }

  function select(p: Project | null, fly = false) {
    selected = p;
    if (fly) cardVisible = !isMobile();
    for (const [id, list] of entities) {
      for (const entity of list) {
        const on = id === p?.id;
        entity.polygon!.outlineColor = new Cesium.ConstantProperty(
          on ? Cesium.Color.WHITE : Cesium.Color.BLACK.withAlpha(0.6),
        );
      }
    }
    if (p && fly) {
      const [lon, lat] = center(p);
      flyTo(lon, lat, basemap.groundFor(p) + p.heightFt * 0.15, 500, 1.2, -55);
    }
    renderCard();
    renderList();
  }

  function renderCard() {
    const card = $('card');
    const p = selected;
    card.hidden = !p || !cardVisible;
    if (!p || p.status === 'complete') return;

    const close = el('button', '×', { type: 'button', className: 'close', ariaLabel: 'Close' });
    close.onclick = () => select(null);

    const facts = el('dl');
    const fact = (name: string, value: string | number | undefined) => {
      if (value !== undefined) facts.append(el('dt', name), el('dd', String(value)));
    };
    const number = (n?: number) => n?.toLocaleString('en-US');
    fact('Status', STATUS[p.status].label);
    fact('Type', KIND[p.kind]);
    const height = heightSummary(p);
    fact('Height', [height.ft, height.stories].filter(Boolean).join(', '));
    const parts = p.structures && p.structures.length > 1 ? p.structures : undefined;
    fact('Units', number(p.program.residentialUnits));
    fact('Retail', p.program.retailSqFt && `${number(p.program.retailSqFt)} sq ft`);
    fact('Approved', p.dates.approved);
    fact('Expected', p.dates.expectedCompletion);
    fact('Developer', p.credits.developer);
    fact('Architect', p.credits.architect);
    fact('Checked', p.extraction.extractedAt);

    const sources = el('ul');
    for (const source of p.sources) {
      const item = el('li');
      item.append(el('a', source.title, { href: source.url, target: '_blank', rel: 'noopener noreferrer' }));
      sources.append(item);
    }

    const structures = el('ul', '', { className: 'structures' });
    for (const s of parts ?? []) {
      const detail = [s.stories && `${s.stories} ${s.stories === 1 ? 'story' : 'stories'}`, `${Math.round(s.heightFt)} ft`];
      structures.append(el('li', `${s.name}: ${detail.filter(Boolean).join(', ')}`));
    }

    const fly = el('button', 'Go To', { type: 'button', className: 'goto' });
    fly.onclick = () => select(p, true);

    card.replaceChildren(
      close,
      fly,
      el('h2', p.name),
      el('div', `${p.address} · ${p.caseNumbers.join(', ')}`),
      facts,
      ...(parts ? [el('strong', 'Buildings'), structures] : []),
      el('strong', 'Sources'),
      sources,
    );
  }

  function renderList() {
    const shown = visible();
    $('count').textContent = String(shown.length);
    $('list').replaceChildren(
      ...shown.map((p) => {
        const button = el('button', '', { type: 'button', ariaCurrent: String(p === selected) });
        const swatch = el('span', '', { className: 'swatch' });
        const status = STATUS[p.status as keyof typeof STATUS];
        swatch.style.background = status.color;
        const text = el('span', p.name);
        text.append(el('small', `${p.kind === 'conversion' ? 'Conversion' : `${heightSummary(p).stories ?? heightSummary(p).ft}`} · ${status.label}`));
        button.append(swatch, text);
        button.onclick = () => {
          cardVisible = true;
          select(p);
          if (isMobile()) setPanel(false);
        };
        const item = el('li');
        item.append(button);
        return item;
      }),
    );
  }

  function apply() {
    const shown = new Set(visible().map((p) => p.id));
    for (const [id, list] of entities) for (const entity of list) entity.show = shown.has(id);
    basemap.clear(visible());
    if (selected && !shown.has(selected.id)) select(null);
    else renderList();
  }

  for (const [status, { label, color }] of Object.entries(STATUS)) {
    const box = el('input', '', { type: 'checkbox', checked: true });
    box.onchange = () => {
      if (box.checked) enabled.add(status as Status);
      else enabled.delete(status as Status);
      apply();
    };
    const swatch = el('span', '', { className: 'swatch' });
    swatch.style.background = color;
    const row = el('label');
    row.append(box, swatch, label);
    $('filters').append(row);
  }

  for (const [kind, label] of Object.entries(KIND)) {
    const box = el('input', '', { type: 'checkbox', checked: true });
    box.onchange = () => {
      if (box.checked) enabledKinds.add(kind as Kind);
      else enabledKinds.delete(kind as Kind);
      apply();
    };
    const row = el('label');
    row.append(box, label);
    $('kinds').append(row);
  }

  const setPanel = (open: boolean) => {
    $('panel').classList.toggle('open', open);
    $('panel-toggle').setAttribute('aria-expanded', String(open));
  };
  $('panel-toggle').onclick = () => setPanel(!$('panel').classList.contains('open'));
  $('reset').onclick = () => flyTo(HOME.lon, HOME.lat, 0, HOME.range);
  new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas).setInputAction(
    (click: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const picked = viewer.scene.pick(click.position);
      cardVisible = true;
      select((picked && owner.get(picked.id)) ?? null);
    },
    Cesium.ScreenSpaceEventType.LEFT_CLICK,
  );

  apply();
}

start().catch((error) => {
  console.error(error);
  banner(error instanceof Error ? error.message : String(error));
});
