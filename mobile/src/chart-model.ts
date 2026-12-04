export type TrendPoint = { label:string; detail:string; income:number; expenses:number };
export function selectTrend(
  period:"month"|"six",
  daily:readonly {date:string; income:string; expenses:string}[],
  monthly:readonly {month:string; income:string; expenses:string}[],
  today:string,
): TrendPoint[] {
  const value=(text:string)=>{const n=Number(text);return Number.isFinite(n)&&n>0?n:0;};
  return period==="month"
    ? daily.filter(item=>item.date<=today).map(item=>({label:item.date.slice(-2),detail:item.date,income:value(item.income),expenses:value(item.expenses)}))
    : monthly.map(item=>({label:item.month.split(" ")[0],detail:item.month,income:value(item.income),expenses:value(item.expenses)}));
}
export function chartCeiling(points:readonly TrendPoint[]):number {
  const max=Math.max(0,...points.flatMap(x=>[x.income,x.expenses]));
  if(!max)return 1;
  const factor=10**Math.floor(Math.log10(max));
  return ([1,2,2.5,5,10].find(n=>n*factor>=max)??10)*factor;
}
export function categoryPercent(value:number,total:number) {return total>0?Math.min(100,Math.max(0,Math.round(value*100/total))):0;}
