import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button, Field, colors, ui } from "../ui";
import type { AuthCredentials } from "../types/auth";

export type { AuthCredentials } from "../types/auth";

interface AuthScreenProps {
  onAuthenticate: (credentials: AuthCredentials) => Promise<void>;
}

export function AuthScreen({ onAuthenticate }: AuthScreenProps) {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");

    try {
      await onAuthenticate({
        mode: register ? "register" : "login",
        name,
        email,
        password,
      });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={ui.page}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Text style={styles.brand}>▤ Estante Literária</Text>
          <Text style={[ui.eyebrow, { marginTop: 39 }]}>
            SEU REFÚGIO ENTRE PÁGINAS
          </Text>
          <Text style={styles.heroTitle}>
            Um mundo em cada página.{"\n"}
            <Text style={styles.heroTitleAccent}>Um lugar só seu.</Text>
          </Text>
          <Text style={[ui.muted, { marginTop: 18 }]}>
            Livros, memórias e um cantinho que cresce com você.
          </Text>
          <Text style={styles.heroIllustration}>📚 🌿 ☕</Text>
        </View>

        <View style={ui.content}>
          <Text style={ui.heading}>
            {register ? "Comece sua história" : "Continue seu capítulo"}
          </Text>
          {register && (
            <Field
              label="Seu nome"
              value={name}
              onChangeText={setName}
              maxLength={100}
            />
          )}
          <Field
            label="E-mail"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            maxLength={200}
          />
          <Field
            label="Senha"
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
            maxLength={128}
            placeholder="Pelo menos 8 caracteres"
          />
          {!!error && (
            <Text
              style={[ui.error, { marginTop: 15 }]}
              accessibilityRole="alert"
            >
              {error}
            </Text>
          )}
          <Button
            title={
              busy
                ? "Só um instante…"
                : register
                  ? "Criar minha estante"
                  : "Entrar na minha estante"
            }
            disabled={busy}
            onPress={() => void submit()}
            style={{ marginTop: 24 }}
          />
          <Button
            title={
              register ? "Já tenho uma conta" : "Quero começar minha história"
            }
            secondary
            onPress={() => {
              setRegister((current) => !current);
              setError("");
            }}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: "#e9eedf",
    padding: 29,
    paddingTop: 32,
  },
  brand: {
    fontFamily: "Playfair Display",
    fontSize: 19,
    color: colors.green,
  },
  heroTitle: {
    fontSize: 38,
    fontFamily: "Playfair Display",
    color: "#35523b",
    lineHeight: 47,
  },
  heroTitleAccent: {
    color: "#88966f",
    fontStyle: "italic",
  },
  heroIllustration: {
    fontSize: 40,
    marginTop: 25,
  },
});
