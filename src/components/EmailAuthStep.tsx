import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { ArrowRight, Check, Mail } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Button } from './ui';

export function EmailAuthStep({ onAuthenticated }: { onAuthenticated: (user: User) => void }) {
  const client = supabase;
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!client) return;
    void client.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        onAuthenticated(data.user);
      }
    });
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(session.user);
        onAuthenticated(session.user);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, [onAuthenticated]);

  if (!client) return null;

  if (user) {
    return (
      <div className="auth-step auth-step--verified">
        <div className="auth-step__icon"><Check size={16} aria-hidden="true" /></div>
        <div>
          <strong>Correo confirmado</strong>
          <small>{user.email}</small>
        </div>
      </div>
    );
  }

  const submit = async (mode: 'signIn' | 'signUp') => {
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
      setMessage('Cuenta creada. Confirma el enlace que enviamos a tu correo y vuelve aquí para continuar.');
    }
  };

  return (
    <div className="auth-step">
      <div className="auth-step__intro">
        <div className="auth-step__icon"><Mail size={16} aria-hidden="true" /></div>
        <div>
          <strong>Primero, crea tu cuenta</strong>
          <small>Tu correo protege tu progreso y te permite continuar en otro dispositivo.</small>
        </div>
      </div>
      <div className="field">
        <label htmlFor="access-email">Correo electrónico</label>
        <input id="access-email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="tu@correo.com" />
      </div>
      <div className="field">
        <label htmlFor="access-password">Contraseña</label>
        <input id="access-password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} autoComplete="new-password" placeholder="Mínimo 6 caracteres" />
      </div>
      <div className="auth-step__actions">
        <Button type="button" variant="lime" size="sm" iconRight={<ArrowRight size={14} />} onClick={() => void submit('signUp')} disabled={busy || !email.trim() || password.length < 6}>
          {busy ? 'Guardando…' : 'Crear cuenta'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => void submit('signIn')} disabled={busy || !email.trim() || password.length < 6}>
          Ya tengo cuenta
        </Button>
      </div>
      {message && <small className="auth-step__message" aria-live="polite">{message}</small>}
    </div>
  );
}
