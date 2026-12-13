import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";
import { usePalette } from "../theme";

export default function Layout() {
  const dark = useColorScheme() === "dark";
  const palette = usePalette();
  return (
    <ThemeProvider value={dark ? DarkTheme : DefaultTheme}>
      <StatusBar style={dark ? "light" : "dark"} backgroundColor={palette.header} />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: palette.header },
        headerTintColor: palette.headerText,
        contentStyle: { backgroundColor: palette.page },
        title: "Preparation Command",
      }} />
    </ThemeProvider>
  );
}
