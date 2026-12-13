"use client";

import { useActionState } from "react";
import { updateBusinessSetting, updateServiceArea, upsertServicePrice, toggleServiceActive } from "@/lib/actions/settings";

type Setting = { key: string; value: unknown; updated_at: string };
type Service = { id: string; name: string; is_active: boolean; price_cents: number | null; price_type: string | null };

export default function SettingsForms({ settings, area, services }: {
  settings: Setting[];
  area: { area_description: string; neighborhoods: string[] };
  services: Service[];
}) {
  const [settingState, settingAction, settingPending] = useActionState(updateBusinessSetting, {});
  const [areaState, areaAction, areaPending] = useActionState(updateServiceArea, {});
  const [priceState, priceAction, pricePending] = useActionState(upsertServicePrice, {});
  const [toggleState, toggleAction, togglePending] = useActionState(toggleServiceActive, {});

  return (
    <>
      <Section title="Business settings">
        <form action={settingAction} className="grid gap-3 rounded-2xl border border-sage-dark bg-white p-4">
          {settings.map((s) => (
            <div key={s.key}>
              <label htmlFor={`set-${s.key}`} className="block text-xs font-bold uppercase text-charcoal-light">
                {s.key.replace(/_/g, " ")}
              </label>
              <input id={`set-${s.key}`} name={`setting:${s.key}`}
                defaultValue={typeof s.value === "string" ? s.value : JSON.stringify(s.value)}
                className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
            </div>
          ))}
          {settings.length > 0 && (
            <button disabled={settingPending} className="w-fit rounded-lg bg-forest px-5 py-2.5 font-bold text-white disabled:opacity-60">
              Save settings
            </button>
          )}
          {settingState.ok && <p className="text-sm font-semibold text-emerald-700">Saved.</p>}
          {settingState.error && <p className="text-sm font-semibold text-red-700">{settingState.error}</p>}
        </form>
      </Section>

      <Section title="Service area">
        <form action={areaAction} className="grid gap-3 rounded-2xl border border-sage-dark bg-white p-4">
          <div>
            <label htmlFor="areaDesc" className="block text-xs font-bold uppercase text-charcoal-light">Public service-area description</label>
            <textarea id="areaDesc" name="areaDescription" rows={2} defaultValue={area.area_description}
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <div>
            <label htmlFor="areaHoods" className="block text-xs font-bold uppercase text-charcoal-light">
              Neighborhoods (comma-separated)
            </label>
            <input id="areaHoods" name="neighborhoods" defaultValue={area.neighborhoods.join(", ")}
              className="mt-1 w-full rounded-lg border border-sage-dark px-3 py-2" />
          </div>
          <button disabled={areaPending} className="w-fit rounded-lg bg-forest px-5 py-2.5 font-bold text-white disabled:opacity-60">
            Save service area
          </button>
          {areaState.ok && <p className="text-sm font-semibold text-emerald-700">Saved — visible on the public site immediately.</p>}
        </form>
      </Section>

      <Section title="Services & pricing (drives the public site)">
        <form action={priceAction} className="grid gap-3 rounded-2xl border border-sage-dark bg-white p-4">
          {services.map((s) => (
            <div key={s.id} className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <p className="self-center font-bold text-forest">{s.name}
                {!s.is_active && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">paused</span>}
              </p>
              <input type="hidden" name={`svcActive:${s.id}`} value={s.is_active ? "1" : "0"} />
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`pt-${s.id}`}>Price type for {s.name}</label>
                <select id={`pt-${s.id}`} name={`priceType:${s.id}`} defaultValue={s.price_type ?? "starting_at"}
                  className="rounded-lg border border-sage-dark px-2 py-2 text-sm">
                  <option value="starting_at">Starting at</option>
                  <option value="custom_quote">Custom quote</option>
                </select>
                <label className="sr-only" htmlFor={`pp-${s.id}`}>Price dollars for {s.name}</label>
                <input id={`pp-${s.id}`} name={`priceDollars:${s.id}`} type="number" step="1" min="0"
                  defaultValue={s.price_cents !== null ? s.price_cents / 100 : ""} placeholder="$"
                  className="w-24 rounded-lg border border-sage-dark px-2 py-2 text-sm" />
              </div>
              <button name="serviceId" value={s.id} disabled={pricePending}
                className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                Save
              </button>
            </div>
          ))}
          {priceState.ok && <p className="text-sm font-semibold text-emerald-700">Price saved — public site updates immediately.</p>}
          {priceState.error && <p className="text-sm font-semibold text-red-700">{priceState.error}</p>}
        </form>

        <form action={toggleAction} className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-sage-dark bg-white p-4">
          <div>
            <label htmlFor="toggleSvc" className="block text-xs font-bold uppercase text-charcoal-light">Pause / resume a service</label>
            <select id="toggleSvc" name="serviceId" className="mt-1 rounded-lg border border-sage-dark px-3 py-2">
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.is_active ? "active" : "paused"})</option>)}
            </select>
          </div>
          <button disabled={togglePending} className="rounded-lg bg-forest px-4 py-2.5 font-bold text-white disabled:opacity-60">
            Toggle
          </button>
          {toggleState.ok && <p className="text-sm font-semibold text-emerald-700">Updated.</p>}
        </form>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold text-forest">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}
