import { useCallback, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Ear,
  Eye,
  Flame,
  Hammer,
  KeyRound,
  Link2,
  Lock,
  Mic,
  ShieldCheck,
  Sparkles,
  Volume2,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import type { Route } from '../types';
import { useApp } from '../context/AppContext';
import { BOOK, CONSENT, METHOD, ROUTES, WELCOME } from '../data/book';
import { UNITS } from '../data/curriculum';
import { DEMO_ACCESS_CODE, accessCodeConfusion, formatAccessCode, isValidAccessCode } from '../lib/access';
import { looksLikeAdminCode, verifyAdminCode } from '../lib/admin';
import { Badge, Button, Card, Logo } from '../components/ui';
import { BrandImagotipo, BrandSymbol, Conny } from '../components/brand';
import { DiagnosticForm } from '../components/DiagnosticForm';
import { PrivacyModal } from '../components/Privacy';
import { EmailAuthStep } from '../components/EmailAuthStep';
import { supabase } from '../lib/supabase';
import { loadEkioProgress, redeemEkioCode } from '../lib/wcahub';

type Step = 'welcome' | 'access' | 'route' | 'consent' | 'diagnostic' | 'result';

const STEPS: { id: Step; label: string }[] = [
  { id: 'welcome', label: 'Bienvenida' },
  { id: 'access', label: 'Acceso' },
  { id: 'route', label: 'Ruta' },
  { id: 'consent', label: 'Consentimiento' },
  { id: 'diagnostic', label: 'Diagnóstico' },
  { id: 'result', label: 'Listo' },
];

const GOALS = [
  { value: 50, label: 'Suave', hint: '5 min al día' },
  { value: 100, label: 'Constante', hint: '10 min al día' },
  { value: 150, label: 'Enfoque', hint: '15 min al día' },
  { value: 250, label: 'Intenso', hint: '25 min al día' },
];

const METHOD_ICONS = { hear: Ear, see: Eye, build: Hammer, connect: Link2, prove: Mic };

/** Ask the browser not to evict our storage (progress + recordings) under pressure. Called from a user gesture. */
function requestPersistentStorage() {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return;
  void navigator.storage
    .persisted()
    .then((persisted) => (persisted ? true : navigator.storage.persist()))
    .catch(() => undefined);
}

export function OnboardingScreen({ onFinish }: { onFinish: (admin?: boolean) => void }) {
  const { state, saveProfile, speak, toast } = useApp();
  const [step, setStep] = useState<Step>(() => new URLSearchParams(window.location.search).get('desde') === 'wcahub' ? 'access' : 'welcome');
  const [code, setCode] = useState(state.profile.accessCode);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [name, setName] = useState(state.profile.name);
  const [cohort, setCohort] = useState(state.profile.cohort);
  const [instructor, setInstructor] = useState(state.profile.instructor);
  const [route, setRoute] = useState<Route>(state.profile.route ?? 'core');
  const [goal, setGoal] = useState(state.profile.goal);
  const [consent, setConsent] = useState(state.profile.consent);
  const [adult, setAdult] = useState(false);
  const [diagnosticSaved, setDiagnosticSaved] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [adminAccess, setAdminAccess] = useState(false);
  const [checkingAdmin, setCheckingAdmin] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const emailAuthenticated = !supabase || Boolean(accountId);

  const stepIndex = STEPS.findIndex((item) => item.id === step);
  const codeValid = useMemo(() => isValidAccessCode(code), [code]);
  const codeConfusion = useMemo(() => accessCodeConfusion(code), [code]);

  const submitAccess = async () => {
    // The administrator code also opens the app here. It is never stored in the profile.
    if (adminAccess || (!codeValid && looksLikeAdminCode(code))) {
      if (checkingAdmin) return;
      setCheckingAdmin(true);
      const valid = await verifyAdminCode(code);
      setCheckingAdmin(false);
      if (!valid) {
        setCodeError('Ese código de administrador no es válido.');
        return;
      }
      setCode('');
      saveProfile({ role: 'admin', unlockAll: true, accessCode: '', name: name.trim() || 'Administrador', onboarded: true });
      toast('Modo administrador activado en este dispositivo.', 'success');
      onFinish(true);
      return;
    }
    if (!supabase && !code.trim()) {
      setCodeError(
        'Introduce el código de acceso de la página 2 de tu libro o el código que te entregó WCA.',
      );
      return;
    }
    if (supabase) {
      if (!accountId || checkingAdmin) return;
      if (state.profile.wcaAccountId && state.profile.wcaAccountId !== accountId) {
        setCodeError('Este perfil local está vinculado a otra cuenta. Abre ekio en otro perfil de navegador.');
        return;
      }
      setCheckingAdmin(true);
      try {
        if (code.trim()) await redeemEkioCode(code, accountId);
        else await loadEkioProgress(accountId);
      } catch (error) {
        setCheckingAdmin(false);
        setCodeError(error instanceof Error ? error.message : 'No se pudo validar el código.');
        return;
      }
      setCheckingAdmin(false);
    } else if (!codeValid) {
      setCodeError(codeConfusion ?? 'Ese código no es válido.');
      return;
    }
    saveProfile({
      accessCode: supabase ? '' : formatAccessCode(code),
      wcaAccountId: accountId ?? undefined,
      name: name.trim() || 'Estudiante',
      cohort: cohort.trim(),
      instructor: instructor.trim(),
    });
    setStep('route');
  };

  const submitRoute = () => {
    saveProfile({ route, goal, accent: 'en-US' });
    setStep('consent');
  };

  const submitConsent = () => {
    saveProfile({ consent: true });
    setStep('diagnostic');
  };

  const enter = () => {
    requestPersistentStorage();
    saveProfile({ onboarded: true });
    onFinish();
  };

  const onAuthenticated = useCallback((user: { id: string } | null) => setAccountId(user?.id ?? null), []);

  return (
    <div className="onboarding">
      <header className="onboarding__head">
        <Logo />
        <ol className="onboarding__steps" aria-label="Progreso de configuración">
          {STEPS.map((item, index) => (
            <li
              key={item.id}
              className={`onboarding-step ${index <= stepIndex ? 'is-done' : ''} ${index === stepIndex ? 'is-current' : ''}`}
              aria-current={index === stepIndex ? 'step' : undefined}
            >
              <span>{index < stepIndex ? <Check size={11} aria-label="Completado" /> : index + 1}</span>
              <small>{item.label}</small>
            </li>
          ))}
        </ol>
        <span className="onboarding__privacy"><Lock size={13} aria-hidden="true" /> Todo se guarda en tu dispositivo</span>
      </header>

      {step === 'welcome' && (
        <main className="onboarding__main onboarding__main--welcome">
          <div className="welcome-copy">
            <div className="eyebrow welcome-kicker">Educación · Bilingüe · Global</div>
            <h1 className="filete">
              Tu voz se puede<br />
              <em>entrenar.</em>
            </h1>
            <p className="welcome-lead">{WELCOME.paragraphs[0]}</p>
            <div className="welcome-method" aria-label="Método ekio Clear Voice">
              {METHOD.map((item) => {
                const Icon = METHOD_ICONS[item.id];
                return (
                  <div key={item.id} className="welcome-method__step">
                    <Icon size={16} aria-hidden="true" />
                    <strong lang="en">{item.en}</strong>
                    <span>{item.es}</span>
                  </div>
                );
              })}
            </div>
            <div className="welcome-facts">
              <div><strong>12</strong><span>unidades del libro</span></div>
              <div><strong>44</strong><span>sonidos del póster</span></div>
              <div><strong>4</strong><span>juegos</span></div>
            </div>
            <div className="welcome-actions">
              <Button variant="primary" size="lg" iconRight={<ArrowRight size={17} />} onClick={() => setStep('access')}>
                Activar mi acceso
              </Button>
              <span className="welcome-actions__note"><KeyRound size={14} aria-hidden="true" /> Matrícula de Phonics WCA o código de acceso</span>
            </div>
            <button type="button" className="text-link" onClick={() => { setAdminAccess(true); setCode(''); setCodeError(null); setStep('access'); }}>
              <ShieldCheck size={14} aria-hidden="true" /> Acceso de administrador
            </button>
          </div>

          <div className="welcome-cover on-blue">
            <BrandSymbol className="welcome-cover__symbol" />
            <div className="welcome-cover__logo">
              <BrandImagotipo surface="blue" />
            </div>
            <div className="welcome-cover__program">
              <span className="eyebrow">{BOOK.program}</span>
              <strong>{'12\u00a0semanas · 12\u00a0unidades · 12\u00a0insignias'}</strong>
              <span className="welcome-cover__rule" aria-hidden="true" />
              <p>{BOOK.tagline}</p>
            </div>
            <Conny pose="wave" className="welcome-cover__conny" />
          </div>
        </main>
      )}

      {step === 'access' && (
        <main className="onboarding__main onboarding__main--split">
          <div className="onboard-copy">
            <div className="eyebrow">{adminAccess ? 'Administración · este dispositivo' : 'Licencia y acceso del estudiante · p. 2'}</div>
            <h1>{adminAccess ? <>Entra al panel <em>de administración.</em></> : <>Activa tu acceso <em>de estudiante.</em></>}</h1>
             <p>{adminAccess
               ? 'Introduce tu código de administrador. El panel se guarda solo en este navegador; no es una cuenta ni protege datos en un servidor.'
                : 'Entra con tu cuenta de WCAHub si estás matriculado en Phonics. Si adquiriste ekio por separado, entra con tu correo y canjea tu código.'}</p>
            <div className="onboard-quote">
              <BookOpen size={22} aria-hidden="true" />
              <p>{adminAccess ? 'No compartas tu código. Si lo pierdes, habrá que generar uno nuevo y volver a publicar la app.' : 'Este libro es para uso individual de aprendizaje. No compartas enlaces, códigos ni archivos de audio.'}</p>
            </div>
          </div>

          <Card className="onboard-card">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submitAccess();
              }}
            >
              {!adminAccess && <EmailAuthStep onAuthenticated={onAuthenticated} />}
              {adminAccess || emailAuthenticated ? <div className="field">
                <label htmlFor="onboard-code">{adminAccess ? 'Código de administrador' : 'Código de acceso (no requerido con matrícula)'}</label>
                <input
                  id="onboard-code"
                  className={`input input--code ${code && codeError ? 'is-invalid' : ''} ${!adminAccess && codeValid ? 'is-valid' : ''}`}
                  type={adminAccess ? 'password' : 'text'}
                  value={code}
                  onChange={(event) => {
                    // No reformatting while typing: the student types the code exactly as printed.
                    setCode(event.target.value.slice(0, 20));
                    setCodeError(null);
                  }}
                  onBlur={() => {
                    if (!adminAccess && codeValid) setCode(formatAccessCode(code));
                  }}
                  placeholder={adminAccess ? 'ADM-XXXX-XXXX-XXXX' : 'WCA-XXXX-XXXX'}
                  maxLength={20}
                  autoComplete="off"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-invalid={Boolean(code && codeError)}
                  aria-describedby="onboard-code-hint"
                  data-1p-ignore
                  data-lpignore="true"
                  data-form-type="other"
                  autoFocus
                />
                <small id="onboard-code-hint" className={codeValid ? 'field__ok' : undefined} aria-live="polite">
                  {adminAccess
                    ? codeError ?? 'Formato: ADM-XXXX-XXXX-XXXX. El código no se guarda en este dispositivo.'
                    : codeError ?? (supabase ? 'Déjalo vacío para verificar tu matrícula o un código ya canjeado.' : codeConfusion ?? 'Puedes escribir el código con o sin guiones.')}
                </small>
              </div> : (
                <p className="auth-step__locked"><Lock size={14} aria-hidden="true" /> Confirma tu correo para desbloquear el código de acceso.</p>
              )}

              {!adminAccess && emailAuthenticated && <div className="field">
                <label htmlFor="onboard-name">Nombre del estudiante</label>
                <input
                  id="onboard-name"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Tu nombre"
                  maxLength={40}
                  autoComplete="given-name"
                />
              </div>}

              {!adminAccess && emailAuthenticated && <div className="field-row">
                <div className="field">
                  <label htmlFor="onboard-cohort">Cohorte</label>
                  <input id="onboard-cohort" className="input" value={cohort} onChange={(event) => setCohort(event.target.value)} placeholder="Ej. 2026-A" maxLength={24} autoComplete="off" />
                </div>
                <div className="field">
                  <label htmlFor="onboard-instructor">Instructor</label>
                  <input id="onboard-instructor" className="input" value={instructor} onChange={(event) => setInstructor(event.target.value)} placeholder="Nombre" maxLength={40} autoComplete="off" />
                </div>
              </div>}

              <div className="onboard-actions">
                <button type="button" className="text-link" onClick={() => { setCode(''); setCodeError(null); setAdminAccess(false); setStep('welcome'); }}>Volver</button>
                <Button type="submit" variant="lime" size="lg" iconRight={<ArrowRight size={17} />} disabled={checkingAdmin || ((adminAccess || !supabase) && !code.trim()) || (!adminAccess && !emailAuthenticated)}>
                  {checkingAdmin ? 'Comprobando…' : adminAccess ? 'Entrar al panel' : 'Validar y continuar'}
                </Button>
              </div>
              {!adminAccess && import.meta.env.DEV && (
                <small className="onboard-dev">Código de demostración: {DEMO_ACCESS_CODE}</small>
              )}
            </form>
          </Card>
        </main>
      )}

      {step === 'route' && (
        <main className="onboarding__main onboarding__main--split">
          <div className="onboard-copy">
            <div className="eyebrow">Elige tu ruta · p. 10</div>
            <h1>Starter · Core · <em>Pro Voice.</em></h1>
            <p>Haz primero las actividades Starter; completa las Core; usa Pro Voice si quieres más reto. Puedes cambiar de ruta cuando quieras.</p>
            <div className="onboard-quote">
              <Waves size={22} aria-hidden="true" />
              <p>“{BOOK.tagline}”</p>
            </div>
          </div>

          <Card className="onboard-card">
            <div className="field">
              <span className="field__label" id="onboard-route-label">Tu ruta</span>
              <div className="route-grid" role="radiogroup" aria-labelledby="onboard-route-label">
                {ROUTES.map((item) => (
                  <button
                    key={item.id}
                    role="radio"
                    aria-checked={route === item.id}
                    className={`route-choice ${route === item.id ? 'is-active' : ''} route-choice--${item.id}`}
                    onClick={() => setRoute(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <span>{item.forWhom}</span>
                    <small>{item.meaning}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field__label" id="onboard-goal-label">¿Cuánto quieres practicar al día?</span>
              <div className="choice-grid" role="radiogroup" aria-labelledby="onboard-goal-label">
                {GOALS.map((option) => (
                  <button
                    key={option.value}
                    role="radio"
                    aria-checked={goal === option.value}
                    className={goal === option.value ? 'choice is-active' : 'choice'}
                    onClick={() => setGoal(option.value)}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.hint}</span>
                    <small>{option.value} XP</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field__label">Voz del modelo</span>
              <div className="accent-note">
                <button type="button" className="accent-choice is-active" onClick={() => speak('Water, better, coffee.', { accent: 'en-US' })}>
                  <span className="accent-choice__flag">US</span>
                  <div><strong>General American</strong><small>el modelo del libro · toca para escuchar</small></div>
                  <Volume2 size={15} aria-hidden="true" />
                </button>
                <p>Todo el curso usa esta voz. En el Laboratorio puedes comparar cualquier frase con la versión británica.</p>
              </div>
            </div>

            <div className="onboard-actions">
              <button className="text-link" onClick={() => setStep('access')}>Volver</button>
              <Button variant="lime" size="lg" onClick={submitRoute} iconRight={<ArrowRight size={17} />}>
                Continuar
              </Button>
            </div>
          </Card>
        </main>
      )}

      {step === 'consent' && (
        <main className="onboarding__main onboarding__main--center">
          <Card className="placement-intro consent-card">
            <div className="placement-intro__icon"><ShieldCheck size={26} aria-hidden="true" /></div>
            <div className="eyebrow">Aviso obligatorio · p. 11</div>
            <h1>{CONSENT.title}</h1>
            <p>{CONSENT.text}</p>
            <ul className="consent-list">
              {CONSENT.uses.map((use) => (
                <li key={use}><Check size={14} aria-hidden="true" /> {use}</li>
              ))}
              <li className="is-forbidden"><X size={14} aria-hidden="true" /> {CONSENT.forbidden}</li>
            </ul>
            <p className="consent-speech">{CONSENT.speech}</p>
            <button type="button" className="text-link consent-privacy" onClick={() => setPrivacyOpen(true)}>
              Leer el aviso de privacidad completo
            </button>
            <label className="consent-check">
              <input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
              <span>Tengo 18 años o más (o cuento con la autorización de mi madre, padre o tutor legal).</span>
            </label>
            <label className="consent-check">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
              <span>Entiendo dónde se guardan mis grabaciones y cómo se usan.</span>
            </label>
            <div className="placement-intro__actions">
              <Button variant="ghost" size="lg" onClick={() => setStep('route')}>Volver</Button>
              <Button variant="lime" size="lg" iconRight={<ArrowRight size={17} />} disabled={!consent || !adult} onClick={submitConsent}>
                Acepto y continúo
              </Button>
            </div>
          </Card>
        </main>
      )}

      {step === 'diagnostic' && (
        <main className="onboarding__main onboarding__main--diagnostic">
          <DiagnosticForm
            readingName={name.trim() || 'Ana'}
            onSaved={(audioSaved) => {
              setDiagnosticSaved(audioSaved);
              setStep('result');
            }}
            secondary={{ label: 'Grabar más tarde', onClick: () => setStep('result') }}
          />
        </main>
      )}

      {step === 'result' && (
        <main className="onboarding__main onboarding__main--result">
          <div className="result-intro">
            <Conny pose="shield" className="result-intro__conny" />
            <Badge tone="teal"><Sparkles size={12} aria-hidden="true" /> {diagnosticSaved ? 'Diagnóstico guardado' : 'Acceso activado'}</Badge>
            <h1 className="filete">Tu voz empieza aquí.</h1>
            <p>
              {diagnosticSaved
                ? 'Tu línea base queda guardada. La volverás a escuchar en la Semana 6 (checkpoint) y en la Semana 12 (proyecto final).'
                : 'Puedes grabar tu diagnóstico inicial cuando estés listo desde Progreso → Ruta de certificación. Es un requisito para el certificado.'}
            </p>
            <div className="result-plan">
              <div className="result-plan__item">
                <span><BookOpen size={17} aria-hidden="true" /></span>
                <div><strong>Una unidad por semana</strong><small>Usa primero el libro; después las tareas del LMS y el Voice Lab.</small></div>
              </div>
              <div className="result-plan__item">
                <span><Mic size={17} aria-hidden="true" /></span>
                <div><strong>Grábate aunque se sienta incómodo</strong><small>Las grabaciones son evidencia, no juicio.</small></div>
              </div>
              <div className="result-plan__item">
                <span><Flame size={17} aria-hidden="true" /></span>
                <div><strong>Lleva tus preguntas al taller guiado</strong><small>Tu instructor valida tu ruta de certificación.</small></div>
              </div>
            </div>
            <div className="result-plan__actions">
              {!diagnosticSaved && (
                <Button variant="ghost" size="lg" onClick={() => setStep('diagnostic')}>Grabar diagnóstico</Button>
              )}
              <Button variant="lime" size="lg" iconRight={<ArrowRight size={17} />} onClick={enter}>
                Entrar al {BOOK.program}
              </Button>
            </div>
          </div>

          <Card tone="ink" className="onboard-result-card">
            <div className="onboard-result-card__head">
              <div>
                <div className="eyebrow">Tu ruta</div>
                <Badge tone="lime">{ROUTES.find((item) => item.id === route)?.label}</Badge>
              </div>
              <span className="onboard-result-card__avg"><Zap size={16} aria-hidden="true" /> {state.xp} XP</span>
            </div>
            <h2>{name.trim() || 'Estudiante'}</h2>
            <p>{ROUTES.find((item) => item.id === route)?.meaning}</p>
            <div className="onboard-result-card__facts">
              <span><Check size={14} aria-hidden="true" /> Código {formatAccessCode(code) || state.profile.accessCode}</span>
              {cohort && <span><Check size={14} aria-hidden="true" /> Cohorte {cohort}</span>}
            </div>
            <div className="onboard-result-card__next">
              <span className="eyebrow">Semana 1 · tu primera unidad</span>
              <div><span className="ipa">01</span><strong>{UNITS[0].title}</strong><ChevronRight size={16} aria-hidden="true" /></div>
            </div>
          </Card>
        </main>
      )}

      <footer className="onboarding__foot">
        <span><Lock size={12} aria-hidden="true" /> Sin cuentas. Tu progreso y tus grabaciones se guardan en este navegador.</span>
        <button type="button" className="text-link onboarding__foot-privacy" onClick={() => setPrivacyOpen(true)}>Privacidad</button>
        <span className="onboarding__foot-brand">{BOOK.institution}</span>
      </footer>

      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
