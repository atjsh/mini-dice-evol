# Languages and currency

* Proposal: [MD-0012](0012-languages-and-currency.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Draft**
* Depends on: [MD-0002](0002-player-api.md), [MD-0008](0008-activity-feed-and-push.md)
* Implementation: live demo at [`#/i18n`](https://atjsh.github.io/mini-dice-evol/#/i18n), catalogs in [`demo/i18n/`](../demo/i18n/)

## Summary

Every text lives once, in ICU MessageFormat JSON catalogs, and is generated into each platform's native format. Each app follows its device's language, including a different language per device, and changes when the user does. Money is an integer of internal units, 1 unit = $0.001, shown in the player's currency through exchange rates that admins publish.

## Motivation

| Need | Why |
|---|---|
| Korean and English at launch | The edge design serves players worldwide. |
| Four build targets | Apple, Android, web and the server (push texts) must say the same thing. |
| Native language switching | iOS and Android let users pick a language per app; the app must not need its own setting. |
| Money players understand | V1 shows ₩. A player in the US should read dollars, without amounts ever changing in storage. |

## Design

### One catalog, four targets

![Catalog to four targets](../diagrams/i18n-pipeline.png)

| Target | Generated | How the language is chosen |
|---|---|---|
| Apple | A String Catalog (`.xcstrings`) | The system's per-app language (Settings → app → Language); the app reacts to locale changes |
| Android | `strings.xml` per locale and `locales_config`, formatted with `android.icu` | Android 13+ per-app language; earlier, the system language |
| Web | A typed TypeScript module, formatted at run time by `intl-messageformat` | `navigator.languages`, followed live on the `languagechange` event |
| Server | Push titles and bodies | The locale the device registered with its push subscription, registered again whenever the language changes ([MD-0008](0008-activity-feed-and-push.md)) |

| Rule | Detail |
|---|---|
| Source | `i18n/<locale>.json`, one flat key set, ICU MessageFormat with plurals, selects and number arguments |
| Checked in CI | Every locale has every key; every message parses; every locale uses the same arguments ([`demo/tests/catalog.test.ts`](../demo/tests/catalog.test.ts)) |
| Generation | Under Bazel, like the Pkl config today |
| Feed items | Structured results with template IDs ([MD-0002](0002-player-api.md#feed-items)), so old items re-render in the current language |
| No in-app language setting | The platform's own setting is the setting. The demo has an override only for testing. |
| Languages at launch | Korean, English |

### The internal unit

| Rule | Detail |
|---|---|
| Unit | Every amount is an integer number of units. 1 unit = $0.001. |
| V1's numbers | Carry over one to one in storage: the lap reward stays 10,000 units, now worth $10.00. On screen they change by the rate: a Korean player's old ₩10,000 now shows as ₩13,800 at the demo rate. ₩ amounts written in MD-0001 to MD-0008 are units. |
| Decisions | Seoul decides and stores units only. No rule ever reads a display currency. |
| Not money | Stock quantities, counts and percentages are never converted. |

### Display currency

![Currency flow](../diagrams/currency-flow.png)

| Rule | Detail |
|---|---|
| Choice | Per device. Default from the device's region (ko-KR → ₩, en-US → $, en-GB → £, euro countries → €); changeable in settings. The web has no region setting, so it uses the region of the browser's first locale. |
| Conversion | units × 0.001 = USD; × the rate = the display currency; rounded to that currency's minor unit (₩ and ¥ whole, $ and € to the cent) |
| Formatting | The platform's currency formatter in the UI's locale: "$10.00", "₩13,800", "€9.30" |
| Rate table | Stored in Seoul, versioned. The game view carries the current version; the client caches the table. |
| Admin | The admin app edits and publishes tables, with a preview of a 10,000-unit toll in every currency, and keeps the history. An import from a reference rate source is optional. |
| A rate change | Changes what is shown, never what is stored. |

| English, dollars | Korean, won |
|---|---|
| ![English](../diagrams/i18n-en.png) | ![Korean](../diagrams/i18n-ko.png) |

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [C1](0001-v1-rule-parity.md#c1), [C2](0001-v1-rule-parity.md#c2) | Changed: amounts are units shown in the display currency; stored numbers are unchanged. |

## Alternatives considered

| Alternative | Why not |
|---|---|
| Pkl as the catalog source | The repo already generates config from Pkl, but ICU MessageFormat JSON is the format translators and tools read. Owner's choice. |
| Each platform's own string files | Drift between four targets. |
| One currency, formatted per locale | The owner wants players to read their own currency. |
| Live market rates | Numbers would move while playing. Admin-published tables are stable and explainable. |

## Open questions

- The reference source for rate imports, if any.
- Whether ranking ([C4](0001-v1-rule-parity.md#c4)) shows the display currency or units.

## Revisions

- 2026-11-29: First draft, with the live demo.
- 2026-11-29: Revised after an independent consistency review against MD-0002, MD-0005, MD-0006 and MD-0008.

## References

- Demo: [`demo/src/i18n/I18n.tsx`](../demo/src/i18n/I18n.tsx), [`demo/src/i18n/money.ts`](../demo/src/i18n/money.ts), [`demo/src/routes/i18n.tsx`](../demo/src/routes/i18n.tsx)
- [ICU MessageFormat](https://unicode-org.github.io/icu/userguide/format_parse/messages/), [FormatJS intl-messageformat](https://formatjs.github.io/docs/intl-messageformat/), [Apple String Catalogs](https://developer.apple.com/documentation/xcode/localizing-and-varying-text-with-a-string-catalog), [Android per-app language](https://developer.android.com/guide/topics/resources/app-languages)
