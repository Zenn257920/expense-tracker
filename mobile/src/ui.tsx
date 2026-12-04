import type { PropsWithChildren } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
export const c = { bg: "#F4F7F2", white: "#FFFFFF", pale: "#E5F2E9", ink: "#18382E", muted: "#52685F", line: "#D6E2D9", accent: "#165646", red: "#A3333F", tint: "#FFF0F1", light: "#AEC7B3" };
export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg },
  page: { gap: 14, padding: 18, paddingBottom: 32 },
  top: { paddingHorizontal: 18, marginTop: 8, marginBottom: 8 },
  title: { color: c.ink, fontSize: 28, fontWeight: "800", letterSpacing: -0.6 },
  h: { color: c.ink, fontSize: 18, fontWeight: "700" },
  body: { color: c.ink, fontSize: 15, lineHeight: 21 },
  muted: { color: c.muted, fontSize: 13, lineHeight: 19 },
  brand: { color: c.accent, letterSpacing: 1.8, fontSize: 11, fontWeight: "800" },
  card: { padding: 15, gap: 9, backgroundColor: c.white, borderColor: c.line, borderWidth: 1, borderRadius: 18 },
  hero: { padding: 20, gap: 6, backgroundColor: c.accent, borderRadius: 22 },
  heroLabel: { color: "#D9F5E0", fontSize: 14, fontWeight: "700" },
  heroValue: { color: c.white, fontSize: 27, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  block: { gap: 6 },
  btn: { minHeight: 46, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: c.accent, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  btnSecondary: { backgroundColor: c.pale },
  btnDanger: { backgroundColor: c.tint },
  input: { color: c.ink, backgroundColor: c.white, borderColor: c.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, minHeight: 48, fontSize: 16 },
  selected: { backgroundColor: c.accent, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 12 },
  unselected: { backgroundColor: c.pale, paddingVertical: 9, paddingHorizontal: 11, borderRadius: 12 },
  nav: { flexDirection: "row", borderTopWidth: 1, borderColor: c.line, backgroundColor: c.white, paddingHorizontal: 5, paddingTop: 4 },
  error: { backgroundColor: c.tint, padding: 12, borderRadius: 12, color: c.red, lineHeight: 20 },
  modal: { flex: 1, backgroundColor: c.bg },
});

export function Button({ label, onPress, busy, tone = "primary" }: { label: string; onPress: () => void; busy?: boolean; tone?: "primary"|"secondary"|"danger" }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy }} disabled={busy} onPress={onPress}
    style={({pressed}) => [s.btn, tone === "secondary" && s.btnSecondary, tone === "danger" && s.btnDanger, { opacity: pressed || busy ? .58 : 1 }]}>
    {busy ? <ActivityIndicator color={tone === "primary" ? c.white : c.accent} /> :
      <Text style={{ color: tone === "primary" ? c.white : tone === "danger" ? c.red : c.accent, fontWeight: "700" }}>{label}</Text>}
  </Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={s.block}><Text style={s.muted}>{label}</Text><TextInput {...props} accessibilityLabel={label} placeholderTextColor="#708679" style={s.input} /></View>;
}
export function Chips<T extends string>({ options, value, onChange }: { options: {key:T; label:string}[]; value:T; onChange:(v:T)=>void }) {
  return <View style={s.wrap}>{options.map(({key,label}) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === value }}
    onPress={() => onChange(key)} style={key === value ? s.selected : s.unselected}><Text style={{ color: key === value ? c.white : c.ink, fontWeight: "700" }}>{label}</Text></Pressable>)}</View>;
}
export function Message({ text }: { text: string }) { return text ? <Text accessibilityLiveRegion="polite" style={s.error}>{text}</Text> : null; }
export function Card({ children }: PropsWithChildren) { return <View style={s.card}>{children}</View>; }
export function Sheet({ title, children, close }: PropsWithChildren<{ title: string; close: () => void }>) {
  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.modal}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
        <View style={s.between}><Text style={s.h}>{title}</Text><Button label="Close" tone="secondary" onPress={close} /></View>
        {children}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
