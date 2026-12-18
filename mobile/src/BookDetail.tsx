import React, { useState } from "react";
import { View, Text, Pressable, Alert, Platform } from "react-native";
import type { Book } from "@estante/shared";
import { readingStatus } from "@estante/shared";
import { api } from "./api";
import { ui, Button, Field, Progress } from "./ui";
export function confirmAction(message: string, action: () => void) {
  if (Platform.OS === "web") {
    if (globalThis.confirm(message)) action();
  } else
    Alert.alert("Confirmar", message, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: action },
    ]);
}
export function BookDetail({
  initial,
  onChanged,
  onEdit,
  onDeleted,
}: {
  initial: Book;
  onChanged: () => Promise<void>;
  onEdit: (b: Book) => void;
  onDeleted: () => Promise<void>;
}) {
  const [book, setBook] = useState(initial);
  const [tab, setTab] = useState("Leitura");
  const [pages, setPages] = useState(String(book.pages_read));
  const [rating, setRating] = useState(book.review?.rating ?? 5);
  const [opinion, setOpinion] = useState(book.review?.opinion ?? "");
  const [text, setText] = useState("");
  const [page, setPage] = useState("");
  const [random, setRandom] = useState(() =>
    Math.floor(Math.random() * (book.quotes?.length || 1)),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const quote = book.quotes?.[random % (book.quotes?.length || 1)];
  async function run(
    fn: () => Promise<unknown>,
    message = "Salvo com carinho.",
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setBook(await api.book(book.id));
      await onChanged();
      setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      <Text style={ui.muted}>{book.author ?? "Autor não informado"}</Text>
      <Text style={[ui.badge, { marginVertical: 12 }]}>
        {readingStatus(book)}
      </Text>
      <View style={[ui.card, { backgroundColor: "#f0eadb", borderWidth: 0 }]}>
        <Text
          style={{
            fontFamily: "Playfair Display",
            fontSize: 18,
            lineHeight: 29,
            color: "#887651",
          }}
        >
          “
          {quote?.quote_text ??
            "Guarde aqui as palavras que ficaram com você. Adicione sua primeira citação."}
          ”
        </Text>
        {quote?.page_number && (
          <Text style={[ui.muted, { marginTop: 12 }]}>
            Página {quote.page_number}
          </Text>
        )}
        {(book.quotes?.length ?? 0) > 1 && (
          <Button
            secondary
            title="Sortear outra citação"
            onPress={() =>
              setRandom(
                (n) =>
                  n +
                  1 +
                  Math.floor(Math.random() * ((book.quotes?.length ?? 2) - 1)),
              )
            }
          />
        )}
      </View>
      <View style={[ui.row, { marginVertical: 14 }]}>
        {["Leitura", "Avaliação", "Citações"].map((t) => (
          <Pressable
            key={t}
            accessibilityRole="button"
            onPress={() => setTab(t)}
            style={[ui.tab, tab === t && ui.tabActive]}
          >
            <Text style={ui.tabText}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {!!error && (
        <Text style={ui.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {!!notice && (
        <Text style={[ui.badge, { marginBottom: 13 }]}>{notice}</Text>
      )}
      {tab === "Leitura" && (
        <>
          <Text style={[ui.title, { marginTop: 12 }]}>
            {book.pages_read}
            <Text style={ui.muted}> / {book.total_pages ?? "—"} páginas</Text>
          </Text>
          <Progress
            value={
              book.total_pages ? (book.pages_read / book.total_pages) * 100 : 0
            }
          />
          <Field
            label="Até qual página você leu?"
            value={pages}
            onChangeText={setPages}
            keyboardType="number-pad"
          />
          <Text style={[ui.muted, { marginVertical: 10 }]}>
            Informe a página atual. Suas páginas são recalculadas, sem contar a
            mesma atualização duas vezes.
          </Text>
          <Button
            disabled={busy}
            title="Salvar leitura"
            onPress={() => void run(() => api.pages(book.id, Number(pages)))}
          />
          <Button
            title="Editar dados e lombada"
            secondary
            onPress={() => onEdit(book)}
          />
          <Button
            disabled={busy}
            title="Excluir livro"
            secondary
            onPress={() =>
              confirmAction(
                "Excluir o livro e suas citações? As páginas dele deixam de contar para o nível.",
                () => {
                  setBusy(true);
                  api
                    .deleteBook(book.id)
                    .then(onDeleted)
                    .catch((e) => {
                      setError(e.message);
                      setBusy(false);
                    });
                },
              )
            }
          />
        </>
      )}
      {tab === "Avaliação" && (
        <>
          <Text style={ui.muted}>
            Toque na metade esquerda ou direita de cada estrela.
          </Text>
          <View style={[ui.row, { marginVertical: 23, gap: 6 }]}>
            {[1, 2, 3, 4, 5].map((n) => (
              <View
                key={n}
                style={{ width: 39, height: 42, position: "relative" }}
              >
                <Text
                  style={{ fontSize: 37, color: "#e3dfd1", lineHeight: 42 }}
                >
                  ★
                </Text>
                <View
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    width: 39 * Math.max(0, Math.min(1, rating - n + 1)),
                    height: 42,
                    overflow: "hidden",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 37,
                      color: "#bc974c",
                      lineHeight: 42,
                      width: 39,
                    }}
                  >
                    ★
                  </Text>
                </View>
                {[n - 0.5, n].map((v, i) => (
                  <Pressable
                    key={v}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: rating === v }}
                    accessibilityLabel={`${v} estrelas`}
                    onPress={() => setRating(v)}
                    style={{
                      position: "absolute",
                      left: i * 19.5,
                      top: 0,
                      width: 19.5,
                      height: 42,
                    }}
                  />
                ))}
              </View>
            ))}
            <Text style={ui.muted}>{rating}</Text>
          </View>
          <Field
            label="Sua opinião — opcional"
            value={opinion}
            onChangeText={setOpinion}
            multiline
            maxLength={5000}
          />
          <Button
            title="Salvar avaliação"
            disabled={busy}
            onPress={() => void run(() => api.review(book.id, rating, opinion))}
          />
        </>
      )}
      {tab === "Citações" && (
        <>
          <Field
            label="Trecho favorito"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={5000}
          />
          <Field
            label="Página — opcional"
            keyboardType="number-pad"
            value={page}
            onChangeText={setPage}
          />
          <Button
            title="Guardar citação"
            disabled={busy}
            onPress={() =>
              void run(async () => {
                await api.quote(book.id, text, page ? Number(page) : null);
                setText("");
                setPage("");
              })
            }
          />
          {book.quotes?.map((q) => (
            <View key={q.id} style={[ui.card, { marginTop: 12 }]}>
              <Text
                style={{
                  fontFamily: "Playfair Display",
                  fontSize: 16,
                  lineHeight: 25,
                  color: "#746d56",
                }}
              >
                “{q.quote_text}”
              </Text>
              <Text style={[ui.muted, { marginTop: 8 }]}>
                {q.page_number
                  ? `Página ${q.page_number}`
                  : "Página não informada"}
              </Text>
              <Button
                title="Excluir citação"
                secondary
                disabled={busy}
                onPress={() =>
                  confirmAction(
                    "Excluir esta citação?",
                    () =>
                      void run(
                        () => api.deleteQuote(book.id, q.id),
                        "Citação excluída.",
                      ),
                  )
                }
              />
            </View>
          ))}
        </>
      )}
    </View>
  );
}
