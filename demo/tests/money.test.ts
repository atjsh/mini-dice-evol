import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  convert,
  currencyForRegion,
  DEMO_RATES,
  formatMoney,
} from "../src/i18n/money.ts";

describe("display currency", () => {
  it("converts units through USD and rounds to the currency's minor unit", () => {
    assert.equal(convert(10_000, "USD", DEMO_RATES), 10);
    assert.equal(convert(10_000, "KRW", DEMO_RATES), 13_800);
    assert.equal(convert(1, "USD", DEMO_RATES), 0);
    assert.equal(convert(7, "USD", DEMO_RATES), 0.01);
    assert.equal(convert(1_234, "EUR", DEMO_RATES), 1.15);
  });

  it("formats in the locale's style", () => {
    assert.equal(formatMoney(10_000, "en-US", "USD", DEMO_RATES), "$10.00");
    assert.equal(formatMoney(10_000, "ko-KR", "KRW", DEMO_RATES), "₩13,800");
    assert.equal(
      formatMoney(-5_000, "en-US", "USD", DEMO_RATES, true),
      "-$5.00",
    );
  });

  it("follows the region when the player has not chosen", () => {
    assert.equal(currencyForRegion("ko-KR"), "KRW");
    assert.equal(currencyForRegion("ko"), "KRW");
    assert.equal(currencyForRegion("en-US"), "USD");
    assert.equal(currencyForRegion("en-GB"), "GBP");
    assert.equal(currencyForRegion("de-DE"), "EUR");
  });
});
