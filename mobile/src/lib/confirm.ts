import { Alert } from "react-native";
export const confirm = (title: string, onYes: () => void) =>
  Alert.alert(title, "This cannot be undone.", [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: onYes }]);
