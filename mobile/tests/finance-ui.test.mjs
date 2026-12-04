import test from "node:test";
import assert from "node:assert/strict";
import { categoryPercent, chartCeiling, selectTrend } from "../src/chart-model.ts";
import { transactionCsv } from "../src/csv.ts";
import { toDateString } from "../../src/lib/yangon-date.ts";
import { yangonToday } from "../src/local-date.ts";

test("chart excludes future days and can switch to the same backend monthly series",()=>{
  const daily=[{date:"2026-12-04",income:"42",expenses:"9"},{date:"2026-12-05",income:"0",expenses:"0"}];
  const monthly=[{month:"Dec 2026",income:"42",expenses:"9"}];
  assert.deepEqual(selectTrend("month",daily,monthly,"2026-12-04"),[{label:"04",detail:"2026-12-04",income:42,expenses:9}]);
  assert.deepEqual(selectTrend("six",daily,monthly,"2026-12-04"),[{label:"Dec",detail:"Dec 2026",income:42,expenses:9}]);
});
test("chart and category progress remain bounded for empty or unusually large figures",()=>{
  assert.equal(chartCeiling([]),1);
  assert.equal(chartCeiling([{label:"31",detail:"",income:1400000,expenses:9000}]),2000000);
  assert.equal(categoryPercent(3,8),38);
  assert.equal(categoryPercent(2,0),0);
});
test("native calendar serializes calendar days without shifting to local timezone",()=>{
  assert.equal(toDateString(2028,1,29),"2028-02-29");
  assert.equal(toDateString(2026,11,4),"2026-12-04");
  assert.equal(yangonToday(new Date("2026-12-03T17:45:00Z")),"2026-12-04");
});
test("CSV keeps Myanmar text and neutralizes a transaction's formula-like description",()=>{
  const csv=transactionCsv([{transactionDate:"2026-12-04",description:"=HYPERLINK(\"test\")",categoryName:"အစားအသောက်",type:"expense",amount:"10.50"}]);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.includes("\"'=HYPERLINK(\"\"test\"\")\""));
  assert.ok(csv.includes("\"အစားအသောက်\""));
  assert.ok(csv.endsWith("\"10.50\"\r\n"));
});
