import React from "react";
import { Pressable, Text, TextInput, View, StyleSheet } from "react-native";
import type { TextInputProps, ViewStyle } from "react-native";
import { DESIGN_TOKENS } from "@estante/shared";
export const brandColors = DESIGN_TOKENS.colors;
export const brandTypography = DESIGN_TOKENS.typography.families;
export const colors = {
  ink: "#1B2326",
  green: "#70B85C",
  muted: "#6C746B",
  paper: "#FAF0D7",
  border: "#EEDFB9",
  cream: "#EEDFB9",
  turquoise: "#74C2CF",
  yellow: "#F4C44E",
  pink: "#D96B84",
  indigo: "#3B5E82",
};

export const ui = StyleSheet.create({
 page: {
  flex: 1,
  backgroundColor: "transparent",
},
content: {
  padding: 22,
  paddingBottom: 36,
},
card: {
  padding: 18,
  borderRadius: 10,
  borderWidth: 2,
  borderColor: colors.ink,
  backgroundColor: colors.paper,
  marginBottom: 13,
},
  
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: {
    fontSize: 30,
    fontWeight: "500",
    color: colors.ink,
    marginBottom: 10,
    fontFamily: "Playfair Display",
  },
  heading: {
    fontSize: 22,
    fontFamily: "Playfair Display",
    color: colors.ink,
    marginBottom: 14,
  },

label: {
  fontSize: 12,
  fontWeight: "500",
  fontFamily: "Playfair Display",
  color: colors.ink,
  marginTop: 14,
  marginBottom: 7,
},

  eyebrow: {
    fontSize: 9,
    fontFamily: "Courier Prime",
    letterSpacing: 2,
    color: "#88947b",
    fontWeight: "700",
    marginBottom: 12,
  },
  muted: { fontSize: 12, lineHeight: 20, color: colors.muted, fontFamily: "Playfair Display" },
 
  button: {
  backgroundColor: colors.green,
  padding: 15,
  borderRadius: 8,
  alignItems: "center",
  justifyContent: "center",
  marginVertical: 6,
  borderWidth: 1,
  borderColor: colors.ink,
},
buttonText: {
  color: colors.ink,
  fontWeight: "600",
  fontSize: 13,
  fontFamily: "Playfair Display",
},
  input: {
  borderColor: colors.ink,
  borderWidth: 1,
  padding: 13,
  borderRadius: 7,
  backgroundColor: "#FFF9E9",
  color: colors.ink,
  fontSize: 14,
  fontFamily: "Courier Prime",
},
  error: {
    backgroundColor: "#f7e7dd",
    padding: 13,
    borderRadius: 8,
    color: "#a4543e",
    fontSize: 12,
    fontFamily: "Playfair Display",
    lineHeight: 19,
    marginBottom: 12,
  },
  badge: {
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 6,
    backgroundColor: "#e8eedf",
    color: "#6e845b",
    fontSize: 10,
    fontFamily: "Courier Prime",
    alignSelf: "flex-start",
  },
  track: {
    height: 5,
    backgroundColor: "#e7ebdd",
    borderRadius: 5,
    overflow: "hidden",
    marginVertical: 10,
  },
  bar: { height: 5, backgroundColor: "#8ea879", borderRadius: 5 },
  tab: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "#eeeee4",
  },
  tabText: { fontSize: 11, color: "#7e8d6b", fontFamily: "Playfair Display" },
  tabActive: { backgroundColor: "#dce8d2" },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 21 },
});
export function Button({
  title,
  onPress,
  disabled = false,
  secondary = false,
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        ui.button,
        secondary && { backgroundColor: "#e9eddf" },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      <Text style={[ui.buttonText, secondary && { color: colors.green }]}>
        {title}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View>
      <Text style={ui.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#a2aa97"
        {...props}
        style={[
          ui.input,
          props.multiline && { minHeight: 94, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}
export function Progress({ value }: { value: number }) {
  return (
    <View style={ui.track}>
      <View
        style={[ui.bar, { width: `${Math.max(0, Math.min(100, value))}%` }]}
      />
    </View>
  );
}
