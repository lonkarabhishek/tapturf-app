import AsyncStorage from '@react-native-async-storage/async-storage';

/** Plain on-device storage for tool drafts (never for sign-in tokens, which go in expo-secure-store). */
export async function readKey(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function writeKey(key: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    // A full or failing store loses only the draft; the screen keeps working.
  }
}
