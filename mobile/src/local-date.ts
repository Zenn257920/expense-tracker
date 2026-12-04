import { getYangonParts, toDateString } from "../../src/lib/yangon-date.ts";

/** Use individual calendar fields so locale formatting cannot reorder an API date. */
export function yangonToday(now=new Date()) {
  const {year,month,day}=getYangonParts(now);
  return toDateString(year,month,day);
}
