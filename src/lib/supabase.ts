import { createClient } from '@supabase/supabase-js';

// Utilitário resiliente: prioriza import.meta.env (Vite) e faz fallback para window.__CRIEFY_ENV__
const getEnv = (key: string): string => {
  if (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env[key]) {
    return (import.meta as any).env[key];
  }
  if (typeof window !== 'undefined' && (window as any).__CRIEFY_ENV__ && (window as any).__CRIEFY_ENV__[key]) {
    return (window as any).__CRIEFY_ENV__[key];
  }
  return '';
};

const supabaseUrl = getEnv('VITE_SUPABASE_URL') || 'https://iacriefy.com.br/api/cloud/f1c0d857-884f-4b2c-87e1-352dcad2be09';
const supabaseAnonKey = getEnv('VITE_SUPABASE_ANON_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6ImNyaWVmeS1jbG91ZCIsInByb2plY3RfaWQiOiJmMWMwZDg1Ny04ODRmLTRiMmMtODdlMS0zNTJkY2FkMmJlMDkiLCJpYXQiOjE3ODkxNzA2MDAsImV4cCI6MjEwNDUzMDYwMH0.ccLvexozJKxshPFmH3qAXyBDAMZ7QTfadF6KogJbFUs';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('[CrieFy Cloud] Variaveis de conexao nao encontradas. Verifique o arquivo .env');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
