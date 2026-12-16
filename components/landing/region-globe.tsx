"use client";

import type { GlobeInstance } from "globe.gl";
import { useEffect, useRef } from "react";
import { REGION_POINTS } from "@/lib/region-geo";
import { REGIONS, type RegionId } from "@/lib/taxonomy";

type Marker = { id: RegionId; label: string; lat: number; lng: number; count: number; inMandate: boolean };

/**
 * Understated 3D globe: dotted country outlines on navy, one marker per region.
 * Rotates slowly, stops while the pointer is over it, and glides to a region
 * when its marker (or the matching region row) is selected.
 * Loaded only in the browser (WebGL); the region list is the accessible fallback.
 */
export function RegionGlobe({
  counts,
  mandateRegions,
  active,
  focus,
  onHover,
  onSelect,
}: {
  counts: Partial<Record<RegionId, number>>;
  mandateRegions: RegionId[];
  /** Region to highlight. */
  active: RegionId | null;
  /** Region to turn the globe towards (from the list, not from globe hover). */
  focus: RegionId | null;
  onHover: (id: RegionId | null) => void;
  onSelect: (id: RegionId) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeInstance | null>(null);
  const markerEls = useRef(new Map<RegionId, HTMLElement>());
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

    const markers: Marker[] = REGIONS.flatMap((r) => {
      const pt = REGION_POINTS[r.id];
      return pt
        ? [{ id: r.id, label: r.label, ...pt, count: counts[r.id] ?? 0, inMandate: mandateRegions.includes(r.id) }]
        : [];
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
        .atmosphereColor("#8fb3e8")
        .atmosphereAltitude(0.14)
        // Dotted continents read as "global network" without satellite imagery.
        .hexPolygonsData(countries.features)
        .hexPolygonResolution(3)
        .hexPolygonMargin(0.45)
        .hexPolygonUseDots(true)
        .hexPolygonColor(() => "rgba(255,255,255,0.55)")
        .htmlElementsData(markers)
        .htmlLat((d) => (d as Marker).lat)
        .htmlLng((d) => (d as Marker).lng)
        .htmlAltitude(0.02)
        .htmlElement((d) => buildMarker(d as Marker))
        .htmlElementVisibilityModifier((node, visible) => {
          node.style.opacity = visible ? "1" : "0";
          node.style.pointerEvents = visible ? "auto" : "none";
        })
        .pointOfView({ lat: 22, lng: 25, altitude: 2.0 });

      // Navy globe surface.
      const material = globe.globeMaterial() as unknown as {
        color: { set: (c: string) => void };
        emissive?: { set: (c: string) => void };
        shininess?: number;
      };
      material.color.set("#12325c");
      material.emissive?.set("#0b1f3a");
      if (material.shininess !== undefined) material.shininess = 4;

      const controls = globe.controls();
      controls.enableZoom = false; // never hijack page scrolling
      controls.autoRotate = !reduceMotion;
      controls.autoRotateSpeed = 0.35;

      // Pause rotation while the pointer is over the globe.
      el.addEventListener("pointerenter", () => (controls.autoRotate = false));
      el.addEventListener("pointerleave", () => (controls.autoRotate = !reduceMotion));

      const resize = new ResizeObserver(() => globe.width(el.clientWidth).height(el.clientHeight));
      resize.observe(el);

      globeRef.current = globe;
      // Store cleanup on the element for the unmount handler below.
      (el as HTMLDivElement & { _cleanup?: () => void })._cleanup = () => {
        resize.disconnect();
        globe._destructor();
      };
    })();

    function buildMarker(d: Marker) {
      const node = document.createElement("button");
      node.type = "button";
      node.className = "kf-globe-marker";
      node.dataset.mandate = String(d.inMandate);
      node.setAttribute("aria-label", `${d.label}: ${d.count} opportunities`);
      node.innerHTML = `<span class="kf-dot"></span><span class="kf-pill"><span>${d.label}</span><b>${d.count}</b></span>`;
      node.addEventListener("pointerenter", () => handlers.current.onHover(d.id));
      node.addEventListener("pointerleave", () => handlers.current.onHover(null));
      node.addEventListener("click", () => {
        // Glide in towards the region, then hand over to the portal.
        const globe = globeRef.current;
        if (globe && !reduceMotion) {
          globe.controls().autoRotate = false;
          globe.pointOfView({ lat: d.lat, lng: d.lng, altitude: 1.4 }, 700);
          setTimeout(() => handlers.current.onSelect(d.id), 650);
        } else {
          handlers.current.onSelect(d.id);
        }
      });
      markerEls.current.set(d.id, node);
      return node;
    }

    return () => {
      disposed = true;
      (el as HTMLDivElement & { _cleanup?: () => void })._cleanup?.();
      globeRef.current = null;
    };
    // Counts/mandate are static for the page's lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Highlight the active region's marker.
  useEffect(() => {
    markerEls.current.forEach((node, id) => node.classList.toggle("is-active", id === active));
  }, [active]);

  // Turn the globe towards a region picked in the list; resume rotation after.
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pt = focus ? REGION_POINTS[focus] : null;
    if (pt) {
      globe.controls().autoRotate = false;
      globe.pointOfView({ lat: pt.lat - 5, lng: pt.lng, altitude: 1.9 }, reduceMotion ? 0 : 900);
    } else {
      globe.controls().autoRotate = !reduceMotion;
    }
  }, [focus]);

  return <div ref={containerRef} className="kf-globe h-full w-full" />;
}
