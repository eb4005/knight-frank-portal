"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { Lock, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { placeName } from "@/components/property-card";
import { listingId, type Listing } from "@/lib/filters";
import { formatPrice, formatYieldOf } from "@/lib/format";
import { REGION_POINTS } from "@/lib/region-geo";
import { assetClassLabel, regionLabel, type RegionId } from "@/lib/taxonomy";

/**
 * The map view: the same results as the cards, as pins on a colour
 * OpenStreetMap base map. Pins that sit close together merge into a numbered
 * circle; clicking it zooms in. Clicking a pin opens a short summary.
 *
 * Confidential deals the investor hasn't signed an NDA for are never placed
 * at their real location (the browser doesn't even receive it): they are
 * grouped into one padlock marker per region, at the region's centre.
 */
export function ResultsMap({ results }: { results: Listing[] }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<{ L: typeof Leaflet; map: Leaflet.Map; layer: Leaflet.LayerGroup } | null>(null);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState<{ title: string; items: Listing[] } | null>(null);

  // Create the map once.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled) return;
      const map = L.map(node, { scrollWheelZoom: false, worldCopyJump: true, minZoom: 2 }).setView([30, 10], 2);
      // Esri World Street Map: colour, with English place names from world zoom down
      // (no key needed for a prototype; production needs an Esri/ArcGIS licence).
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 18,
        className: "kf-map-tiles",
        attribution: "Tiles &copy; Esri, HERE, Garmin, USGS, &copy; OpenStreetMap contributors",
      }).addTo(map);
      // The wheel zooms only after the map is clicked, so the page still scrolls past it.
      map.on("click focus", () => map.scrollWheelZoom.enable());
      node.addEventListener("mouseleave", () => map.scrollWheelZoom.disable());
      mapRef.current = { L, map, layer: L.layerGroup().addTo(map) };
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.map.remove();
      mapRef.current = null;
    };
  }, []);

  // Place the pins whenever the results change.
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const { L, map, layer } = m;
    setSelected(null);

    const open: Pin[] = [];
    const lockedByRegion = new Map<RegionId, Listing[]>();
    for (const l of results) {
      if (!l.locked) open.push({ lat: l.property.lat, lng: l.property.lng, listing: l });
      else lockedByRegion.set(l.teaser.region, [...(lockedByRegion.get(l.teaser.region) ?? []), l]);
    }
    const regionGroups = [...lockedByRegion].flatMap(([region, items]) => {
      const at = REGION_POINTS[region];
      return at ? [{ region, items, ...at }] : [];
    });

    const draw = () => {
      layer.clearLayers();
      for (const group of cluster(open, map)) {
        if (group.length === 1) {
          const p = group[0].listing as Extract<Listing, { locked: false }>;
          L.marker([group[0].lat, group[0].lng], { icon: pinIcon(L), title: p.property.name, riseOnHover: true })
            .bindTooltip(`${p.property.name} · ${placeName(p.property)}`, { direction: "top", offset: [0, -12] })
            .on("click", () => setSelected({ title: placeName(p.property), items: [p] }))
            .addTo(layer);
          continue;
        }
        const bounds = L.latLngBounds(group.map((g) => [g.lat, g.lng] as [number, number]));
        const samePlace = bounds.getNorthEast().distanceTo(bounds.getSouthWest()) < 50;
        // Name the places in a group: "London, Manchester +3 more · 53 opportunities".
        const places = [...new Set(group.map((g) => (g.listing.locked ? "" : g.listing.property.city)).filter(Boolean))];
        const placeText = places.length > 2 ? `${places.slice(0, 2).join(", ")} +${places.length - 2} more` : places.join(", ");
        L.marker(bounds.getCenter(), {
          icon: countIcon(L, group.length),
          title: `${group.length} opportunities here: click to ${samePlace ? "list them" : "zoom in"}`,
          riseOnHover: true,
        })
          .bindTooltip(`${placeText} · ${group.length} opportunities`, { direction: "top", offset: [0, -12] })
          .on("click", () => {
            if (samePlace || map.getZoom() >= map.getMaxZoom()) {
              setSelected({ title: `${group.length} opportunities`, items: group.map((g) => g.listing) });
            } else map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
          })
          .addTo(layer);
      }
      for (const g of regionGroups) {
        L.marker([g.lat, g.lng], {
          icon: lockIcon(L, g.items.length),
          title: `${g.items.length} confidential in ${regionLabel(g.region)}`,
          riseOnHover: true,
          zIndexOffset: 500,
        })
          .bindTooltip(`${regionLabel(g.region)} · ${g.items.length} confidential (NDA)`, { direction: "top", offset: [0, -12] })
          .on("click", () =>
            setSelected({
              title: `Confidential in ${regionLabel(g.region)}`,
              items: g.items,
            }),
          )
          .addTo(layer);
      }
    };

    const all = [...open, ...regionGroups].map((p) => [p.lat, p.lng] as [number, number]);
    if (all.length) map.fitBounds(L.latLngBounds(all), { paddingTopLeft: [48, 48], paddingBottomRight: [48, 72], maxZoom: 11, animate: false });
    else map.setView([30, 10], 2, { animate: false });
    draw();
    map.on("zoomend", draw);
    return () => {
      map.off("zoomend", draw);
    };
  }, [results, ready]);

  const unplaced = results.filter((l) => l.locked && !REGION_POINTS[l.teaser.region]).length;

  return (
    <div className="mt-6">
      <div className="relative overflow-hidden rounded-panel border border-line bg-warm">
        <div
          ref={el}
          data-results-map
          role="region"
          aria-label="Map of the opportunities shown"
          className="relative z-0 h-[min(70vh,680px)] min-h-[420px] w-full"
        />
        {selected && <MapCard title={selected.title} items={selected.items} onClose={() => setSelected(null)} />}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-full border-2 border-white bg-crimson shadow-[0_0_0_1px_rgba(0,0,0,.15)]" />
          Opportunity
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="flex size-4 items-center justify-center rounded-full bg-ink text-[9px] font-semibold text-white">3</span>
          Several close together: click to zoom in
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Lock className="size-3.5 text-crimson" />
          Confidential: shown by region only until you sign the NDA
        </span>
        {unplaced > 0 && (
          <span>
            {unplaced} confidential {unplaced === 1 ? "deal" : "deals"} in Rest of the World not on the map
          </span>
        )}
      </div>
    </div>
  );
}

/** The summary card that opens over the map when a pin is clicked. */
function MapCard({ title, items, onClose }: { title: string; items: Listing[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      data-map-card
      role="dialog"
      aria-label={title}
      className="absolute inset-x-3 bottom-3 z-[1000] max-h-[60%] overflow-y-auto rounded-panel border border-line bg-white shadow-lg sm:inset-x-auto sm:left-3 sm:w-[23rem]"
    >
      <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-line bg-white px-4 py-2.5">
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-warm-2 hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>
      <ul className="divide-y divide-line">
        {items.map((l) => (
          <li key={listingId(l)}>
            <MapItem listing={l} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MapItem({ listing: l }: { listing: Listing }) {
  const row = "relative flex gap-3 px-4 py-3 transition-colors hover:bg-warm-2/60";
  if (l.locked) {
    const t = l.teaser;
    return (
      <div className={row}>
        <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-ink">
          <Lock className="size-5 text-crimson" />
        </span>
        <div className="min-w-0">
          <Link href={`/property/${t.id}`} className="font-heading text-[17px] leading-tight text-ink outline-none after:absolute after:inset-0 focus-visible:underline">
            Off-market opportunity
          </Link>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {assetClassLabel(t.assetClass, true)} · {regionLabel(t.region)}
          </p>
          <p className="mt-1 text-sm font-medium tabular-nums text-ink">{t.priceGuide}</p>
        </div>
      </div>
    );
  }
  const p = l.property;
  return (
    <div className={row}>
      <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-warm">
        {p.images[0] && <Image src={p.images[0]} alt="" fill sizes="56px" className="object-cover" />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          {assetClassLabel(p.assetClass, true)}
        </p>
        <Link href={`/property/${p.id}`} className="line-clamp-2 font-heading text-[17px] leading-tight text-ink outline-none after:absolute after:inset-0 focus-visible:underline">
          {p.name}
        </Link>
        <p className="mt-1 text-sm tabular-nums text-ink">
          <span className="font-medium">{formatPrice(p)}</span>
          <span className="text-muted-foreground"> · </span>
          <span className="font-medium">{formatYieldOf(p)}</span>
          <span className="text-xs text-muted-foreground"> yield</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {placeName(p)}
          {p.isSample && " · Sample data"}
        </p>
      </div>
    </div>
  );
}

type Pin = { lat: number; lng: number; listing: Listing };

/** Groups pins that would sit within ~40 screen pixels of each other at the current zoom. */
function cluster(pins: Pin[], map: Leaflet.Map): Pin[][] {
  const zoom = map.getZoom();
  const groups: { x: number; y: number; pins: Pin[] }[] = [];
  for (const pin of pins) {
    const pt = map.project([pin.lat, pin.lng], zoom);
    const near = groups.find((g) => Math.hypot(g.x - pt.x, g.y - pt.y) < 40);
    if (near) near.pins.push(pin);
    else groups.push({ x: pt.x, y: pt.y, pins: [pin] });
  }
  return groups.map((g) => g.pins);
}

// Markers are drawn with HTML and CSS (no image files). Only numbers go into the HTML.
function pinIcon(L: typeof Leaflet) {
  return L.divIcon({
    className: "",
    html: '<span style="display:block;width:16px;height:16px;border-radius:9999px;background:#d0103a;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function countIcon(L: typeof Leaflet, n: number) {
  const size = n >= 10 ? 36 : 30;
  return L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:#202320;color:#fff;font:600 12px Inter,system-ui,sans-serif;border:3px solid #fff;box-shadow:0 0 0 4px rgba(208,16,58,.35),0 2px 6px rgba(0,0,0,.35)">${Number(n)}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function lockIcon(L: typeof Leaflet, n: number) {
  return L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;gap:4px;height:30px;padding:0 10px 0 8px;border-radius:9999px;background:#202320;color:#fff;font:600 12px Inter,system-ui,sans-serif;border:2px solid #d0103a;box-shadow:0 2px 6px rgba(0,0,0,.35);white-space:nowrap"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#d0103a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>${Number(n)}</span>`,
    iconSize: [52, 30],
    iconAnchor: [26, 15],
  });
}
