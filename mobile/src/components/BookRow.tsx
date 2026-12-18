
import React from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { Book } from "@estante/shared";
import { readingStatus } from "@estante/shared";
import { colors, Progress, ui } from "../ui";

interface BookRowProps {
  book: Book;
  open: () => void;
}

export function BookRow({ book, open }: BookRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${book.title}`}
      onPress={open}
      style={[ui.card, ui.row]}
    >
      <View
        style={{
          height: 80,
          width: 54,
          backgroundColor: book.spine_color,
          borderRadius: 3,
          overflow: "hidden",
        }}
      >
        {book.cover_url ? (
  <Image
    source={{ uri: book.cover_url }}
    style={{ width: 54, height: 80 }}
    resizeMode="cover"
    onLoad={() => console.log("CAPA CARREGADA:", book.title)}
    onError={(error) =>
      console.log("ERRO AO CARREGAR CAPA:", error.nativeEvent)
    }
  />
) : (
  <Text style={{ color: "#ffffff", fontSize: 9 }}>
    SEM CAPA
  </Text>
)}
      </View>

      <View style={{ flex: 1 }}>
        <Text style={ui.title}>{book.title}</Text>
        <Text style={ui.muted}>{book.author}</Text>
        <Text style={ui.muted}>{readingStatus(book)}</Text>
      </View>
    </Pressable>
  );
}
