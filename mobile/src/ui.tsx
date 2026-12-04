import { useState, type PropsWithChildren, type ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

export const c = {
  bg:"#0A0A0B", white:"#FAFAFA", ink:"#FAFAFA", surface:"#171718", raised:"#1F2022", pale:"#242529",
  muted:"#A4A4AB", subtle:"#777780", line:"#303033", accent:"#62A9FA", onAccent:"#081827", blueWash:"#13253B",
  green:"#49D8AD", greenWash:"#142D27", red:"#FB7790", tint:"#371B23", yellow:"#F0BF74",
};

const icons = {
  wallet:"M4 7.5V6a2 2 0 0 1 2-2h13v4 M4 8h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8z M21 12h-5a2 2 0 0 0 0 4h5 M16 14h.1",
  dashboard:"M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z",
  arrows:"M3 7h17m-4-4 4 4-4 4 M21 17H4m4-4-4 4 4 4",
  tag:"M3 4h8l10 10-7 7L3 10V4z M7.5 8h.1",
  settings:"M10 3h4l.6 2.4 2 .9 2.2-1.2 2.1 3.5-1.7 1.8v2.3l1.7 1.8-2.1 3.6-2.2-1.2-2 .9L14 21h-4l-.6-2.4-2-.9-2.2 1.2L3 15.3l1.8-1.8v-2.3L3 9.4l2.2-3.5 2.2 1.2 2-.9L10 3z M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6",
  loan:"M4 7h16v12H4z M2 7l10-4 10 4 M8 10v6m4-6v6m4-6v6 M2 21h20",
  plus:"M12 5v14M5 12h14", close:"m6 6 12 12M18 6 6 18", menu:"M4 5h16v14H4z M9 5v14",
  arrowUp:"M6 18 18 6M8 6h10v10", arrowDown:"M18 6 6 18M16 18H6V8",
  chevron:"m9 5 7 7-7 7", back:"m15 5-7 7 7 7", down:"m5 9 7 7 7-7",
  search:"M15.5 15.5 21 21m-3-10a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
  filter:"M4 7h16M4 17h16 M9 4v6m6 4v6",
  calendar:"M4 5h16v16H4z M8 3v4m8-4v4M4 10h16",
  edit:"M12 20H4v-5L15.5 3.5l5 5L9 20 M13 6l5 5",
  trash:"M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5m4-5v5",
  download:"M12 3v12m-4-4 4 4 4-4 M5 16v4h14v-4",
  more:"M5 12h.1m6.9 0h.1m6.9 0h.1",
  mic:"M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M6 10v1a6 6 0 0 0 12 0v-1 m-6 7v4m-3 0h6",
  chart:"M3 4v16h18 M6 15l5-4 4 2 5-7",
  eye:"M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  eyeOff:"m3 3 18 18 M10 6.2c.65-.13 1.3-.2 2-.2 6.5 0 10 6 10 6s-1.6 2.8-4.8 4.6M6.2 7.7C3.4 9.4 2 12 2 12s3.5 6 10 6c.9 0 1.7-.12 2.5-.32",
  logout:"M10 4H4v16h6 M10 12h11m-4-4 4 4-4 4",
  user:"M20 21a8 8 0 0 0-16 0 M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8",
  lock:"M5 10h14v10H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v2",
  check:"m5 12 4 4L19 6", warning:"M12 3 2 20h20L12 3z M12 9v4m0 3h.1", mail:"M3 5h18v14H3z M3 7l9 6 9-6",
} satisfies Record<string,string>;
export type IconName = keyof typeof icons;
export function Icon({ name, size=20, color=c.ink }: {name:IconName; size?:number; color?:string}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}><Path d={icons[name]} fill="none" stroke={color} strokeWidth={name==="more"?2.9:1.7} strokeLinecap="round" strokeLinejoin="round"/></Svg>;
}

export const s = StyleSheet.create({
  safe:{flex:1,backgroundColor:c.bg},
  page:{gap:16,padding:16,paddingBottom:32,maxWidth:650,width:"100%",alignSelf:"center"},
  top:{height:56,paddingHorizontal:12,flexDirection:"row",alignItems:"center",gap:12,borderBottomWidth:1,borderBottomColor:c.line,backgroundColor:c.bg},
  title:{color:c.ink,fontSize:27,fontWeight:"700",letterSpacing:-.6},
  h:{color:c.ink,fontSize:17,fontWeight:"600",letterSpacing:-.15},
  body:{color:c.ink,fontSize:14,lineHeight:21},
  muted:{color:c.muted,fontSize:13,lineHeight:19},
  small:{color:c.muted,fontSize:11,lineHeight:17},
  brand:{color:c.accent,fontSize:14,fontWeight:"700"},
  card:{padding:16,gap:12,backgroundColor:c.surface,borderColor:c.line,borderWidth:1,borderRadius:14},
  hero:{padding:18,gap:9,backgroundColor:c.surface,borderRadius:14,borderColor:c.line,borderWidth:1},
  heroLabel:{color:c.muted,fontSize:13,fontWeight:"600"},
  heroValue:{color:c.white,fontSize:31,fontWeight:"700",letterSpacing:-.7,fontVariant:["tabular-nums"]},
  row:{flexDirection:"row",alignItems:"center",gap:9},
  between:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
  wrap:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:8},
  block:{gap:6},
  divider:{height:StyleSheet.hairlineWidth,backgroundColor:c.line},
  btn:{minHeight:44,flexShrink:0,flexDirection:"row",gap:7,alignItems:"center",justifyContent:"center",backgroundColor:c.accent,paddingHorizontal:13,paddingVertical:8,borderRadius:9},
  btnSecondary:{backgroundColor:c.raised,borderColor:c.line,borderWidth:1},
  btnDanger:{backgroundColor:c.tint},
  btnGhost:{backgroundColor:"transparent"},
  fieldBox:{minHeight:48,flexDirection:"row",alignItems:"center",paddingHorizontal:12,borderColor:c.line,borderWidth:1,borderRadius:9,backgroundColor:c.bg,gap:8},
  input:{flex:1,minHeight:44,color:c.ink,paddingVertical:9,paddingHorizontal:0,fontSize:15},
  selected:{backgroundColor:c.raised,paddingVertical:9,paddingHorizontal:11,borderRadius:7,justifyContent:"center",minHeight:40},
  unselected:{backgroundColor:"transparent",paddingVertical:9,paddingHorizontal:11,borderRadius:7,justifyContent:"center",minHeight:40},
  segmented:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",padding:3,gap:2,alignSelf:"flex-start",borderRadius:10,backgroundColor:c.bg,borderWidth:1,borderColor:c.line},
  nav:{flexDirection:"row",alignItems:"center",borderTopWidth:1,borderColor:c.line,backgroundColor:c.bg,paddingHorizontal:4,paddingTop:3, minHeight:61},
  navItem:{flex:1,alignItems:"center",justifyContent:"center",minHeight:54,gap:4},
  navLabel:{fontSize:10,fontWeight:"600",color:c.muted},
  error:{backgroundColor:c.tint,padding:12,borderRadius:9,color:c.red,lineHeight:20},
  modal:{flex:1,backgroundColor:c.bg},
});

export function Button({ label, onPress, busy, disabled, tone="primary", icon, style }: {label:string; onPress:()=>void; busy?:boolean; disabled?:boolean; tone?:"primary"|"secondary"|"danger"|"ghost";icon?:IconName;style?:StyleProp<ViewStyle>}) {
  const color=tone==="primary"?c.onAccent:tone==="danger"?c.red:tone==="ghost"?c.accent:c.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:!!busy||!!disabled,busy:!!busy}} disabled={busy||disabled} onPress={onPress}
    style={({pressed})=>[s.btn,tone==="secondary"&&s.btnSecondary,tone==="danger"&&s.btnDanger,tone==="ghost"&&s.btnGhost,style,{opacity:pressed||busy||disabled?0.58:1}]}>
    {busy ? <ActivityIndicator color={color}/> : <>{icon&&<Icon name={icon} size={17} color={color}/>}<Text style={{color,fontSize:13,fontWeight:"700",textAlign:"center"}}>{label}</Text></>}
  </Pressable>;
}
export function IconButton({icon,label,onPress,tone="default",size=42,disabled=false}:{icon:IconName;label:string;onPress:()=>void;tone?:"default"|"primary"|"danger"|"ghost";size?:number;disabled?:boolean}) {
  const color=tone==="primary"?c.onAccent:tone==="danger"?c.red:c.muted;
  return <Pressable accessibilityLabel={label} accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
    hitSlop={4} style={({pressed})=>({width:size,height:size,alignItems:"center",justifyContent:"center",
    borderRadius:tone==="primary"?size/2:9,borderWidth:tone==="default"?1:0,borderColor:c.line,
    backgroundColor:tone==="primary"?c.accent:tone==="ghost"?"transparent":tone==="danger"?c.tint:c.raised,opacity:pressed||disabled?0.6:1})}>
    <Icon name={icon} size={tone==="primary"?24:19} color={color}/>
  </Pressable>;
}
export function Field({ label, icon, hint, error, trailing, onFocus, onBlur, style, ...props }:TextInputProps&{label:string;icon?:IconName;hint?:string;error?:string;trailing?:ReactNode}) {
  const [focus,setFocus]=useState(false);
  return <View style={s.block}>
    {label!==""&&<Text style={{...s.muted,color:c.ink,fontWeight:"600"}}>{label}</Text>}
    <View style={[s.fieldBox,{borderColor:error?c.red:focus?c.accent:c.line}]}>{icon&&<Icon name={icon} size={18} color={c.muted}/>}
      <TextInput {...props} accessibilityLabel={props.accessibilityLabel||label} placeholderTextColor={c.subtle} selectionColor={c.accent}
        onFocus={e=>{setFocus(true);onFocus?.(e);}} onBlur={e=>{setFocus(false);onBlur?.(e);}}
        style={[s.input,style]}/>{trailing}</View>
    {!!error&&<Text accessibilityLiveRegion="polite" style={{...s.small,color:c.red}}>{error}</Text>}
    {!error&&!!hint&&<Text style={s.small}>{hint}</Text>}
  </View>;
}
export function Chips<T extends string>({options,value,onChange,loose=false}:{options:readonly {key:T;label:string}[];value:T;onChange:(v:T)=>void;loose?:boolean}) {
  return <View style={loose?s.wrap:s.segmented}>{options.map(({key,label})=><Pressable key={key} accessibilityRole={loose?"button":"tab"} accessibilityState={{selected:key===value}} onPress={()=>onChange(key)}
    style={[key===value?s.selected:s.unselected,loose&&{borderWidth:1,borderColor:key===value?c.accent:c.line,backgroundColor:key===value?c.blueWash:c.bg}]}>
    <Text style={{color:key===value?c.accent:c.muted,fontWeight:"600",fontSize:13}}>{label}</Text>
  </Pressable>)}</View>;
}
export function Message({text}:{text:string}) {return text?<Text accessibilityLiveRegion="polite" style={s.error}>{text}</Text>:null;}
export function Card({children,style}:PropsWithChildren<{style?:StyleProp<ViewStyle>}>) {return <View style={[s.card,style]}>{children}</View>;}
export function Badge({label,tone="neutral"}:{label:string;tone?:"neutral"|"green"|"red"|"blue"|"yellow"}) {
  const fg=tone==="green"?c.green:tone==="red"?c.red:tone==="blue"?c.accent:tone==="yellow"?c.yellow:c.muted;
  const bg=tone==="green"?c.greenWash:tone==="red"?c.tint:tone==="blue"?c.blueWash:c.raised;
  return <View style={{alignSelf:"flex-start",backgroundColor:bg,paddingHorizontal:9,paddingVertical:4,borderRadius:7}}><Text style={{color:fg,fontSize:11,lineHeight:15,fontWeight:"600"}}>{label}</Text></View>;
}
export function Glyph({name,tone="neutral"}:{name:IconName;tone?:"neutral"|"green"|"red"|"blue"}) {
  return <View style={{width:36,height:36,alignItems:"center",justifyContent:"center",borderRadius:9,backgroundColor:tone==="green"?c.greenWash:tone==="red"?c.tint:tone==="blue"?c.blueWash:c.raised}}>
    <Icon name={name} size={18} color={tone==="green"?c.green:tone==="red"?c.red:tone==="blue"?c.accent:c.muted}/>
  </View>;
}
export function Heading({title,detail}:{title:string;detail?:string}) {
  return <View style={{flex:1,gap:4}}><Text accessibilityRole="header" style={s.h}>{title}</Text>{!!detail&&<Text style={s.muted}>{detail}</Text>}</View>;
}
export function Sheet({title,subtitle,children,close}:PropsWithChildren<{title:string;subtitle?:string;close:()=>void}>) {
  return <Modal visible animationType="slide" onRequestClose={close} statusBarTranslucent>
    <SafeAreaView style={s.modal}>
      <View style={s.top}><IconButton icon="close" label="Close" tone="ghost" onPress={close}/><Text accessibilityRole="header" style={s.h}>{title}</Text></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
        {!!subtitle&&<Text style={s.muted}>{subtitle}</Text>}{children}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
