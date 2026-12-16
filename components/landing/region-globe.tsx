"use client";

import type { GlobeInstance } from "globe.gl";
import { useEffect, useRef, useState } from "react";
import { REGION_POINTS } from "@/lib/region-geo";
import type { RegionId } from "@/lib/taxonomy";

export type RegionStat = {
  id: RegionId;
  label: string;
  count: number;
  /** Average published net initial yield of the visible listings, if any. */
  avgYield: number | null;
  inMandate: boolean;
};

type Marker = RegionStat & { lat: number; lng: number };

/** Regions whose label sits left of the dot (so neighbouring labels never overlap). */
const LABEL_LEFT = new Set<RegionId>(["uk", "usa"]);

/**
 * Understated 3D globe: dotted continents on charcoal, one crimson marker per
 * region. Rotates slowly (stops while the pointer is over it, and when motion
 * is reduced). Hovering a marker shows a tooltip; clicking selects the region,
 * and the globe turns to whichever region is selected. Only the selected or
 * hovered region shows a label, so labels never overlap.
 * Loaded only in the browser (WebGL); the region list is the accessible fallback.
 */
export function RegionGlobe({
  stats,
  selected,
  hovered,
  onHover,
  onSelect,
}: {
  stats: RegionStat[];
  selected: RegionId | null;
  hovered: RegionId | null;
  onHover: (id: RegionId | null) => void;
  onSelect: (id: RegionId) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeInstance | null>(null);
  const markerEls = useRef(new Map<RegionId, HTMLElement>());
  const [tip, setTip] = useState<{ m: Marker; x: number; y: number } | null>(null);
  // Set once the globe (and its markers) exist, so the effects below re-run then.
  const [ready, setReady] = useState(false);
  // Keep the latest callbacks without re-creating the globe.
  const handlers = useRef({ onHover, onSelect });
  useEffect(() => {
    handlers.current = { onHover, onSelect };
  });

  // Create the globe once.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let disposed = false;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const markers: Marker[] = stats.flatMap((s) => {
      const pt = REGION_POINTS[s.id];
      return pt ? [{ ...s, ...pt }] : [];
    });

    (async () => {
      const [{ default: Globe }, countries] = await Promise.all([
        import("globe.gl"),
        fetch("/globe/countries-110m.json").then((r) => r.json()),
      ]);
      if (disposed) return;

      const globe = new Globe(el, { rendererConfig: { antialias: true, alpha: true } })
        .width(el.clientWidth)
        .height(el.clientHeight)
        .backgroundColor("rgba(0,0,0,0)")
        .showAtmosphere(true)
        .atmosphereColor("#cfcfcb")
        .atmosphereAltitude(0.1)
        // Dotted continents read as "global network" without satellite imagery.
        .hexPolygonsData(countries.features)
        .hexPolygonResolution(3)
        .hexPolygonMargin(0.5)
        .hexPolygonUseDots(true)
        .hexPolygonColor(() => "rgba(240,240,236,0.5)")
        .htmlElementsData(markers)
        .htmlLat((d) => (d as Marker).lat)
        .htmlLng((d) => (d as Marker).lng)
        .htmlAltitude(0.015)
        .htmlElement((d) => buildMarker(d as Marker))
        .htmlElementVisibilityModifier((node, visible) => {
          node.style.opacity = visible ? "1" : "0";
          node.style.pointerEvents = visible ? "auto" : "none";
          // Near the right edge, put the label on the left so it isn't cut off.
          const box = el.getBoundingClientRect();
          const x = node.getBoundingClientRect().left - box.left;
          const id = node.dataset.region as RegionId;
          node.dataset.side = LABEL_LEFT.has(id) || x > box.width * 0.7 ? "left" : "right";
        })
        .pointOfView({ lat: 30, lng: 20, altitude: 2.1 });

      // Charcoal globe surface.
      const material = globe.globeMaterial() as unknown as {
        color: { set: (c: string) => void };
        emissive?: { set: (c: string) => void };
        shininess?: number;
      };
      material.color.set("#2c2f2b");
      material.emissive?.set("#181a18");
      if (material.shininess !== undefined) material.shininess = 2;

      const controls = globe.controls();
      controls.enableZoom = false; // never hijack page scrolling
      controls.autoRotate = !reduceMotion;
      controls.autoRotateSpeed = 0.3;
      el.addEventListener("pointerenter", () => (controls.autoRotate = false));
      el.addEventListener("pointerleave", () => (controls.autoRotate = !reduceMotion));

      const resize = new ResizeObserver(() => globe.width(el.clientWidth).height(el.clientHeight));
      resize.observe(el);
      globeRef.current = globe;
      setReady(true);
      (el as HTMLDivElement & { _cleanup?: () => void })._cleanup = () => {
        resize.disconnect();
        globe._destructor();
      };
    })();

    function buildMarker(d: Marker) {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "kf-globe-marker";
      node.dataset.region = d.id;
      // The UK sits just left of Europe, so its label goes on the left to avoid a clash.
      node.dataset.side = LABEL_LEFT.has(d.id) ? "left" : "right";
      node.setAttribute("aria-label", `${d.label}: ${d.count} opportunities. Select region.`);
      node.innerHTML = `<span class="kf-dot"></span><span class="kf-label">${d.label} <b>${d.count}</b></span>`;
      const showTip = () => {
        const box = el!.getBoundingClientRect();
        const r = node.getBoundingClientRect();
        setTip({ m: d, x: r.left - box.left + r.width / 2, y: r.top - box.top });
        handlers.current.onHover(d.id);
      };
      const hideTip = () => {
        setTip(null);
        handlers.current.onHover(null);
      };
      node.addEventListener("pointerenter", showTip);
      node.addEventListener("pointerleave", hideTip);
      node.addEventListener("focus", showTip);
      node.addEventListener("blur", hideTip);
      node.addEventListener("click", () => handlers.current.onSelect(d.id));
      markerEls.current.set(d.id, node);
      return node;
    }

    return () => {
      disposed = true;
      (el as HTMLDivElement & { _cleanup?: () => void })._cleanup?.();
      globeRef.current = null;
    };
    // Stats are fixed for the page's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Every region is labelled; the selected or hovered one is emphasised.
  useEffect(() => {
    markerEls.current.forEach((node, id) => node.classList.toggle("is-active", id === selected || id === hovered));
  }, [selected, hovered, ready]);

  // Turn the globe to the selected region.
  useEffect(() => {
    const globe = globeRef.current;
    const pt = selected ? REGION_POINTS[selected] : null;
    if (!globe || !pt) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    globe.controls().autoRotate = false;
    globe.pointOfView({ lat: pt.lat - 6, lng: pt.lng, altitude: 2.0 }, reduceMotion ? 0 : 900);
  }, [selected, ready]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="kf-globe h-full w-full" />
      {tip && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 min-w-44 -translate-x-1/2 -translate-y-full rounded-lg bg-white px-3.5 py-3 text-xs text-ink shadow-[0_10px_30px_rgba(0,0,0,0.3)]"
          style={{ left: tip.x, top: tip.y - 12 }}
        >
          <p className="font-heading text-base leading-tight">{tip.m.label}</p>
          <p className="mt-1 text-muted-foreground">
            {tip.m.count} opportunities
            {tip.m.avgYield != null && ` · avg. NIY ${tip.m.avgYield.toFixed(2)}%`}
          </p>
          <p className="mt-1 font-medium text-crimson">Click to select</p>
        </div>
      )}
    </div>
  );
}
