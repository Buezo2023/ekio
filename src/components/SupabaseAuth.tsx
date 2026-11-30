import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { LogIn, LogOut, Mail } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Button } from './ui';

export function SupabaseAuth() {
  const client = supabase;
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    void client.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  if (!client) return null;

  const submitEmail = async (mode: 'signIn' | 'signUp') => {
    if (busy || !email.trim() || password.length < 6) return;
    setBusy(true);
    setMessage(null);
    const result =
      mode === 'signIn'
        ? await client.auth.signInWithPassword({ email: email.trim(), password })
        : await client.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (result.error) {
      setMessage(result.error.message);
    } else if (mode === 'signUp') {
      setMessage('Cuenta creada. Revisa tu correo para confirmar el acceso.');
    } else {
      setMessage('Sesión iniciada.');
      setPassword('');
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setBusy(false);
      setMessage('Google todavía no está habilitado en Supabase. Configura el proveedor OAuth para activarlo.');
    }
  };

  const signOut = async () => {
    setBusy(true);
    await client.auth.signOut();
    setBusy(false);
    setMessage('Sesión cerrada.');
  };

  return (
    <section className="settings__section">
      <div className="settings__head">
        <h3>Cuenta y sincronización</h3>
        <span className="eyebrow"><Mail size={12} aria-hidden="true" /> Supabase</span>
      </div>
      {user ? (
        <>
          <p className="settings__copy">Sesión iniciada como <strong>{user.email}</strong>.</p>
          <Button variant="ghost" size="sm" icon={<LogOut size={14} />} onClick={() => void signOut()} disabled={busy}>
            Cerrar sesión
          </Button>
        </>
      ) : (
        <form
          className="settings-admin__form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitEmail('signIn');
          }}
        >
          <div className="field">
            <label htmlFor="supabase-email">Correo electrónico</label>
            <input id="supabase-email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
          </div>
          <div className="field">
            <label htmlFor="supabase-password">Contraseña</label>
            <input id="supabase-password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} autoComplete="current-password" />
          </div>
          <div className="settings-admin__actions">
            <Button type="submit" variant="soft" size="sm" icon={<LogIn size={14} />} disabled={busy || !email.trim() || password.length < 6}>
              {busy ? 'Comprobando…' : 'Entrar'}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => void submitEmail('signUp')} disabled={busy || !email.trim() || password.length < 6}>
              Crear cuenta
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => void google()} disabled={busy}>
              Continuar con Google
            </Button>
          </div>
        </form>
      )}
      {message && <small aria-live="polite">{message}</small>}
    </section>
  );
}
