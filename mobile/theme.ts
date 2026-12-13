import { useColorScheme } from "react-native";

const light = {
  page: "#f5f2fb", surface: "#ffffff", subtle: "#f2ecfa", input: "#ffffff",
  text: "#291d3c", muted: "#665a76", placeholder: "#716580", border: "#dfd4eb",
  accent: "#6843ad", selected: "#eee4ff", danger: "#963535", dangerBg: "#ffeded",
  warning: "#805020", warningBg: "#fff2e5", success: "#226744", successBg: "#e3f5eb",
  header: "#f8f4ff", headerText: "#332145",
};
const dark: typeof light = {
  page: "#17121e", surface: "#261e30", subtle: "#30263d", input: "#211a2a",
  text: "#f5eefb", muted: "#c7b9d2", placeholder: "#b3a4bf", border: "#504359",
  accent: "#d2adff", selected: "#423054", danger: "#ffb7bd", dangerBg: "#49262e",
  warning: "#ffce91", warningBg: "#403021", success: "#94dfb8", successBg: "#213c31",
  header: "#17132e", headerText: "#eadbff",
};

export function usePalette() {
  return useColorScheme() === "dark" ? dark : light;
}

export function createThemedStyles<T>(create: (colors: typeof light) => T) {
  const lightStyles = create(light);
  const darkStyles = create(dark);
  return function useStyles() {
    return useColorScheme() === "dark" ? darkStyles : lightStyles;
  };
}
