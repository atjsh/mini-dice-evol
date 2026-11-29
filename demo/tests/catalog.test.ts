import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { IntlMessageFormat } from "intl-messageformat";

const load = (lang: string) =>
  JSON.parse(
    readFileSync(new URL(`../i18n/${lang}.json`, import.meta.url), "utf8"),
  ) as Record<string, string>;

describe("catalogs (MD-0012)", () => {
  const en = load("en");
  const ko = load("ko");

  it("have the same keys in every locale", () => {
    assert.deepEqual(Object.keys(ko).sort(), Object.keys(en).sort());
  });

  it("parse as ICU MessageFormat and use the same arguments", () => {
    const args = (msg: string) =>
      [...msg.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(en)) {
      new IntlMessageFormat(en[key]!, "en");
      new IntlMessageFormat(ko[key]!, "ko");
      assert.deepEqual(
        [...new Set(args(ko[key]!))],
        [...new Set(args(en[key]!))],
        key,
      );
    }
  });
});
