/* ThinkingModal — a short "working on it" moment between the visitor's input
   and their result, shared by the ROI calculator and the Lab Health Check.
   Each line names a real step of the calculation with the visitor's own
   numbers, ticked off one after another so the result feels worked out for
   them, not looked up. The pace is fixed (about half a second a line); under
   prefers-reduced-motion it is shorter and the spinner is a still dot. */
import React from 'react';

interface Props {
  /** Conversational opener, e.g. "Thanks, Jane. Building your payback report." */
  title: string;
  steps: string[];
  /** Called once every step is ticked. */
  onDone: () => void;
  doneLabel?: string;
  /** Optional live drawing of the visitor's own data, redrawn as steps finish. */
  visual?: (p: { n: number; total: number; stepMs: number }) => React.ReactNode;
}

const STEP_MS = 650;
const STEP_MS_REDUCED = 220;

/** "jane@acme.com" or "jane@acme.com and 2 colleagues" */
export const recipients = (email: string, colleagues?: string[]) =>
  colleagues && colleagues.length ? `${email} and ${colleagues.length} colleague${colleagues.length === 1 ? '' : 's'}` : email;

export default function ThinkingModal({ title, steps, onDone, doneLabel = 'Ready.', visual }: Props) {
  const [n, setN] = React.useState(0); // steps finished
  const [stepMs, setStepMs] = React.useState(STEP_MS);
  const ref = React.useRef<HTMLDivElement>(null);
  const done = React.useRef(onDone);
  done.current = onDone;

  React.useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ms = reduced ? STEP_MS_REDUCED : STEP_MS;
    setStepMs(ms);
    const timers = steps.map((_, k) => window.setTimeout(() => setN(k + 1), ms * (k + 1)));
    timers.push(window.setTimeout(() => done.current(), ms * steps.length + (reduced ? 150 : 450)));
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { timers.forEach(clearTimeout); document.body.style.overflow = prev; };
  }, [steps.length]);

  const finished = n >= steps.length;
  return (
    <div className="lm-think" role="dialog" aria-modal="true" aria-labelledby="lm-think-t">
      <div className="lm-think__card lm-fade" ref={ref} tabIndex={-1}>
        <span className="lm-panel__glow" aria-hidden="true" />
        <div className="lm-think__who">
          <span>LabsCubed analysis</span>
        </div>
        <p id="lm-think-t" className="lm-think__t">{title}</p>
        {visual && <div className="lm-think__vis" aria-hidden="true">{visual({ n, total: steps.length, stepMs })}</div>}
        <ol className="lm-think__steps" aria-live="polite">
          {steps.map((s, k) => {
            const state = k < n ? 'done' : k === n ? 'active' : 'todo';
            if (state === 'todo') return null;
            return (
              <li key={k} className="lm-think__step lm-fade" data-state={state}>
                <span className="lm-think__ico" aria-hidden="true">
                  {state === 'done'
                    ? <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    : <i />}
                </span>
                <span>{s}</span>
              </li>
            );
          })}
        </ol>
        <div className="lm-think__bar" aria-hidden="true"><i style={{ width: `${(n / steps.length) * 100}%` }} /></div>
        <div className="lm-think__foot">{finished ? doneLabel : `Step ${Math.min(n + 1, steps.length)} of ${steps.length}`}</div>
      </div>
    </div>
  );
}
