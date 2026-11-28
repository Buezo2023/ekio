/**
 * Recursos de la identidad visual de ekio.
 */

type Surface = 'light' | 'blue';

/** Logotipo oficial para fondos claros y oscuros. */
export function BrandImagotipo({ surface = 'light', className = '' }: { surface?: Surface; className?: string }) {
  return (
    <img
      className={`brand-imagotipo ${className}`}
      src={surface === 'blue' ? '/brand/ekio-wordmark-white.svg' : '/brand/ekio-wordmark-color.svg'}
      width={322}
      height={124}
      alt="ekio"
    />
  );
}

/** Símbolo de voz de ekio. */
export function BrandSymbol({ className = '' }: { className?: string }) {
  return <img className={`brand-symbol ${className}`} src="/brand/ekio-symbol-white.svg" width={210} height={200} alt="" aria-hidden="true" />;
}

export type ConnyPose = 'wave' | 'shield' | 'balloons';

/** Conserva la interfaz de ilustraciones de logros sin mostrar la mascota de la marca anterior. */
export function Conny({ pose = 'wave', className = '', decorative = false }: { pose?: ConnyPose; className?: string; decorative?: boolean }) {
  return (
    <img
      className={`conny conny--${pose} ${className}`}
      src="/brand/ekio-symbol-color.svg"
      width={210}
      height={200}
      alt={decorative ? '' : 'Símbolo de ekio'}
      aria-hidden={decorative ? 'true' : undefined}
      loading="lazy"
      decoding="async"
    />
  );
}
