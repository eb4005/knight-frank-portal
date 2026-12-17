"use client";

import { Images } from "lucide-react";
import Image from "next/image";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Property photos, Knight Frank style: one large photo, then the next two side
 * by side. "View all photos" opens every photo in a scrolling viewer.
 */
export function Gallery({
  images,
  name,
  sample,
  caption,
}: {
  images: string[];
  name: string;
  sample: boolean;
  caption?: string;
}) {
  const [main, ...rest] = images;
  const alt = sample ? `${name} (illustrative photo)` : name;
  return (
    <div className="space-y-3" data-gallery>
      <div className="relative aspect-[4/3] overflow-hidden bg-warm sm:aspect-[3/2]">
        <Image
          src={main}
          alt={alt}
          fill
          priority
          sizes="(min-width: 1440px) 860px, (min-width: 1024px) 60vw, 100vw"
          className="object-cover"
        />
        {caption && (
          <span className="absolute left-3 top-3 rounded bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">{caption}</span>
        )}
        {images.length > 1 && (
          <Dialog>
            <DialogTrigger className="absolute bottom-4 left-4 inline-flex h-10 items-center gap-2 border border-crimson bg-white px-5 text-sm font-semibold text-crimson transition-colors hover:bg-crimson hover:text-white">
              <Images aria-hidden className="size-4" /> View all {images.length} photos
            </DialogTrigger>
            <DialogContent className="max-h-[92vh] overflow-y-auto rounded-panel p-4 sm:max-w-4xl sm:p-6">
              <DialogTitle className="font-heading text-2xl font-normal">{name}</DialogTitle>
              <DialogDescription>
                {images.length} photos{sample ? " · illustrative images, not the asset itself" : ""}
              </DialogDescription>
              <div className="mt-2 space-y-3">
                {images.map((src, i) => (
                  <div key={src} className="relative aspect-[3/2] overflow-hidden bg-warm">
                    <Image src={src} alt={`${alt}, photo ${i + 1} of ${images.length}`} fill sizes="(min-width: 640px) 860px, 100vw" className="object-cover" />
                  </div>
                ))}
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
      {rest.length > 0 && (
        <div className={cn("grid gap-3", rest.length > 1 && "grid-cols-2")}>
          {rest.slice(0, 2).map((src) => (
            <div key={src} className="relative aspect-[4/3] overflow-hidden bg-warm">
              <Image src={src} alt="" fill sizes="(min-width: 1024px) 30vw, 50vw" className="object-cover" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
