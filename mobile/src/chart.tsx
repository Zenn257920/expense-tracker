import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from "react-native-svg";
import { formatCompactAmount, formatDate, formatMoney } from "../../src/lib/format";
import { getYangonDateString } from "../../src/lib/yangon-date";
import type { DashboardSummary } from "../../src/types/dashboard";
import { chartCeiling, selectTrend } from "./chart-model";
import { Card, Chips, Glyph, Heading, IconButton, c, s } from "./ui";

export function CashFlow({summary}:{summary:DashboardSummary}) {
  const [period,setPeriod]=useState<"month"|"six">("month");
  const [picked,setPicked]=useState<number>();
  const [width,setWidth]=useState(304);
  const chart=selectTrend(period,summary.dailyTrend??[],summary.monthlyTrend??[],getYangonDateString());
  const selected=chart[Math.min(picked??chart.length-1,chart.length-1)];
  const index=Math.max(0,chart.indexOf(selected));
  const hasData=chart.some(x=>x.income>0||x.expenses>0);
  const max=chartCeiling(chart);
  const left=43, right=width-12, top=13, bottom=142;
  const x=(i:number)=>chart.length<=1?(left+right)/2:left+i*(right-left)/(chart.length-1);
  const y=(n:number)=>bottom-(bottom-top)*n/max;
  const line=(key:"income"|"expenses")=>chart.map((p,i)=>`${i===0?"M":"L"}${x(i)},${y(p[key])}`).join(" ");
  const shape=(key:"income"|"expenses")=>`${line(key)} L${x(chart.length-1)},${bottom} L${x(0)},${bottom} Z`;
  const ticks=new Set(chart.map((_,i)=>i).filter(i=>i===0||i===chart.length-1||(chart.length>6&&i%Math.ceil(chart.length/4)===0&&i<chart.length-3)));
  if(chart.length<=6)chart.forEach((_,i)=>ticks.add(i));
  return <Card>
    <View style={s.row}><Glyph name="chart" tone="blue"/><Heading title={period==="month"?"Daily Income vs. Expenses":"Income vs. Expenses"} detail={period==="month"?"Daily cash flow for this month, in MMK.":"Monthly cash flow over the last six months."}/></View>
    <Chips options={[{key:"month",label:"Current Month"},{key:"six",label:"Last 6 Months"}]} value={period} onChange={p=>{setPeriod(p);setPicked(undefined);}}/>
    {hasData ? <>
      <View style={s.wrap}>
        {([["Income",c.green],["Expenses",c.red]] as const).map(([text,color])=><View key={text} style={s.row}><View style={{width:8,height:8,borderRadius:4,backgroundColor:color}}/><Text style={s.small}>{text}</Text></View>)}
      </View>
      <Pressable accessible={false} onLayout={e=>setWidth(Math.max(200,e.nativeEvent.layout.width))}
        onPress={e=>{const localX=e.nativeEvent.locationX;setPicked(chart.length<=1?0:Math.max(0,Math.min(chart.length-1,Math.round((localX-left)*(chart.length-1)/(right-left)))));}}>
        <View pointerEvents="none">
          <Svg width="100%" height={166} viewBox={`0 0 ${width} 166`} accessible={false}>
            <Defs>
              <LinearGradient id="income-fill" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor={c.green} stopOpacity={.25}/><Stop offset="1" stopColor={c.green} stopOpacity={.02}/></LinearGradient>
              <LinearGradient id="expense-fill" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor={c.red} stopOpacity={.23}/><Stop offset="1" stopColor={c.red} stopOpacity={.02}/></LinearGradient>
            </Defs>
            {[0,.25,.5,.75,1].map(v=><G key={v}>
              <Line x1={left} x2={right} y1={y(max*v)} y2={y(max*v)} stroke={c.line} strokeWidth={1} strokeDasharray="3 3"/>
              <SvgText x={left-6} y={y(max*v)+4} fill={c.muted} fontSize={10} textAnchor="end">{formatCompactAmount(max*v)}</SvgText>
            </G>)}
            {([...ticks].sort((a,b)=>a-b)).map(i=><SvgText key={i} x={x(i)} y={160} fill={c.muted} fontSize={10} textAnchor={i>0 && i===chart.length-1?"end":i===0&&chart.length>1?"start":"middle"}>{chart[i].label}</SvgText>)}
            <Path d={shape("income")} fill="url(#income-fill)"/><Path d={shape("expenses")} fill="url(#expense-fill)"/>
            <Path stroke={c.green} strokeWidth={2} strokeLinejoin="round" d={line("income")} fill="none"/>
            <Path stroke={c.red} strokeWidth={2} strokeLinejoin="round" d={line("expenses")} fill="none"/>
            {selected&&<><Line x1={x(index)} x2={x(index)} y1={top} y2={bottom} stroke={c.subtle} strokeWidth={1}/>
              <Circle cx={x(index)} cy={y(selected.income)} r={3.5} fill={c.green}/><Circle cx={x(index)} cy={y(selected.expenses)} r={3.5} fill={c.red}/></>}
          </Svg>
        </View>
      </Pressable>
      {selected&&<View style={[s.between,{backgroundColor:c.bg,borderRadius:9,padding:7}]}>
        <IconButton icon="back" label="Previous chart point" disabled={index<=0} onPress={()=>setPicked(index-1)}/>
        <View style={{flex:1,gap:2}} accessibilityLiveRegion="polite"><Text style={s.body}>{period==="month"?formatDate(selected.detail):selected.detail}</Text>
          <Text style={{...s.small,color:c.green}}>Income {formatMoney(selected.income)}</Text>
          <Text style={{...s.small,color:c.red}}>Expenses {formatMoney(selected.expenses)}</Text>
        </View>
        <IconButton icon="chevron" label="Next chart point" disabled={index>=chart.length-1} onPress={()=>setPicked(index+1)}/>
      </View>}
    </>:<View style={{height:116,alignItems:"center",justifyContent:"center"}}><Text style={s.muted}>{period==="month"?"No data yet this month":"No transactions in the last 6 months"}</Text></View>}
  </Card>;
}
