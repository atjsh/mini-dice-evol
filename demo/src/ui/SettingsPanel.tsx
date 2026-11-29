import { useState } from "react";

import { FACES, type Face } from "../dice/faces.ts";
import { useEffectiveTier } from "../dice/stage/useEffectiveTier.ts";
import type { Tier } from "../dice/tier.ts";
import { useI18n, type Lang } from "../i18n/I18n.tsx";
import { currencyForRegion, formatMoney } from "../i18n/money.ts";
import { updateSettings, useSettings, type ThrowInput } from "../settings.ts";
import { Button } from "../ui-kit/components/button.tsx";
import { Field, FieldLabel } from "../ui-kit/components/field.tsx";
import { Input } from "../ui-kit/components/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-kit/components/select.tsx";
import { Separator } from "../ui-kit/components/separator.tsx";
import { Switch } from "../ui-kit/components/switch.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../ui-kit/components/tabs.tsx";
import { useTheme } from "../ui-kit/hooks/use-theme.ts";
import { isTheme } from "../ui-kit/lib/theme.ts";

const LATENCIES: (number | "fail")[] = [0, 60, 1500, 4000, 8000, "fail"];
const THROW_INPUTS: ThrowInput[] = [
  "adaptive",
  "button",
  "grabDrop",
  "quickDrop",
];

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const currentLabel = options.find((o) => o.value === value)?.label ?? value;
  return (
    <Field>
      <FieldLabel className="text-xs text-muted-foreground">{label}</FieldLabel>
      <Select
        value={value}
        onValueChange={(v) => {
          if (v !== null) onChange(String(v));
        }}
      >
        <SelectTrigger className="w-full">
          <SelectValue>{currentLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function SwitchRow({
  label,
  checked,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export function SettingsPanel() {
  const {
    t,
    lang,
    override,
    setOverride,
    currencyChoice,
    setCurrency,
    locale,
    rates,
    setRates,
  } = useI18n();
  const { theme, setTheme } = useTheme();
  const s = useSettings();
  const detected = useEffectiveTier();
  const [draftRates, setDraftRates] = useState(rates.perUsd);

  return (
    <Tabs defaultValue="general" className="w-full">
      <TabsList className="w-full">
        <TabsTrigger value="general">{t("settings.tabGeneral")}</TabsTrigger>
        <TabsTrigger value="dice">{t("settings.tabDice")}</TabsTrigger>
        <TabsTrigger value="dev">{t("settings.tabDev")}</TabsTrigger>
      </TabsList>

      <TabsContent value="general" className="mt-4 flex flex-col gap-4">
        <SelectField
          label={t("settings.theme")}
          value={theme}
          onChange={(v) => {
            if (isTheme(v)) setTheme(v);
          }}
          options={[
            { value: "system", label: t("settings.themeSystem") },
            { value: "light", label: t("settings.themeLight") },
            { value: "dark", label: t("settings.themeDark") },
          ]}
        />

        <SelectField
          label={t("settings.language")}
          value={override ?? "auto"}
          onChange={(v) => setOverride(v === "auto" ? null : (v as Lang))}
          options={[
            {
              value: "auto",
              label: t("settings.languageAuto", { lang: t(`lang.${lang}`) }),
            },
            { value: "en", label: t("lang.en") },
            { value: "ko", label: t("lang.ko") },
          ]}
        />

        <SelectField
          label={t("settings.currency")}
          value={currencyChoice ?? "auto"}
          onChange={(v) => setCurrency(v === "auto" ? null : v)}
          options={[
            {
              value: "auto",
              label: t("settings.currencyAuto", {
                currency: currencyForRegion(locale),
              }),
            },
            ...Object.keys(rates.perUsd).map((c) => ({ value: c, label: c })),
          ]}
        />

        <SelectField
          label={t("settings.reducedMotion")}
          value={
            s.reducedMotion === null ? "auto" : s.reducedMotion ? "on" : "off"
          }
          onChange={(v) =>
            updateSettings({
              reducedMotion: v === "auto" ? null : v === "on",
            })
          }
          options={[
            { value: "auto", label: t("settings.auto") },
            { value: "on", label: t("settings.on") },
            { value: "off", label: t("settings.off") },
          ]}
        />
      </TabsContent>

      <TabsContent value="dice" className="mt-4 flex flex-col gap-4">
        <SelectField
          label={t("settings.throwInput")}
          value={s.throwInput}
          onChange={(v) => updateSettings({ throwInput: v as ThrowInput })}
          options={THROW_INPUTS.map((id) => ({
            value: id,
            label: t(`settings.input.${id}`),
          }))}
        />

        <SwitchRow
          label={t("settings.haptics")}
          checked={s.haptics}
          onCheckedChange={(checked) => updateSettings({ haptics: checked })}
        />

        <SelectField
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
              label: t("settings.tierAuto", { tier: detected.tier }),
            },
            { value: "0", label: "T0 · 2D" },
            { value: "1", label: "T1 · Low" },
            { value: "2", label: "T2 · Mid" },
            { value: "3", label: "T3 · High" },
          ]}
        />
      </TabsContent>

      <TabsContent value="dev" className="mt-4 flex flex-col gap-4">
        <SwitchRow
          label={t("settings.debug")}
          checked={s.debug}
          onCheckedChange={(checked) => updateSettings({ debug: checked })}
        />

        <SelectField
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

        <Field>
          <FieldLabel className="text-xs text-muted-foreground">
            {t("settings.faces")}
          </FieldLabel>
          <div className="grid grid-cols-2 gap-2">
            {[0, 1].map((i) => {
              const val = s.faces ? String(s.faces[i]) : "random";
              return (
                <Select
                  key={i}
                  value={val}
                  onValueChange={(v) => {
                    if (v === null) return;
                    if (v === "random") {
                      updateSettings({ faces: null });
                      return;
                    }
                    const next: [Face, Face] = s.faces ? [...s.faces] : [1, 1];
                    next[i] = Number(v) as Face;
                    updateSettings({ faces: next });
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {val === "random" ? t("settings.facesRandom") : val}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="random">
                      {t("settings.facesRandom")}
                    </SelectItem>
                    {FACES.map((f) => (
                      <SelectItem key={f} value={String(f)}>
                        {String(f)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              );
            })}
          </div>
        </Field>

        <Separator />

        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-muted-foreground">
            {t("settings.rates", { version: rates.version })}
          </p>
          <div className="flex flex-col gap-1.5">
            {Object.keys(draftRates).map((c) => (
              <div
                key={c}
                className="grid grid-cols-[44px_1fr_84px] items-center gap-2 text-xs"
              >
                <span className="font-semibold">{c}</span>
                <Input
                  aria-label={c}
                  type="number"
                  step="any"
                  min="0"
                  value={draftRates[c]}
                  onChange={(e) =>
                    setDraftRates({
                      ...draftRates,
                      [c]: Number(e.target.value),
                    })
                  }
                  className="h-7 tabular-nums"
                />
                <span className="text-right text-muted-foreground tabular-nums">
                  {formatMoney(10_000, locale, c, {
                    ...rates,
                    perUsd: draftRates,
                  })}
                </span>
              </div>
            ))}
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="mt-1 self-end"
            onClick={() =>
              setRates({
                version: rates.version + 1,
                publishedAt: new Date().toISOString(),
                perUsd: draftRates,
              })
            }
          >
            {t("settings.publish", { version: rates.version + 1 })}
          </Button>
        </div>
      </TabsContent>
    </Tabs>
  );
}
