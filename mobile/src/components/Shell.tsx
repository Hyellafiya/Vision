import { router, usePathname } from "expo-router";
import { createContext, useContext, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";
import { useApi } from "@/lib/useApi";
import { Icon, Mark, type IconName } from "./Icon";
import { Button, IconButton, Input, Item, T } from "./ui";

const NAV: [IconName, string, string][] = [
  ["compass", "Discover", "/discover"], ["research", "Deep Research", "/research"], ["folder", "Spaces", "/spaces"],
  ["book", "Knowledge", "/knowledge"], ["grid", "Studio", "/studio"], ["compare", "Compare", "/compare"],
];
const Drawer = createContext(() => {});

export const newChat = () => router.replace({ pathname: "/", params: { t: String(Date.now()) } });

function Sidebar({ close }: { close: () => void }) {
  const { c, toggle } = useTheme();
  const { email } = useAuth();
  const inset = useSafeAreaInsets();
  const path = usePathname();
  const [filter, setFilter] = useState("");
  const recent = useApi<any[]>(email ? "/conversations" : null);
  const go = (href: any) => { close(); router.push(href); };
  return (
    <View style={{ width: "82%", maxWidth: 320, backgroundColor: c.side, paddingHorizontal: 10, paddingTop: inset.top + 8, paddingBottom: inset.bottom + 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 8 }}><Mark /><T w="800" size={20}>Vision</T></View>
      <Pressable accessibilityRole="button" onPress={() => { close(); newChat(); }}
        style={{ flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 1, borderColor: c.line, backgroundColor: c.panel, borderRadius: 999, padding: 12, marginVertical: 6 }}>
        <Icon name="plus" color={c.ink} /><T w="800">New chat</T>
      </Pressable>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        {NAV.map(([icon, title, href]) => <Item key={href} icon={icon} title={title} selected={path === href} onPress={() => go(href)} />)}
        {email && <View style={{ marginTop: 10, gap: 4 }}>
          <Input placeholder="Search chats" value={filter} onChangeText={setFilter} style={{ borderRadius: 999, paddingVertical: 8 }} />
          <T w="800" size={12} mute style={{ paddingHorizontal: 14, paddingTop: 8 }}>Recent</T>
          {(recent.data ?? []).filter((x) => x.title.toLowerCase().includes(filter.toLowerCase())).slice(0, 12)
            .map((x) => <Item key={x.id} title={x.title} selected={path === `/chat/${x.id}`} onPress={() => go(`/chat/${x.id}`)} />)}
          {!recent.data?.length && <T size={14} mute style={{ paddingHorizontal: 14 }}>No chats yet.</T>}
          <Item title="All history" onPress={() => go("/history")} />
        </View>}
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderColor: c.line, paddingTop: 6 }}>
        <Item icon="sun" title="Theme" onPress={toggle} />
        {email ? <>
          <Item icon="settings" title="Settings" onPress={() => go("/settings")} />
          <Item icon="user" title={email.split("@")[0]} onPress={() => go("/account")} />
          <Item title="Log out" onPress={async () => { close(); await supabase.auth.signOut(); newChat(); }} />
        </> : <Button title="Sign in" onPress={() => go("/login")} />}
      </View>
    </View>
  );
}

export function ShellProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer.Provider value={() => setOpen(true)}>
      {children}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, flexDirection: "row" }}>
          <Sidebar close={() => setOpen(false)} />
          <Pressable accessibilityLabel="Close menu" style={{ flex: 1, backgroundColor: "#0008" }} onPress={() => setOpen(false)} />
        </View>
      </Modal>
    </Drawer.Provider>
  );
}

/** Page frame: menu button, optional title, keyboard handling and safe areas. `dock` stays at the bottom. */
export function Screen({ title, intro, children, dock, scrollRef }: { title?: string; intro?: string; children: ReactNode; dock?: ReactNode; scrollRef?: any }) {
  const { c } = useTheme();
  const inset = useSafeAreaInsets();
  const openDrawer = useContext(Drawer);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: c.bg, paddingTop: inset.top }}>
      <View style={{ paddingHorizontal: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <IconButton name="menu" label="Open menu" onPress={openDrawer} />
        {router.canGoBack() && <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ padding: 10 }}><T size={14} mute>Back</T></Pressable>}
      </View>
      <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 16, paddingTop: 4, gap: 14, width: "100%", maxWidth: 720, alignSelf: "center" }}>
        {title && <T w="800" size={28}>{title}</T>}
        {intro && <T mute>{intro}</T>}
        {children}
      </ScrollView>
      {dock ? <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: inset.bottom + 8, width: "100%", maxWidth: 720, alignSelf: "center" }}>{dock}</View>
        : <View style={{ height: inset.bottom }} />}
    </KeyboardAvoidingView>
  );
}
