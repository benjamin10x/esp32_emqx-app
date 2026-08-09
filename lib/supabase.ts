import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL;

const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "No se encontraron EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY. Revisa el archivo .env."
  );
}

export const supabaseConfig = {
  url: supabaseUrl,
  anonKey: supabaseKey,
};

export const supabase = createClient(
  supabaseUrl,
  supabaseKey,
  {
    auth: Platform.OS === "web" ? {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    } : {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);
