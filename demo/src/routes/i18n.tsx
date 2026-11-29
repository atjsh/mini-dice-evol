import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { useI18n } from "../i18n/I18n.tsx";
import { formatMoney } from "../i18n/money.ts";
import { art } from "../ui/art.ts";
import { Feed, type FeedItem } from "../ui/Feed.tsx";
import { SettingsPanel } from "../ui/SettingsPanel.tsx";

/** MD-0012: the language follows the device live; money is units shown in the display currency. */
function I18nPage() {
  const { t, money, lang, locale, deviceLocales, rates, setRates } = useI18n();
  const [draft, setDraft] = useState(rates.perUsd);

  const sample: FeedItem[] = [
    {
      id: "moved",
      side: "me",
      kind: "dice",
      faces: [3, 4],
      body: t("feed.moved", { count: 7, stop: t("stop.10") }),
    },
    {
      id: "land",
      side: "game",
      kind: "card",
      title: t("stop.10"),
      body: t("feed.landOwned", { land: "Harbor", owner: "Mina" }),
      art: art("land2"),
    },
    {
      id: "toll",
      side: "game",
      kind: "card",
      body: t("feed.toll", { owner: "Mina", amount: money(10_000) }),
      tone: "bad",
    },
    {
      id: "lap",
      side: "game",
      kind: "line",
      tone: "good",
      body: t("feed.lap", { amount: money(10_000, true) }),
    },
  ];

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid gap-4">
        <section className="rounded-3xl bg-card p-5 text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
          <h1 className="text-xl font-semibold">{t("i18n.title")}</h1>
          <p className="mt-1 text-sm font-semibold">
            {t("i18n.locale", {
              locales: deviceLocales.join(", "),
              lang: `${t(`lang.${lang}`)} (${locale})`,
            })}
          </p>
          <p className="text-sm text-muted-foreground">{t("i18n.live")}</p>
        </section>

        <section className="overflow-hidden rounded-3xl bg-card text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
          <h2 className="border-b px-5 py-3 text-sm font-medium">
            {t("i18n.sample")}
          </h2>
          <Feed items={sample} debug={false} />
        </section>

        <section className="rounded-3xl bg-card p-5 text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
          <h2 className="text-sm font-semibold">{t("i18n.rates")}</h2>
          <p className="text-xs text-muted-foreground">{t("i18n.ratesNote")}</p>
          <p className="mt-2 text-xs font-bold">
            {t("i18n.version", { version: rates.version })}
          </p>
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-1">{t("i18n.currency")}</th>
                <th>{t("i18n.perUsd")}</th>
                <th>{t("i18n.preview", { units: 10_000 })}</th>
              </tr>
            </thead>
            <tbody>
              {Object.keys(draft).map((c) => (
                <tr key={c} className="border-t">
                  <td className="py-1.5 font-semibold">{c}</td>
                  <td>
                    <input
                      aria-label={`${c} ${t("i18n.perUsd")}`}
                      type="number"
                      step="any"
                      min="0"
                      value={draft[c]}
                      onChange={(e) =>
                        setDraft({ ...draft, [c]: Number(e.target.value) })
                      }
                      className="h-8 w-28 rounded-2xl border border-transparent bg-input/50 px-2.5 text-sm tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    />
                  </td>
                  <td className="tabular-nums">
                    {formatMoney(10_000, locale, c, {
                      ...rates,
                      perUsd: draft,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            onClick={() =>
              setRates({
                version: rates.version + 1,
                publishedAt: new Date().toISOString(),
                perUsd: draft,
              })
            }
            className="mt-3 inline-flex h-8 items-center rounded-2xl bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/80"
          >
            {t("i18n.publish", { version: rates.version + 1 })}
          </button>
        </section>
      </div>
      <aside className="h-fit rounded-3xl bg-card p-5 text-card-foreground shadow-sm ring-1 ring-foreground/5 dark:ring-foreground/10">
        <SettingsPanel dev={false} />
      </aside>
    </div>
  );
}

export const Route = createFileRoute("/i18n")({ component: I18nPage });
