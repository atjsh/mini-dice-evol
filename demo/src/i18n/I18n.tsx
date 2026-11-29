import { IntlMessageFormat } from "intl-messageformat";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import en from "../../i18n/en.json";
import ko from "../../i18n/ko.json";
import {
  currencyForRegion,
  DEMO_RATES,
  formatMoney,
  type RateTable,
} from "./money.ts";

export type MessageKey = keyof typeof en;
type Values = Record<string, string | number>;
export type Lang = "en" | "ko";

const CATALOGS: Record<Lang, Record<MessageKey, string>> = { en, ko };
const LANGS = Object.keys(CATALOGS) as Lang[];

/** The first of the device's languages we have a catalog for (MD-0012: follow the device). */
function fromDevice(): { lang: Lang; locale: string } {
  for (const tag of navigator.languages) {
    const base = tag.split("-")[0] as Lang;
    if (LANGS.includes(base)) return { lang: base, locale: tag };
  }
  return { lang: "en", locale: "en-US" };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
}

interface I18n {
  lang: Lang;
  locale: string;
  deviceLocales: readonly string[];
  override: Lang | null;
  setOverride: (lang: Lang | null) => void;
  t: (key: MessageKey, values?: Values) => string;
  currency: string;
  currencyChoice: string | null;
  setCurrency: (currency: string | null) => void;
  rates: RateTable;
  setRates: (rates: RateTable) => void;
  money: (units: number, signed?: boolean) => string;
}

const Ctx = createContext<I18n | null>(null);

/** Parsed messages, shared by every render: catalogs never change at run time. */
const CACHE = new Map<string, IntlMessageFormat>();

function format(
  lang: Lang,
  locale: string,
  key: MessageKey,
  values?: Values,
): string {
  const id = `${locale}:${key}`;
  let fmt = CACHE.get(id);
  if (!fmt) {
    fmt = new IntlMessageFormat(CATALOGS[lang][key], locale);
    CACHE.set(id, fmt);
  }
  return String(fmt.format(values));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [device, setDevice] = useState(fromDevice);
  const [deviceLocales, setDeviceLocales] = useState<readonly string[]>(
    () => navigator.languages,
  );
  const [override, setOverrideState] = useState<Lang | null>(
    () => read("md-lang") as Lang | null,
  );
  const [currencyChoice, setCurrencyChoice] = useState<string | null>(() =>
    read("md-currency"),
  );
  const [rates, setRates] = useState(DEMO_RATES);

  // Follow the device live: a change in system or browser language reaches the page at once.
  useEffect(() => {
    const onChange = () => {
      setDevice(fromDevice());
      setDeviceLocales(navigator.languages);
    };
    window.addEventListener("languagechange", onChange);
    return () => window.removeEventListener("languagechange", onChange);
  }, []);

  const lang = override ?? device.lang;
  const locale = override
    ? override === "ko"
      ? "ko-KR"
      : "en-US"
    : device.locale;
  const currency = currencyChoice ?? currencyForRegion(locale);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = useCallback(
    (key: MessageKey, values?: Values) => format(lang, locale, key, values),
    [lang, locale],
  );

  const value = useMemo<I18n>(
    () => ({
      lang,
      locale,
      deviceLocales,
      override,
      setOverride: (l) => {
        write("md-lang", l);
        setOverrideState(l);
      },
      t,
      currency,
      currencyChoice,
      setCurrency: (c) => {
        write("md-currency", c);
        setCurrencyChoice(c);
      },
      rates,
      setRates,
      money: (units, signed) =>
        formatMoney(units, locale, currency, rates, signed),
    }),
    [lang, locale, deviceLocales, override, t, currency, currencyChoice, rates],
  );
  return <Ctx value={value}>{children}</Ctx>;
}

export function useI18n(): I18n {
  const ctx = use(Ctx);
  if (!ctx) throw new Error("useI18n outside I18nProvider");
  return ctx;
}
