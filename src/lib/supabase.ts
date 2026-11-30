import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

/** The client is optional in local/offline builds until Vercel env vars exist. */
export const supabase = url && publishableKey ? createClient(url, publishableKey) : null;
