// Variáveis públicas do Supabase. A publishable key é pública por definição
// (quem protege os dados é o RLS). A service role NUNCA entra no app.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (veja .env.example).",
  );
}

export const env = { supabaseUrl, supabaseKey };
