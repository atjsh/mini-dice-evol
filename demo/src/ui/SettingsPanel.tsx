import {
  EFFECT_IDS,
  EFFECTS,
  type EffectChoice,
} from "../dice/effects/index.ts";
import { FACES, type Face } from "../dice/faces.ts";
import { useEffectiveTier } from "../dice/stage/useEffectiveTier.ts";
import type { Tier } from "../dice/tier.ts";
import { useI18n, type Lang } from "../i18n/I18n.tsx";
import { currencyForRegion } from "../i18n/money.ts";
import {
  updateSettings,
  usePrefersReducedMotion,
  useSettings,
} from "../settings.ts";

const LATENCIES: (number | "fail")[] = [0, 60, 1500, 4000, 8000, "fail"];

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Select<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={String(value)}
      onChange={(e) =>
        onChange(options.find((o) => String(o.value) === e.target.value)!.value)
      }
      className="h-8 w-full rounded-2xl border border-transparent bg-input/50 px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** MD-0009's settings screen. Everything here is kept per device. */
export function SettingsPanel({ dev = true }: { dev?: boolean }) {
  const {
    t,
    lang,
    override,
    setOverride,
    currency,
    currencyChoice,
    setCurrency,
    locale,
    rates,
  } = useI18n();
  const s = useSettings();
  const prefers = usePrefersReducedMotion();
  const detected = useEffectiveTier();
  const choices: EffectChoice[] = ["random", ...EFFECT_IDS];

  return (
    <div className="space-y-5">
      <Section title={t("effect.label")}>
        <ul className="grid gap-2">
          {choices.map((id) => {
            const on = s.effect === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => updateSettings({ effect: id })}
                  aria-pressed={on}
                  className={`w-full rounded-2xl border px-3 py-2 text-left transition-colors ${on ? "border-ring bg-muted" : "border-border hover:bg-muted/60"}`}
                >
                  <span className="text-sm font-medium">
                    {id === "random" ? t("effect.random") : t(`effect.${id}`)}
                  </span>
                  {id !== "random" && EFFECTS[id].meta ? (
                    <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground uppercase">
                      {t("effect.meta")}
                    </span>
                  ) : null}
                  {id !== "random" ? (
                    <span className="block text-xs text-muted-foreground">
                      {t(`effect.${id}.about`)}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title={t("settings.language")}>
        <p className="text-sm">
          {t("settings.languageFollows", { lang: t(`lang.${lang}`) })}
        </p>
        <Select<"" | Lang>
          label={t("settings.languageOverride")}
          value={override ?? ""}
          onChange={(v) => setOverride(v === "" ? null : v)}
          options={[
            { value: "", label: t("settings.languageOverride") + " —" },
            { value: "en", label: t("lang.en") },
            { value: "ko", label: t("lang.ko") },
          ]}
        />
      </Section>

      <Section title={t("settings.currency")}>
        <Select<string>
          label={t("settings.currency")}
          value={currencyChoice ?? ""}
          onChange={(v) => setCurrency(v === "" ? null : v)}
          options={[
            {
              value: "",
              label: t("settings.currencyAuto", {
                currency: currencyForRegion(locale),
              }),
            },
            ...Object.keys(rates.perUsd).map((c) => ({ value: c, label: c })),
          ]}
        />
        <p className="text-xs text-muted-foreground">{currency}</p>
      </Section>

      <Section title={t("settings.reducedMotion")}>
        <Select<string>
          label={t("settings.reducedMotion")}
          value={
            s.reducedMotion === null ? "auto" : s.reducedMotion ? "on" : "off"
          }
          onChange={(v) =>
            updateSettings({ reducedMotion: v === "auto" ? null : v === "on" })
          }
          options={[
            { value: "auto", label: `auto (${prefers ? "on" : "off"})` },
            { value: "on", label: "on" },
            { value: "off", label: "off" },
          ]}
        />
      </Section>

      {dev ? (
        <Section title="Developer">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={s.debug}
              onChange={(e) => updateSettings({ debug: e.target.checked })}
              className="size-4"
            />
            {t("settings.debug")}
          </label>
          <p className="text-xs text-muted-foreground">{t("settings.tier")}</p>
          <Select<string>
            label={t("settings.tier")}
            value={s.tier === null ? "auto" : String(s.tier)}
            onChange={(v) =>
              updateSettings({
                tier: v === "auto" ? null : (Number(v) as Tier),
              })
            }
            options={[
              {
                value: "auto",
                label: t("settings.tierAuto", {
                  tier: `T${detected.tier} · ${detected.reason}`,
                }),
              },
              { value: "0", label: "T0 · 2D" },
              { value: "1", label: "T1 · low" },
              { value: "2", label: "T2 · mid" },
              { value: "3", label: "T3 · high" },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            {t("settings.latency")}
          </p>
          <Select<string>
            label={t("settings.latency")}
            value={String(s.latency)}
            onChange={(v) =>
              updateSettings({ latency: v === "fail" ? "fail" : Number(v) })
            }
            options={LATENCIES.map((l) => ({
              value: String(l),
              label: l === "fail" ? t("settings.fail") : `${l} ms`,
            }))}
          />
          <p className="text-xs text-muted-foreground">{t("settings.faces")}</p>
          <div className="flex gap-2">
            {[0, 1].map((i) => (
              <Select<string>
                key={i}
                label={`${t("settings.faces")} ${i + 1}`}
                value={s.faces ? String(s.faces[i]) : ""}
                onChange={(v) => {
                  if (v === "") return updateSettings({ faces: null });
                  const next: [Face, Face] = s.faces ? [...s.faces] : [1, 1];
                  next[i] = Number(v) as Face;
                  updateSettings({ faces: next });
                }}
                options={[
                  { value: "", label: t("settings.facesRandom") },
                  ...FACES.map((f) => ({ value: String(f), label: String(f) })),
                ]}
              />
            ))}
          </div>
        </Section>
      ) : null}
    </div>
  );
}
