import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";

const FONTS = { "400": "Manrope_400Regular", "600": "Manrope_600SemiBold", "800": "Manrope_800ExtraBold" };

export function T({ w = "400", size = 15, mute, color, style, ...props }: TextProps & { w?: keyof typeof FONTS; size?: number; mute?: boolean; color?: string }) {
  const { c } = useTheme();
  return <Text {...props} style={[{ fontFamily: FONTS[w], fontSize: size, lineHeight: Math.round(size * 1.5), color: color ?? (mute ? c.mute : c.ink) }, style]} />;
}

export function Card({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const look: StyleProp<ViewStyle> = [{ backgroundColor: c.panel, borderColor: c.line, borderWidth: 1, borderRadius: 22, padding: 16, gap: 6 }, style];
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={look}>{children}</Pressable> : <View style={look}>{children}</View>;
}

export function Button({ title, onPress, disabled, ghost }: { title: string; onPress: () => void; disabled?: boolean; ghost?: boolean }) {
  const { c } = useTheme();
  const label = <T w="800" size={14} color={ghost ? c.ink : "#fff"} style={{ textAlign: "center" }}>{title}</T>;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={{ opacity: disabled ? 0.45 : 1 }}>
      {ghost ? <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 }}>{label}</View>
        : <LinearGradient colors={["#2f62e0", "#7047dd"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11 }}>{label}</LinearGradient>}
    </Pressable>
  );
}

export function Chip({ title, icon, active, disabled, onPress }: { title: string; icon?: IconName; active?: boolean; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8,
        borderColor: active ? c.violet : c.line, backgroundColor: active ? c.tint : "transparent", opacity: disabled ? 0.45 : 1 }}>
      {icon && <Icon name={icon} size={15} color={c.ink} />}
      <T size={14}>{title}</T>
    </Pressable>
  );
}

export function IconButton({ name, label, onPress, disabled }: { name: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6}
      style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1 }}>
      <Icon name={name} />
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  const { c } = useTheme();
  return <TextInput placeholderTextColor={c.mute} accessibilityLabel={props.placeholder} {...props}
    style={[{ borderWidth: 1, borderColor: c.line, backgroundColor: c.bg, color: c.ink, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11,
      fontSize: 16, fontFamily: FONTS["400"], ...(props.multiline ? { minHeight: 80, textAlignVertical: "top" as const } : {}) }, props.style]} />;
}

export function Notice({ error, done }: { error?: string; done?: string }) {
  const { c } = useTheme();
  if (error) return <View style={{ borderWidth: 1, borderColor: c.danger, borderRadius: 16, padding: 12 }}><T size={14} color={c.danger} accessibilityRole="alert">{error}</T></View>;
  return done ? <T size={13} mute>{done}</T> : null;
}

export function State({ loading, error, empty, children }: { loading?: boolean; error?: string; empty?: string | false; children?: ReactNode }) {
  const { c } = useTheme();
  if (loading) return <ActivityIndicator color={c.violet} accessibilityLabel="Loading" />;
  if (error) return <Notice error={error} />;
  if (empty) return <Card><T mute>{empty}</T></Card>;
  return <>{children}</>;
}

/** Bottom sheet used for menus. */
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} style={{ flex: 1, backgroundColor: "#0008" }} />
      <View style={{ maxHeight: "75%", backgroundColor: c.panel, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, paddingBottom: 16 + inset.bottom }}>
        <T w="800" size={17} style={{ marginBottom: 8 }}>{title}</T>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6 }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

export function Item({ title, icon, selected, onPress }: { title: string; icon?: IconName; selected?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: selected ? c.hover : "transparent" }}>
      {icon && <Icon name={icon} color={c.ink} />}
      <T size={15} numberOfLines={1} style={{ flex: 1 }}>{title}</T>
    </Pressable>
  );
}
