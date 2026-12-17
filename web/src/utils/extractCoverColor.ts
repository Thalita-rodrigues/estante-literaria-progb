function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Extrai a cor predominante (evitando branco/preto puros) de uma imagem em Blob/File
 * usando um canvas offscreen 32x32 sem dependências externas.
 */
export async function extractDominantColorFromBlob(blob: Blob): Promise<string | null> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Falha ao ler imagem da capa."));
      el.src = url;
    });

    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
    let fallbackR = 0;
    let fallbackG = 0;
    let fallbackB = 0;
    let fallbackCount = 0;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      fallbackR += r;
      fallbackG += g;
      fallbackB += b;
      fallbackCount += 1;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luminance = (max + min) / 2;
      // Ignora fundos muito claros ou muito escuros na quantização principal
      if (luminance > 235 || luminance < 22) continue;

      const key = `${r >> 5},${g >> 5},${b >> 5}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
        existing.r += r;
        existing.g += g;
        existing.b += b;
      } else {
        buckets.set(key, { count: 1, r, g, b });
      }
    }

    if (buckets.size > 0) {
      let best: { count: number; r: number; g: number; b: number } | null = null;
      for (const bucket of buckets.values()) {
        if (!best || bucket.count > best.count) {
          best = bucket;
        }
      }
      if (best) {
        return rgbToHex(best.r / best.count, best.g / best.count, best.b / best.count);
      }
    }

    if (fallbackCount > 0) {
      return rgbToHex(
        fallbackR / fallbackCount,
        fallbackG / fallbackCount,
        fallbackB / fallbackCount,
      );
    }

    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
