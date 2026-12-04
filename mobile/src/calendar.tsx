import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { formatDate } from "../../src/lib/format";
import { isValidDate } from "../../src/lib/validation";
import { toDateString } from "../../src/lib/yangon-date";
import { yangonToday } from "./local-date";
import { Button, Icon, IconButton, c, s } from "./ui";

const dateParts = (x:string) => x.split("-").map(Number);
const monthName = new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
export function DateField({label,value,onChange,clearable=false}:{label:string;value:string;onChange:(x:string)=>void;clearable?:boolean}) {
  const today=yangonToday();
  const [open,setOpen]=useState(false);
  const [yearMonth,setYearMonth]=useState(()=>dateParts(isValidDate(value)?value:today).slice(0,2));
  const [year,month]=yearMonth;
  const first=new Date(Date.UTC(year,month-1,1));
  const offset=first.getUTCDay();
  const days=new Date(Date.UTC(year,month,0)).getUTCDate();
  const cells=Array.from({length:Math.ceil((days+offset)/7)*7},(_,i)=>i-offset+1);
  function move(delta:number) {const date=new Date(Date.UTC(year,month-1+delta,1));setYearMonth([date.getUTCFullYear(),date.getUTCMonth()+1]);}
  return <View style={s.block}>
    <Text style={{...s.muted,color:c.ink,fontWeight:"600"}}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value?formatDate(value):"not selected"}`} accessibilityState={{expanded:open}}
      onPress={()=>{if(!open)setYearMonth(dateParts(value||today).slice(0,2));setOpen(!open);}} style={s.fieldBox}>
      <Icon name="calendar" size={18} color={c.muted}/><Text style={{...s.body,flex:1,color:value?c.ink:c.subtle}}>{value?formatDate(value):"Choose date"}</Text><Icon name={open?"close":"down"} size={16} color={c.muted}/>
    </Pressable>
    {open&&<View style={{backgroundColor:c.raised,padding:8,borderRadius:10,borderColor:c.line,borderWidth:1,gap:6}}>
      <View style={s.between}><IconButton icon="back" tone="ghost" label="Previous month" onPress={()=>move(-1)}/><Text style={s.h}>{monthName.format(first)}</Text><IconButton icon="chevron" tone="ghost" label="Next month" onPress={()=>move(1)}/></View>
      <View style={{flexDirection:"row"}}>{["Su","Mo","Tu","We","Th","Fr","Sa"].map(d=><Text key={d} style={{...s.small,width:"14.2857%",textAlign:"center"}}>{d}</Text>)}</View>
      <View style={{flexDirection:"row",flexWrap:"wrap"}}>
        {cells.map(d=>{
          if(d<1||d>days)return <View key={d} style={{width:"14.2857%",height:44}}/>;
          const date=toDateString(year,month-1,d),active=date===value;
          return <Pressable key={d} accessibilityRole="button" accessibilityLabel={formatDate(date)} accessibilityState={{selected:active}}
            onPress={()=>{onChange(date);setOpen(false);}} style={{width:"14.2857%",height:44,alignItems:"center",justifyContent:"center",borderRadius:8,backgroundColor:active?c.accent:"transparent"}}>
            <Text style={{color:active?c.onAccent:date===today?c.accent:c.ink,fontWeight:active||date===today?"700":"400"}}>{d}</Text>
          </Pressable>;
        })}
      </View>
      <View style={s.wrap}><Button label="Today" tone="ghost" onPress={()=>{onChange(today);setOpen(false);}}/>{clearable&&<Button label="Clear" tone="ghost" onPress={()=>{onChange("");setOpen(false);}}/>}</View>
    </View>}
  </View>;
}
