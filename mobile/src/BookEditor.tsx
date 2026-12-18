import React, { useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { emptyBook } from "@estante/shared";
import type { Book, BookInput, CatalogBook, SpineSize } from "@estante/shared";
import { api } from "./api";
import { ui, Button, Field } from "./ui";
export function BookEditor({
  book,
  onSaved,
}: {
  book?: Book;
  onSaved: () => Promise<void>;
}) {
  const [data, setData] = useState<BookInput>(
    book ? { ...book } : { ...emptyBook },
  );
  const [mode, setMode] = useState(book ? "manual" : "search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogBook[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (key: keyof BookInput, value: unknown) =>
    setData((d) => ({ ...d, [key]: value }));
  async function search() {
    setBusy(true);
    setError("");
    try {
      setResults(await api.catalog(query));
      setSearched(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      await api.saveBook(data, book?.id);
      await onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      {!book && (
        <View style={ui.row}>
          {[
            ["search", "Buscar livro"],
            ["manual", "Cadastro manual"],
          ].map(([id, t]) => (
            <Pressable
              accessibilityRole="button"
              key={id}
              onPress={() => {
                setMode(id);
                setError("");
              }}
              style={[ui.tab, mode === id && ui.tabActive]}
            >
              <Text style={ui.tabText}>{t}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={[ui.error, { marginTop: 15 }]}>
          {error}
        </Text>
      )}
      {mode === "search" ? (
        <>
          <Field
            label="Título ou autor"
            value={query}
            onChangeText={setQuery}
            maxLength={120}
            placeholder="Procure sua próxima história"
          />
          <Button
            title={busy ? "Buscando…" : "Buscar na Open Library"}
            onPress={() => void search()}
            disabled={busy}
          />
          {results.map((r, i) => (
            <Pressable
              key={`${r.source_provider}:${r.source_id || i}`}
              accessibilityRole="button"
              style={ui.card}
              onPress={() => {
                setData({ ...emptyBook, ...r });
                setMode("manual");
              }}
            >
              <Text style={{ fontWeight: "600", color: "#405638", fontFamily: "Playfair Display" }}>
                {r.title}
              </Text>
              <Text style={ui.muted}>{r.author ?? "Autor não informado"}</Text>
              <Text style={ui.muted}>
                {r.total_pages
                  ? `${r.total_pages} páginas estimadas`
                  : "Complete os dados da sua edição"}
              </Text>
              <Text style={ui.muted}>
                Open Library
              </Text>
              <Text style={[ui.badge, { marginTop: 10 }]}>
                Usar este livro →
              </Text>
            </Pressable>
          ))}
          {searched && !results.length && (
            <Text style={ui.muted}>
              Nenhum resultado. Você pode cadastrar o livro manualmente.
            </Text>
          )}
          <Text style={[ui.muted, { marginTop: 12 }]}>
            A busca precisa de internet. O cadastro manual continua disponível.
          </Text>
        </>
      ) : (
        <>
          {!!data.source_id && (
            <Text style={[ui.muted, { marginTop: 15 }]}>
              Dados sugeridos pela Open Library. Confira editora e páginas da sua edição, pois os dados podem variar.
            </Text>
          )}
          <Field
            label="Título"
            value={data.title}
            onChangeText={(t) => change("title", t)}
            maxLength={300}
          />
          <Field
            label="Autor"
            value={data.author ?? ""}
            onChangeText={(t) => change("author", t)}
            maxLength={300}
          />
          <Field
            label="Editora — opcional"
            value={data.publisher ?? ""}
            onChangeText={(t) => change("publisher", t)}
            maxLength={200}
          />
          <View style={ui.row}>
            <View style={{ flex: 1 }}>
              <Field
                label="Total de páginas"
                keyboardType="number-pad"
                value={
                  data.total_pages === null ? "" : String(data.total_pages)
                }
                onChangeText={(t) =>
                  change("total_pages", t ? Number(t.replace(/\D/g, "")) : null)
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Páginas lidas"
                keyboardType="number-pad"
                value={String(data.pages_read)}
                onChangeText={(t) =>
                  change("pages_read", Number(t.replace(/\D/g, "")))
                }
              />
            </View>
          </View>
          <Text style={ui.label}>Cor da lombada</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, padding: 3 }}
          >
            {[
              "#8d5557",
              "#617e6d",
              "#637189",
              "#b68c57",
              "#877797",
              "#b37c85",
              "#4e5c49",
              "#b65845",
            ].map((c) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityLabel={`Cor ${c}`}
                onPress={() => change("spine_color", c)}
                style={{
                  width: 33,
                  height: 33,
                  borderRadius: 17,
                  backgroundColor: c,
                  borderWidth: data.spine_color === c ? 3 : 0,
                  borderColor: "#ceb475",
                }}
              />
            ))}
          </ScrollView>
          <Field
            label="Código da cor"
            value={data.spine_color}
            onChangeText={(t) => change("spine_color", t)}
            autoCapitalize="none"
            maxLength={7}
          />
          <Text style={ui.label}>Tamanho da lombada</Text>
          <View style={ui.row}>
            {(["pequeno", "medio", "grande"] as SpineSize[]).map((s) => (
              <Pressable
                key={s}
                onPress={() => change("spine_size", s)}
                style={[ui.tab, data.spine_size === s && ui.tabActive]}
                accessibilityRole="button"
              >
                <Text style={ui.tabText}>
                  {s === "medio"
                    ? "Médio"
                    : s === "pequeno"
                      ? "Pequeno"
                      : "Grande"}
                </Text>
              </Pressable>
            ))}
          </View>
          <Button
            title={
              busy
                ? "Salvando…"
                : book
                  ? "Salvar alterações"
                  : "Adicionar à estante"
            }
            onPress={() => void save()}
            disabled={busy}
            style={{ marginTop: 25 }}
          />
        </>
      )}
    </View>
  );
}
