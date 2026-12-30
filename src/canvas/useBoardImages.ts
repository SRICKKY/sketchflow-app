import { type SkImage, Skia } from "@shopify/react-native-skia";
import { useEffect, useMemo, useState } from "react";

import { getBoardAsset } from "@/api";

import type { CanvasElement } from "./scene";

/** As many images as the server renders in one board image. */
const MAX_IMAGES = 40;

/**
 * Downloads and decodes the board's images. Each one shows as a grey
 * placeholder until it arrives; one that fails stays a placeholder.
 */
export function useBoardImages(
  elements: CanvasElement[],
): Map<string, SkImage> {
  const ids = useMemo(() => {
    const unique = new Set<string>();
    for (const element of elements) {
      if (element.type === "image" && typeof element.assetId === "string") {
        unique.add(element.assetId);
      }
    }
    return [...unique].slice(0, MAX_IMAGES);
  }, [elements]);
  const [images, setImages] = useState<Map<string, SkImage>>(() => new Map());
  const [requested] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const controller = new AbortController();
    for (const id of ids) {
      if (requested.has(id)) continue;
      requested.add(id);
      getBoardAsset(id, controller.signal)
        .then((bytes) => {
          if (!bytes) return;
          const image = Skia.Image.MakeImageFromEncoded(
            Skia.Data.fromBytes(bytes),
          );
          if (image) setImages((previous) => new Map(previous).set(id, image));
        })
        .catch(() => {
          // Let a later render try again.
          requested.delete(id);
        });
    }
    return () => controller.abort();
  }, [ids, requested]);

  return images;
}
