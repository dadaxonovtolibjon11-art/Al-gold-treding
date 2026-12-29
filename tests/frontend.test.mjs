import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

test("all inline dashboard JavaScript parses", () => {
  assert.ok(scripts.length > 0, "inline app script exists");
  for (const source of scripts) new vm.Script(source);
});

test("timeframe buttons have direct click handlers for all supported periods", () => {
  for (const [period, label] of [["1","M1"],["5","M5"],["15","M15"],["30","M30"],["60","H1"],["240","H4"],["D","D1"]]) {
    assert.match(html, new RegExp('data-interval="' + period + '"[^>]*onclick="return window\.AL_GOLD_SET_TIMEFRAME'));
    assert.ok(html.includes(">" + label + "<"), label + " button exists");
  }
});

test("timeframe handler updates TradingView iframe source and selected state", () => {
  assert.match(html, /window\.AL_GOLD_SET_TIMEFRAME=function/);
  assert.match(html, /frame\.src=url/);
  assert.match(html, /setAttribute\("aria-pressed"/);
  assert.match(html, /chartIntervals=\{[\s\S]*?"D":"1D"/);
});

test("worker URL cleanup regex is valid and strips trailing slashes", () => {
  assert.ok(html.includes(".replace(/\\/+$/, \"\")"));
  assert.ok(!html.includes(".replace(/\\\\/+$/, \"\")"));
});

test("visible dashboard action buttons have explicit handlers", () => {
  for (const id of ["refreshSymbols","allOn","allOff","checkAI","runAI","demoMode","realMode","saveWorker","checkWorker","saveAccount","testAccount","buyBtn","sellBtn"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /\$\("refreshSymbols"\)\.onclick=refreshSymbols/);
  assert.match(html, /\$\("allOn"\)\.onclick=/);
  assert.match(html, /\$\("allOff"\)\.onclick=/);
  assert.match(html, /\$\("checkAI"\)\.onclick=async/);
  assert.match(html, /\$\("runAI"\)\.onclick=async/);
});

test("MT5 bridge test button performs a real health request", () => {
  assert.match(html, /\$\("testAccount"\)\.onclick=async/);
  assert.ok(html.includes('fetch(base+"/health"'));
  assert.match(html, /data\.mt5_bridge_connected/);
});

test("modal buttons are not wired twice with inline handlers", () => {
  assert.match(html, /id="openBrokerPanel"/);
  assert.match(html, /id="closeBrokerPanel"/);
  assert.doesNotMatch(html, /id="openBrokerPanel" onclick=/);
  assert.doesNotMatch(html, /id="closeBrokerPanel" onclick=/);
});
