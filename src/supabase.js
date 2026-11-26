import { createClient } from "@supabase/supabase-js";
import { auth } from "./firebase";

export const supabase = createClient(
  "https://eatgcvmzcvnjkpeybrls.supabase.co",
  "sb_publishable_veXGSyDQE2j1u7TrGLplhA_CJC_EzqB",
  {
    // Send the Firebase login token with every Supabase request
    accessToken: async () => (await auth.currentUser?.getIdToken()) ?? null,
  }
);
