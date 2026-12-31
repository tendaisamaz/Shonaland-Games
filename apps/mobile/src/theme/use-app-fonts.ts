import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { useFonts } from 'expo-font';
import { fontAssets } from './theme';

/**
 * Loads the bundled fonts once.
 * Native uses expo-font. Web fetches each font file and registers it with the
 * browser FontFace API, so the fonts load through a dev proxy as well.
 */
export function useAppFonts(): boolean {
  const isWeb = Platform.OS === 'web';
  const [nativeLoaded, nativeError] = useFonts(isWeb ? {} : { ...fontAssets });
  const [webLoaded, setWebLoaded] = useState(!isWeb);

  useEffect(() => {
    if (!isWeb) return;
    let cancelled = false;
    const load = async () => {
      try {
        await Promise.all(
          Object.entries(fontAssets).map(async ([family, source]) => {
            const uri = Asset.fromModule(source).uri;
            const response = await fetch(uri);
            if (!response.ok) throw new Error(`Font ${family} failed with ${response.status}`);
            const buffer = await response.arrayBuffer();
            const face = new FontFace(family, buffer);
            await face.load();
            document.fonts.add(face);
          }),
        );
      } catch (error) {
        console.warn('Font loading failed', error);
      }
      if (!cancelled) setWebLoaded(true);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isWeb]);

  return isWeb ? webLoaded : nativeLoaded || Boolean(nativeError);
}
