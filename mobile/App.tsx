import React, { useEffect, useState } from "react";
import { useFonts } from "expo-font";
import {
  View,
  Text,
  Image,
  ImageBackground,
  ScrollView,
  Pressable,
  StyleSheet,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  DECORATIONS,
  THEMES,
  formatNumber,
  readingStatus,
  getDecorationSlotSize,
  findFirstFreeDecorationStartOnShelf,
} from "@estante/shared";
import type { Book } from "@estante/shared";
import { api } from "./src/api";
import { ui, colors, Button, Field, Progress } from "./src/ui";
import { BookEditor } from "./src/BookEditor";
import { BookDetail } from "./src/BookDetail";
import { AuthScreen } from "./src/screens/AuthScreen";
import { useSession } from "./src/hooks/useSession";
import { useLibraryData } from "./src/hooks/useLibraryData";
import { BookRow } from "./src/components/BookRow";

const DECORATION_IMAGES: Record<string, number> = {
  suculenta: require("./assets/decorations/unlockable-suculenta-vaso-rosa.webp"),
  "xicara-cha": require("./assets/decorations/unlockable-xicara-floral-pires.webp"),
  "vela-ambar": require("./assets/decorations/unlockable-vela-pote-ambar.webp"),
  gatinho: require("./assets/decorations/unlockable-gatinho-tricolor-dormindo.webp"),
  "flores-campo": require("./assets/decorations/unlockable-vaso-azul-buque.webp"),
  luminaria: require("./assets/decorations/unlockable-luminaria-tiffany.webp"),
  "globo-historias": require("./assets/decorations/unlockable-globo-terrestre.webp"),
  "lua-dourada": require("./assets/decorations/unlockable-luminaria-lua-crescente.webp"),
  "pocao-dourada": require("./assets/decorations/unlockable-pocao-dourada.webp"),
  "lampiao-antigo": require("./assets/decorations/unlockable-lampiao-antigo.webp"),
  ampulheta: require("./assets/decorations/unlockable-ampulheta.webp"),
  "bussola-antiga": require("./assets/decorations/unlockable-bussola-antiga.webp"),
  "passarinho-decorativo": require("./assets/decorations/unlockable-passarinho-decorativo.webp"),
  "pena-e-tinteiro": require("./assets/decorations/unlockable-pena-e-tinteiro.webp"),
  "cesta-de-cartas": require("./assets/decorations/unlockable-cesta-de-cartas.webp"),
  "colar-pingente-azul": require("./assets/decorations/unlockable-colar-pingente-azul.webp"),
  "caixa-musical-floral": require("./assets/decorations/unlockable-caixa-musical-floral-verde.webp"),
  "caixa-musical-bailarina": require("./assets/decorations/unlockable-caixa-musical-bailarina.webp"),
};

const MOBILE_DECORATION_OFFSETS: Record<string, number> = {
  "vela-ambar": 10,
  gatinho: 25,
};

import { NAVIGATION_ITEMS, type LibraryScreenId } from "./src/navigation";
function LibraryApp() {
  const { token, ready, authenticate, clearSession, sessionError } = useSession();
 const {
    profile,
    books,
    quotes,
    shelves,
    loading,
    error,
    setError,
    updateProfile,
    refresh,
    reload,
  } = useLibraryData(token, clearSession);
  const [screen, setScreen] = useState<LibraryScreenId>("shelf");
  const [detail, setDetail] = useState<Book | null>(null);
  const [editing, setEditing] = useState<Book | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Todos");
  const [decorBusy, setDecorBusy] = useState(false);
  const [selectedShelfIndex, setSelectedShelfIndex] = useState(0);

const currentShelfIndex = Math.min(
  selectedShelfIndex,
  Math.max(shelves.length - 1, 0),
);

const currentShelf = shelves[currentShelfIndex] ?? null;
 

  useEffect(() => {
    if (!token) {
      setDetail(null);
      setEditing(null);
    }
  }, [token]);

  const displayError = error || sessionError;

async function addShelf() {
  setDecorBusy(true);

  try {
    await api.createShelf();
    setSelectedShelfIndex(shelves.length);
    await refresh();
  } catch (e) {
    setError((e as Error).message);
  } finally {
    setDecorBusy(false);
  }
}

  async function open(id: number) {
    try {
      setDetail(await api.book(id));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function toggleShelfDecoration(
  decorationKey: string,
  existingDecorationId?: number,
) {
  if (!currentShelf) return;

  setDecorBusy(true);

  try {
    if (existingDecorationId !== undefined) {
      await api.removeDecoration(existingDecorationId);
    } else {
      const positionStart = findFirstFreeDecorationStartOnShelf(
        currentShelf.books.map((book) => book.shelf_position),
        currentShelf.decorations,
        decorationKey,
      );

      if (positionStart === null) {
        throw new Error("Não há espaço livre nesta prateleira.");
      }

      await api.addDecoration(currentShelf.id, decorationKey, positionStart);
    }

    await refresh();
    setError("");
  } catch (e) {
    setError((e as Error).message);
  } finally {
    setDecorBusy(false);
  }
}
  if (!ready)
    return (
      <View style={[ui.page, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.green} />
      </View>
    );
  if (!token) return <AuthScreen onAuthenticate={authenticate} />;
  const theme = THEMES.find((t) => t.id === profile?.theme) ?? THEMES[0];
  const filtered = books.filter(
    (b) =>
      (b.title + " " + (b.author ?? ""))
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "Todos" || readingStatus(b) === filter),
  );
  return (
    <View style={ui.page}>
      <View style={s.topbar}>
        <Text style={s.brand}>▤ Estante Literária</Text>
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            try {
              await api.logout();
              await clearSession();
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          <Text style={ui.muted}>Sair ↗</Text>
        </Pressable>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={ui.content}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => void reload()}
            tintColor={colors.green}
          />
        }
      >
        {!!displayError && (
          <>
            <Text style={ui.error} accessibilityRole="alert">
              {displayError}
            </Text>
            <Button
              secondary
              title="Tentar novamente"
              onPress={() => void reload()}
            />
          </>
        )}
        {!profile ? (
          <ActivityIndicator color={colors.green} />
        ) : (
          <>
            <Text
  style={[
    ui.eyebrow,
    (screen === "shelf" || screen === "books" || screen === "quotes" || screen === "decor") && s.heroText,
  ]}
>
              {screen === "shelf"
                ? "BEM-VINDA AO SEU REFÚGIO"
                : screen === "decor"
                  ? "DO SEU JEITO"
                  : screen === "quotes"
                    ? "PALAVRAS QUE FICAM"
                    : "CADA HISTÓRIA CONTA"}
            </Text>
            <Text
  style={[
    ui.title,
    (screen === "shelf" || screen === "books" || screen === "quotes" || screen === "decor") && s.heroText,
  ]}
>
              {screen === "shelf"
                ? `Seu mundo, ${profile.name.split(" ")[0]}.`
                : screen === "books"
                  ? "Um capítulo de cada vez."
                  : screen === "quotes"
                    ? "Memórias entre páginas."
                    : "Ateliê da sua estante.."}
            </Text>
            <Text
  style={[
    ui.muted,
    (screen === "shelf" || screen === "books" || screen === "quotes" || screen === "decor") && s.heroText,
  ]}
>
              {screen === "decor"
                ? "Uma conquista a cada 250 páginas lidas."
                : "Seus trechos favoritos, guardados em um lugar especial."}
            </Text>
            <View style={s.stats}>
 {screen === "shelf" && (
  <View style={s.statCard}>
    <Text style={s.statNumber}>
      {formatNumber(profile.totalPages)}
    </Text>
    <Text style={s.statLabel}>PÁGINAS LIDAS</Text>
  </View>
)}

  <View style={s.statCard}>
    <Text style={s.statNumber}>{profile.totalBooks}</Text>
    <Text style={s.statLabel}>LIVROS</Text>
  </View>

  <View style={s.statCard}>
    <Text style={s.statNumber}>{profile.finishedBooks}</Text>
    <Text style={s.statLabel}>CONCLUÍDOS</Text>
  </View>
</View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setScreen("decor")}
              style={s.level}
            >
              <View style={[ui.row, { justifyContent: "space-between" }]}>
                <Text
                  style={{ fontWeight: "600", color: "#798b57", fontSize: 12, fontFamily: "Courier Prime" }}
                >
                  ✦ Nível {profile.level}
                </Text>
                <Text style={{ fontSize: 10, color: "#95a47c", fontFamily: "Courier Prime" }}>
                  Faltam {profile.pagesToNext} páginas
                </Text>
              </View>
              <Progress value={profile.percent} />
            </Pressable>
            {(screen === "shelf" || screen === "decor") && (
              <>
                {screen === "shelf" && (
  <View
    style={[
      ui.row,
      { justifyContent: "space-between", marginVertical: 18 },
    ]}
  >
    <Text
  style={[
    ui.heading,
    { marginBottom: 0, color: colors.paper },
  ]}
>
  Minha estante
</Text>

    <Pressable
      onPress={() => setScreen("decor")}
      style={s.customizeButton}
    >
      <Text style={s.customizeButtonText}>Personalizar →</Text>
    </Pressable>
  </View>
)}
                <View style={[s.room, { backgroundColor: theme.wall }]}>
                  <Text
                    style={[
                      ui.eyebrow,
                      { textAlign: "center", fontSize: 7, letterSpacing: 1.6 },
                    ]}
                  >
                    DEIXE SEU CANTINHO CADA VEZ MAIS SEU
                  </Text>
                  



{(screen === "shelf"
  ? shelves
  : currentShelf
    ? [currentShelf]
    : []
).map((shelf) => {
  const occupied = new Set<number>();

  shelf.books.forEach((book) => {
    occupied.add(book.shelf_position);
  });

  shelf.decorations.forEach((decoration) => {
    const size = getDecorationSlotSize(decoration.decoration_key);
    for (
      let position = decoration.position_start;
      position < decoration.position_start + size;
      position++
    ) {
      occupied.add(position);
    }
  });

  return (
    <View key={shelf.id}>
      <View style={s.shelfObjects}>
        {Array.from({ length: 12 }, (_, index) => {
          const position = index + 1;
          const book = shelf.books.find(
            (item) => item.shelf_position === position,
          );
          const decoration = shelf.decorations.find(
            (item) => item.position_start === position,
          );

          if (!book && !decoration && occupied.has(position)) {
  return null;
}
          

if (decoration) {
  const item = DECORATIONS.find(
    (d) => d.id === decoration.decoration_key,
  );

  const size = getDecorationSlotSize(decoration.decoration_key);

  return (
    <View
      key={position}
      style={{
        width: `${(size / 12) * 100}%`,
        height: 139,
        alignItems: "center",
        justifyContent: "flex-end",
        zIndex: 5,
        elevation: 5,
      }}
    >
      <Image
        source={
          DECORATION_IMAGES[decoration.decoration_key] ??
          DECORATION_IMAGES.suculenta
        }
        style={{
  width: size === 1 ? 52 : 76,
height: size === 1 ? 52 : 76,
          transform: [
            {
              translateY:
                (item?.shelfOffsetY ?? 0) +
                (MOBILE_DECORATION_OFFSETS[decoration.decoration_key] ?? 0),
            },
          ],
        }}
        resizeMode="contain"
      />
    </View>
  );
}


          if (book) {
            const height =
              book.spine_size === "grande"
                ? 139
                : book.spine_size === "medio"
                  ? 119
                  : 99;

            return (
              <Pressable
                key={position}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${book.title}`}
                onPress={() => void open(book.id)}
                style={[
                  s.spine,
                  {
                    width: "8.3333%",
                    backgroundColor: book.spine_color,
                    height,
                  },
                ]}
              >
                <Text style={s.spineOrnament}>— ✦ —</Text>
                <View
  style={[
    s.spineLabel,
    {
      width: height - 30,
      marginLeft: -(height - 30) / 2,
    },
  ]}
>
  <Text numberOfLines={1} style={s.spineTitle}>
    {book.title}
  </Text>
</View>
                <Text numberOfLines={1} style={s.spineAuthor}>
                  {book.author?.split(" ").slice(-1)[0]}
                </Text>
              </Pressable>
            );
          }

          return (
            <View
              key={position}
              style={{
                width: "8.3333%",
                height: 139,
              }}
            />
          );
        })}
      </View>

      <View style={s.board}>
  <Image
    source={require("./assets/shelf/shelf-board-left-end.webp")}
    style={s.boardEnd}
    resizeMode="stretch"
  />
  <Image
    source={require("./assets/shelf/shelf-board-center-tile.webp")}
    style={s.boardCenter}
    resizeMode="stretch"
  />
  <Image
    source={require("./assets/shelf/shelf-board-right-end.webp")}
    style={s.boardEnd}
    resizeMode="stretch"
  />
</View>

<View style={s.brackets}>
  <Image
    source={require("./assets/shelf/shelf-bracket-left.webp")}
    style={s.bracket}
    resizeMode="contain"
  />
  <Image
    source={require("./assets/shelf/shelf-bracket-right.webp")}
    style={s.bracket}
    resizeMode="contain"
  />
</View>
    </View>
  );
})}

                </View>
                {screen === "shelf" && (
  <>
    <Button
      title="＋ Adicionar prateleira"
      onPress={() => void addShelf()}
      disabled={decorBusy}
    />

    <Button
      title="＋ Adicionar livro"
      onPress={() => setEditing("new")}
    />
                <Text style={[ui.muted, { textAlign: "center", marginTop: 5 }]}>
                
                </Text>
                <Text
  style={[
    ui.heading,
    { marginTop: 29, color: colors.paper },
  ]}
>
  Continue sua leitura
</Text>
                {books
                  .filter((b) => readingStatus(b) === "Lendo")
                  .slice(0, 3)
                  .map((b) => (
                    <BookRow key={b.id} book={b} open={() => void open(b.id)} />
                  ))}
                {!books.length && (
                  <Text style={ui.muted}>
                    Sua primeira história está esperando. Adicione um livro para
                    começar.
                  </Text>
                )}
                  </>
)}
              </>
            )}
            {screen === "books" && (
              <>
                <Button
                  title="＋ Adicionar livro"
                  onPress={() => setEditing("new")}
                />
                <Field
                  label="Buscar na sua estante"
                  value={search}
                  onChangeText={setSearch}
                />
                <ScrollView
                  horizontal
                  contentContainerStyle={{ gap: 8, paddingVertical: 15 }}
                  showsHorizontalScrollIndicator={false}
                >
                  {["Todos", "Lendo", "Quero ler", "Concluído"].map((f) => (
                    <Pressable
                      key={f}
                      onPress={() => setFilter(f)}
                      style={[ui.tab, f === filter && ui.tabActive]}
                    >
                      <Text style={ui.tabText}>{f}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                {filtered.map((b) => (
                  <BookRow key={b.id} book={b} open={() => void open(b.id)} />
                ))}
                {!filtered.length && (
                  <Text style={[ui.muted, { paddingVertical: 20 }]}>
                    Nenhum livro encontrado. Experimente outro filtro ou
                    adicione uma leitura.
                  </Text>
                )}
              </>
            )}
            {screen === "quotes" && (
              <View style={{ marginTop: 19 }}>
                {quotes.map((q) => (
                  <Pressable
                    key={q.id}
                    style={[ui.card, { backgroundColor: "#f2ecdf" }]}
                    onPress={() => void open(q.book_id)}
                  >
                    <Text
                      style={{
                        fontFamily: "Playfair Display",
                        fontSize: 18,
                        lineHeight: 29,
                        color: "#887a5d",
                      }}
                    >
                      “{q.quote_text}”
                    </Text>
                    <Text
                      style={{
                        color: "#97835b",
                        fontWeight: "600",
                        fontSize: 12,
                        marginTop: 17,
                      }}
                    >
                      {q.title}
                    </Text>
                    <Text style={ui.muted}>
                      {q.author}
                      {q.page_number ? ` · página ${q.page_number}` : ""}
                    </Text>
                  </Pressable>
                ))}
                {!quotes.length && (
                  <Text style={ui.muted}>
                    Abra um livro e guarde suas palavras favoritas na aba
                    Citações.
                  </Text>
                )}
              </View>
            )}
            {screen === "decor" && (
  <>
    <Text
  style={[
    ui.heading,
    { marginTop: 22, color: colors.paper },
  ]}
>
  Minha prateleira
</Text>

    {currentShelf ? (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginVertical: 14,
      gap: 8,
    }}
  >
    <Pressable
      disabled={currentShelfIndex === 0}
      onPress={() => setSelectedShelfIndex(currentShelfIndex - 1)}
      style={{
        backgroundColor: "#F2E6CC",
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        opacity: currentShelfIndex === 0 ? 0.45 : 1,
      }}
    >
      <Text style={{ color: "#493B2B", fontWeight: "600" }}>
        ‹ Anterior
      </Text>
    </Pressable>

    <Text style={[ui.muted, { color: "#F2E6CC", fontWeight: "600" }]}>
      {currentShelfIndex + 1} de {shelves.length}
    </Text>

    <Pressable
      disabled={currentShelfIndex >= shelves.length - 1}
      onPress={() => setSelectedShelfIndex(currentShelfIndex + 1)}
      style={{
        backgroundColor: "#F2E6CC",
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        opacity: currentShelfIndex >= shelves.length - 1 ? 0.45 : 1,
      }}
    >
      <Text style={{ color: "#493B2B", fontWeight: "600" }}>
        Próxima ›
      </Text>
    </Pressable>
  </View>
) : (
  <Text style={ui.muted}>Nenhuma prateleira disponível.</Text>
)}
    
                        
                <Text
  style={[
    ui.heading,
    { marginTop: 20, color: colors.paper },
  ]}
>
  Suas pequenas conquistas
</Text>
                <Text style={[ui.muted, { marginBottom: 15 }]}>
                 
                  {profile.decorations.length}
                </Text>
                <View style={s.grid}>
                  {DECORATIONS.map((d) => {
  const selectedDecoration = currentShelf?.decorations.find(
    (item) => item.decoration_key === d.id,
  );
  const selected = Boolean(selectedDecoration);
  const locked = d.level > profile.level;
                    return (
                      <Pressable
                        key={d.id}
                        accessibilityRole="button"
                        disabled={locked || decorBusy || !currentShelf}
onPress={() =>
  void toggleShelfDecoration(d.id, selectedDecoration?.id)
}
                        style={[
                          s.decorCard,
                          selected && s.selected,
                          locked && { opacity: 0.5 },
                        ]}
                      >
                        <Image
  source={DECORATION_IMAGES[d.id]}
  style={{
    width: 76,
    height: 76,
    marginVertical: 9,
  }}
  resizeMode="contain"
/>
                        <Text style={s.decorName}>{d.name}</Text>
                        <Text
                          style={[
                            ui.muted,
                            {
                              fontSize: 9,
                              textAlign: "center",
                              lineHeight: 16,
                              marginTop: 7,
                            },
                          ]}
                        >
                          {d.description}
                        </Text>
                        <Text
                          style={[
                            ui.badge,
                            { marginTop: 12, alignSelf: "center", fontSize: 8 },
                          ]}
                        >
                          {locked
                            ? `🔒 Nível ${d.level}`
                            : selected
                              ? "✓ Na estante"
                              : "Adicionar"}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[ui.muted, { marginTop: 15 }]}>
                  O nível acompanha o total atual. Corrigir páginas ou excluir
                  livros pode reduzir seu nível e ocultar objetos ainda
                  bloqueados.
                </Text>
              </>
            )}
          </>
        )}
      </ScrollView>
      <SafeAreaView
  edges={["bottom"]}
  style={{ backgroundColor: colors.paper }}
>
  <View style={s.bottomNav}>
        {NAVIGATION_ITEMS.map(({ id, icon, label }) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: screen === id }}
            onPress={() => setScreen(id)}
            style={s.navButton}
          >
            <Text
              style={{
                fontSize: 24,
                color: screen === id ? colors.green : "#b0b7a4",
              }}
            >
              {icon}
            </Text>
            <Text
              style={{
                fontSize: 9,
                color: screen === id ? colors.green : "#a5ae98",
                marginTop: 3,
              }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
        </View>
</SafeAreaView>
      <Modal
        visible={!!detail || !!editing}
        animationType="slide"
        onRequestClose={() => {
          setDetail(null);
          setEditing(null);
        }}
      >
        <SafeAreaView style={ui.page}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={s.topbar}>
              <Text style={[s.brand, { fontSize: 15 }]}>
                {editing ? "Sua nova história" : "Entre páginas"}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fechar"
                onPress={() => {
                  setDetail(null);
                  setEditing(null);
                }}
              >
                <Text style={{ fontSize: 24, color: colors.green }}>×</Text>
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={ui.content}
            >
              {editing ? (
                <>
                  <Text style={ui.heading}>
                    {editing === "new"
                      ? "Uma nova história"
                      : "Editar seu livro"}
                  </Text>
                  <BookEditor
                    key={editing === "new" ? "new" : editing.id}
                    book={editing === "new" ? undefined : editing}
                    onSaved={async () => {
                      await refresh();
                      setEditing(null);
                      setDetail(null);
                    }}
                  />
                </>
              ) : (
                detail && (
                  <>
                    <Text style={ui.heading}>{detail.title}</Text>
                    <BookDetail
                      key={detail.id}
                      initial={detail}
                      onChanged={refresh}
                      onEdit={(b) => setEditing(b)}
                      onDeleted={async () => {
                        await refresh();
                        setDetail(null);
                      }}
                    />
                  </>
                )
              )}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
export default function App() {
  const [fontsLoaded, fontError] = useFonts([
    {
      fontFamily: "Playfair Display",
      fontDefinitions: [
        { path: require("../assets/fonts/PlayfairDisplay-Variable.ttf"), weight: "100 900", style: "normal" },
        { path: require("../assets/fonts/PlayfairDisplay-Italic-Variable.ttf"), weight: "100 900", style: "italic" },
      ],
    },
    {
      fontFamily: "Courier Prime",
      fontDefinitions: [
        { path: require("../assets/fonts/CourierPrime-Regular.ttf"), weight: 400, style: "normal" },
        { path: require("../assets/fonts/CourierPrime-Bold.ttf"), weight: 700, style: "normal" },
      ],
    },
  ]);
  if (fontError) throw fontError;
  if (!fontsLoaded) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator /></View>;
  return (
        <SafeAreaProvider>
      <ImageBackground
        source={require("./assets/backgrounds/site-jardim.webp")}
        style={{ flex: 1 }}
        resizeMode="cover"
      >
        <SafeAreaView style={ui.page} edges={["top"]}>
          <StatusBar style="dark" />
          <LibraryApp />
        </SafeAreaView>
      </ImageBackground>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  topbar: {
  paddingHorizontal: 22,
  paddingVertical: 19,
  borderBottomWidth: 2,
  borderBottomColor: colors.ink,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  backgroundColor: colors.paper,
},
  brand: {
  fontFamily: "Playfair Display",
  fontSize: 19,
  color: colors.ink,
},
  stats: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 24,
    marginTop: 9,
  },
  statCard: {
  flex: 1,
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 13,
  paddingHorizontal: 4,
  backgroundColor: "rgba(250, 240, 215, 0.94)",
  borderWidth: 1.5,
  borderColor: colors.ink,
  borderRadius: 10,
},
  statNumber: {
  fontFamily: "Playfair Display",
  fontSize: 28,
  color: colors.indigo,
},
statLabel: {
  fontSize: 8,
  fontFamily: "Courier Prime",
  letterSpacing: 0.7,
  color: colors.ink,
  marginTop: 5,
},
  level: {
  padding: 15,
  backgroundColor: "#E4EBCF",
  borderWidth: 1,
  borderColor: colors.ink,
  borderRadius: 8,
  marginBottom: 10,
},
 room: {
  padding: 15,
  paddingTop: 20,
  backgroundColor: colors.cream,
  borderWidth: 2,
  borderColor: colors.ink,
  borderRadius: 10,
  marginBottom: 14,
},
 shelfObjects: {
  width: "100%",
  height: 139,
  flexDirection: "row",
  alignItems: "flex-end",
  justifyContent: "flex-start",
  paddingHorizontal: 0,
  marginBottom: -2,
  position: "relative",
  zIndex: 2,
  elevation: 2,
},
  spine: {
  width: 39,
  flexShrink: 0,
  paddingHorizontal: 4,
  paddingVertical: 9,
  borderRadius: 3,
  justifyContent: "space-between",
  borderLeftWidth: 3,
  borderLeftColor: "#00000015",
},
  spineOrnament: { fontSize: 8, color: "#f2dab2", textAlign: "center" },
  spineLabel: {
  position: "absolute",
  left: "50%",
  top: "50%",
  height: 18,
  marginTop: -9,
  justifyContent: "center",
  alignItems: "center",
  transform: [{ rotate: "-90deg" }],
},

spineTitle: {
  width: "100%",
  fontFamily: "Playfair Display",
  fontSize: 9,
  color: "#faefd5",
  textAlign: "center",
  lineHeight: 12,
},
  spineAuthor: { fontSize: 6, fontFamily: "Courier Prime", color: "#f5e6c2", textAlign: "center" },
  board: {
  height: 36,
  flexDirection: "row",
  alignItems: "stretch",
  marginTop: -3,
  marginHorizontal: -12,
},

boardEnd: {
  width: 22,
  height: 36,
},

boardCenter: {
  flex: 1,
  height: 36,
},

brackets: {
  flexDirection: "row",
  justifyContent: "space-between",
  paddingHorizontal: "7%",
  marginTop: -12,
},

bracket: {
  width: 52,
  height: 60,
},
  bottomNav: {
  flexDirection: "row",
  paddingVertical: 1,
  backgroundColor: colors.paper,
  borderTopWidth: 2,
  borderTopColor: colors.ink,
},
navButton: {
  flex: 1,
  alignItems: "center",
  paddingVertical: 3,
},
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  decorCard: {
  width: "47.7%",
  padding: 15,
  borderRadius: 9,
  borderWidth: 1,
  borderColor: colors.ink,
  backgroundColor: "#FFF9E9",
  alignItems: "center",
  marginBottom: 2,
},
selected: {
  borderColor: colors.pink,
  borderWidth: 2,
},
decorName: {
  fontSize: 12,
  fontWeight: "600",
  color: colors.ink,
  textAlign: "center",
},

heroText: {
  color: colors.paper,
  textShadowColor: "rgba(27, 35, 38, 0.75)",
  textShadowOffset: { width: 1, height: 2 },
  textShadowRadius: 4,
},

customizeButton: {
  backgroundColor: colors.green,
  borderWidth: 1.5,
  borderColor: colors.ink,
  borderRadius: 8,
  paddingVertical: 9,
  paddingHorizontal: 13,
},

customizeButtonText: {
  color: colors.ink,
  fontFamily: "Courier Prime",
  fontSize: 11,
  fontWeight: "700",
},
});
