import { useEffect, useRef } from 'react';

/**
 * Prints an HTML report inside this page (no popup: those are blocked on iOS
 * and in the installed app), then calls `onDone` once the print dialog closes.
 * The `.print-report` styles in fixes.css hide everything else when printing.
 */
export function PrintReport({ html, onDone }: { html: string | null; onDone: () => void }) {
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (!html) return;
    const done = () => doneRef.current();
    window.addEventListener('afterprint', done, { once: true });
    const timer = window.setTimeout(() => window.print(), 60);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [html]);

  if (!html) return null;
  return <div className="print-report" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}
