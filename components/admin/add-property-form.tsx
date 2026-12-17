"use client";

import { FileText, Loader2, Sparkles, Upload } from "lucide-react";
import { cloneElement, useActionState, useState } from "react";
import { publishListing, type PublishState } from "@/app/staff/properties/actions";
import { Button } from "@/components/ui/button";
import { COUNTRIES, CURRENCIES, type Draft, EMPTY_DRAFT } from "@/lib/admin/draft";
import { ASSET_CLASSES } from "@/lib/taxonomy";
import { cn } from "@/lib/utils";

// Add property, in two steps:
//  1. (optional) upload a brochure or IM; the server reads it and the AI
//     pre-fills the form with the facts it states.
//  2. the admin checks every field, marks it off-market if needed, and publishes.

type Extracted = {
  draft: Draft;
  source: "ai" | "rules";
  filled: (keyof Draft)[];
  pages: number;
  truncated: boolean;
  document: string;
};

export function AddPropertyForm() {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [info, setInfo] = useState<Extracted | null>(null);
  const [version, setVersion] = useState(0); // remounts the form so the new values show
  const [reading, setReading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();
  const [state, publish, publishing] = useActionState<PublishState, FormData>(publishListing, undefined);

  async function readBrochure(file: File) {
    setReading(true);
    setUploadError(undefined);
    try {
      const body = new FormData();
      body.set("file", file);
      const res = await fetch("/api/admin/extract", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The brochure couldn't be read.");
      setDraft(data.draft);
      setInfo(data);
      setVersion((v) => v + 1);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "The brochure couldn't be read.");
    } finally {
      setReading(false);
    }
  }

  const from = (k: keyof Draft) => info?.filled.includes(k) ?? false;
  const err = (k: string) => state?.fields?.[k];

  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[360px_1fr]">
      {/* Step 1: brochure */}
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="rounded-panel border border-line bg-white p-6">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Step 1 · optional</p>
          <h2 className="mt-2 text-xl text-ink">Start from a brochure</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Upload the IM or brochure (PDF). The AI copies the facts it states into the form; anything it
            doesn&rsquo;t state is left blank.
          </p>
          <label
            className={cn(
              "mt-5 flex cursor-pointer flex-col items-center gap-2 rounded-panel border border-dashed border-border px-4 py-8 text-center text-sm transition-colors hover:border-ink/40 hover:bg-warm-2",
              reading && "pointer-events-none opacity-60",
            )}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) readBrochure(f);
            }}
          >
            {reading ? <Loader2 className="size-6 animate-spin text-crimson" /> : <Upload className="size-6 text-crimson" />}
            <span className="font-medium text-ink">{reading ? "Reading the brochure…" : "Choose a PDF or drop it here"}</span>
            <span className="text-xs text-muted-foreground">Up to 8 MB, text-based PDF</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label="Brochure PDF"
              disabled={reading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readBrochure(f);
                e.target.value = "";
              }}
            />
          </label>
          {uploadError && (
            <p role="alert" className="mt-3 text-sm text-crimson">
              {uploadError}
            </p>
          )}
          <a
            href="/samples/sample-brochure.pdf"
            download
            className="mt-4 inline-flex items-center gap-1.5 text-xs text-ink underline underline-offset-4 hover:text-crimson"
          >
            <FileText className="size-3.5" /> No brochure to hand? Download a sample one
          </a>
        </div>

        {info && (
          <div className="rounded-panel border border-crimson/30 bg-white p-5 text-sm" role="status" data-extract-result>
            <p className="flex items-center gap-2 font-medium text-ink">
              <Sparkles className="size-4 text-crimson" />
              {info.filled.length} fields filled from {info.document}
            </p>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {info.source === "ai"
                ? "Read by the AI. "
                : "Read by the built-in rules (the AI wasn't available), so fewer fields are filled. "}
              Fields marked &ldquo;from brochure&rdquo; came from the document; check each one before
              publishing.
              {info.truncated && " The document was long, so only its first part was read."}
            </p>
          </div>
        )}
      </aside>

      {/* Step 2: review and publish */}
      <form key={version} action={publish} className="space-y-8" noValidate>
        <input type="hidden" name="document" value={info?.document ?? ""} />

        <Group title="The property" step="Step 2 · review">
          <Field label="Name" name="name" error={err("name")} from={from("name")} className="sm:col-span-2">
            <input name="name" defaultValue={draft.name} required />
          </Field>
          <Field label="Asset class" name="assetClass" error={err("assetClass")} from={from("assetClass")}>
            <select name="assetClass" defaultValue={draft.assetClass} required>
              <option value="">Choose…</option>
              {ASSET_CLASSES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Type" name="subType" hint="e.g. Logistics warehouse" from={from("subType")}>
            <input name="subType" defaultValue={draft.subType} />
          </Field>
          <Field label="Address" name="address" from={from("address")} className="sm:col-span-2">
            <input name="address" defaultValue={draft.address} />
          </Field>
          <Field label="City" name="city" error={err("city")} from={from("city")}>
            <input name="city" defaultValue={draft.city} required />
          </Field>
          <Field label="Country" name="country" error={err("country")} from={from("country")} hint="Sets the region">
            <input name="country" defaultValue={draft.country} list="kf-countries" required />
          </Field>
          <datalist id="kf-countries">
            {COUNTRIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Group>

        <Group title="Figures">
          <Field label="Currency" name="currency" from={from("price")}>
            <select name="currency" defaultValue={draft.currency}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Asking price (millions)" name="priceM" error={err("priceM")} from={from("price")} hint="Blank = price on application">
            <input name="priceM" inputMode="decimal" defaultValue={millions(draft.price)} />
          </Field>
          <Field label="Net income a year (millions)" name="incomeM" error={err("incomeM")} from={from("netIncome")}>
            <input name="incomeM" inputMode="decimal" defaultValue={millions(draft.netIncome)} />
          </Field>
          <Field label="Net initial yield (%)" name="yield" error={err("yield")} from={from("yield")} hint="Blank = income ÷ price, marked as calculated">
            <input name="yield" inputMode="decimal" defaultValue={draft.yield ?? ""} />
          </Field>
          <Field label="Size (sq m)" name="size" from={from("size")}>
            <input name="size" inputMode="numeric" defaultValue={draft.size ?? ""} />
          </Field>
          <Field label="Size basis" name="sizeBasis" from={from("sizeBasis")}>
            <select name="sizeBasis" defaultValue={draft.sizeBasis}>
              <option value="">Not stated</option>
              <option>GLA</option>
              <option>NLA</option>
              <option>GIA</option>
            </select>
          </Field>
          <Field label="Tenure" name="tenure" error={err("tenure")} from={from("tenure")}>
            <select name="tenure" defaultValue={draft.tenure} required>
              <option value="">Choose…</option>
              <option value="freehold">Freehold</option>
              <option value="leasehold">Leasehold</option>
            </select>
          </Field>
          <Field label="WAULT (years)" name="wault" from={from("wault")}>
            <input name="wault" inputMode="decimal" defaultValue={draft.wault ?? ""} />
          </Field>
          <Field label="Occupancy (%)" name="occupancy" from={from("occupancy")}>
            <input name="occupancy" inputMode="decimal" defaultValue={draft.occupancy ?? ""} />
          </Field>
          <Field label="Year built" name="yearBuilt" from={from("yearBuilt")}>
            <input name="yearBuilt" inputMode="numeric" defaultValue={draft.yearBuilt ?? ""} />
          </Field>
          <Field label="Tenants" name="tenants" from={from("tenants")} className="sm:col-span-2">
            <input name="tenants" defaultValue={draft.tenants} />
          </Field>
        </Group>

        <Group title="Description">
          <Field label="One-line summary (shown on cards)" name="summary" error={err("summary")} from={from("summary")} className="sm:col-span-2">
            <textarea name="summary" rows={2} maxLength={220} defaultValue={draft.summary} required />
          </Field>
          <Field label="Description" name="description" from={from("description")} className="sm:col-span-2">
            <textarea name="description" rows={4} maxLength={600} defaultValue={draft.description} />
          </Field>
          <Field label="Key highlights (one per line, up to 5)" name="highlights" from={from("highlights")} className="sm:col-span-2">
            <textarea name="highlights" rows={5} defaultValue={draft.highlights.join("\n")} />
          </Field>
        </Group>

        <Group title="Publishing">
          <Field label="Status" name="status">
            <select name="status" defaultValue="active">
              <option value="active">Active</option>
              <option value="under-offer">Under offer</option>
            </select>
          </Field>
          <label className="flex items-start gap-3 self-end rounded-lg border border-line p-3 text-sm text-ink">
            <input type="checkbox" name="confidential" className="mt-0.5 size-4 accent-crimson" />
            <span>
              <span className="font-medium">Off-market (confidential)</span>
              <span className="block text-xs text-muted-foreground">
                Investors see a locked card until they sign the NDA.
              </span>
            </span>
          </label>
          <details className="text-sm sm:col-span-2">
            <summary className="cursor-pointer text-muted-foreground hover:text-ink">
              Map position (optional: otherwise found from the address)
            </summary>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Latitude" name="lat">
                <input name="lat" inputMode="decimal" />
              </Field>
              <Field label="Longitude" name="lng">
                <input name="lng" inputMode="decimal" />
              </Field>
            </div>
          </details>
        </Group>

        <div className="flex flex-wrap items-center gap-4 border-t border-line pt-6">
          <Button type="submit" size="lg" className="px-5" disabled={publishing}>
            {publishing && <Loader2 className="animate-spin" />} Publish listing
          </Button>
          <p className="text-xs text-muted-foreground">
            Photos: library images for the asset class (labelled as illustrative). Prototype: shown as
            sample data.
          </p>
          {state?.error && (
            <p role="alert" className="w-full text-sm text-crimson">
              {state.error}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}

const millions = (n: number | null) => (n == null ? "" : String(Math.round((n / 1e6) * 1e6) / 1e6));

function Group({ title, step, children }: { title: string; step?: string; children: React.ReactNode }) {
  return (
    <fieldset className="rounded-panel border border-line bg-white p-6">
      {step && <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{step}</p>}
      <legend className="sr-only">{title}</legend>
      <h2 className="mt-1 text-xl text-ink" aria-hidden>
        {title}
      </h2>
      <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** A labelled input. The child input/select/textarea gets the shared styles and the label's id. */
function Field({
  label,
  name,
  hint,
  error,
  from,
  className,
  children,
}: {
  label: string;
  name: string;
  hint?: string;
  error?: string;
  from?: boolean;
  className?: string;
  children: React.ReactElement<React.InputHTMLAttributes<HTMLInputElement>>;
}) {
  const id = `f-${name}`;
  const child = cloneElement(children, {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
    className:
      "w-full rounded-lg border bg-white px-3 py-2 text-sm text-ink outline-none focus-visible:border-ink aria-invalid:border-crimson",
  });
  return (
    <div className={className} data-field={name} data-from={from ? "brochure" : undefined}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-ink">
          {label}
        </label>
        {from && <span className="text-[10px] font-medium uppercase tracking-wider text-crimson">From brochure</span>}
      </div>
      {child}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-crimson">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
