import { inApp } from '../audio/backend';
import { useStudio } from '../studio';
import { updates, useUpdates } from '../updates';

/** The button that goes with whatever comes next: get it, wait, or restart. */
function Next() {
  const { offer, step, progress } = useUpdates((s) => s);
  const recording = useStudio((s) => !!s.recording);
  if (step === 'installed') {
    return <button type="button" className="button primary" disabled={recording} onClick={() => void updates.restart()}>Restart OpenRiff</button>;
  }
  if (step === 'installing') {
    return <button type="button" className="button primary" disabled><i className="spinner" />{progress > 0 && progress < 1 ? `Downloading ${Math.round(progress * 100)}%` : 'Updating…'}</button>;
  }
  return <button type="button" className="button primary" disabled={recording} onClick={() => void updates.install()}>{offer?.page ? 'Get it' : 'Update'}</button>;
}

/** Says when there's a new version. */
export function UpdateNotice() {
  const { offer, notify, step, problem } = useUpdates((s) => s);
  if (!offer || !notify) return null;
  return (
    <div className="update-notice" role="status">
      <div>
        <strong>{step === 'installed' ? `OpenRiff ${offer.version} is ready` : `OpenRiff ${offer.version} is out`}</strong>
        {problem && <p className="problem">{problem}</p>}
      </div>
      {(step === 'idle' || step === 'installed') && <button type="button" className="button" onClick={() => updates.later()}>Later</button>}
      <Next />
    </div>
  );
}

export function UpdateSettings() {
  const { version, offer, step, message, problem, automatic } = useUpdates((s) => s);
  if (!inApp) return null;
  return (
    <section className="update-settings">
      <h3>Updates</h3>
      <div className="row">
        <span>{offer ? `OpenRiff ${offer.version} is out. You have ${version}.` : `OpenRiff ${version}`}</span>
        {offer ? <Next /> : <button type="button" className="button" disabled={step === 'checking'} onClick={() => void updates.check()}>
          {step === 'checking' && <i className="spinner" />}Check for updates
        </button>}
      </div>
      {offer?.notes && <p className="hint notes">{offer.notes}</p>}
      {message && <p className="hint" role="status">{message}</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      <label className="row">
        <input type="checkbox" checked={automatic} onChange={(e) => updates.setAutomatic(e.target.checked)} />
        Look for updates automatically
      </label>
    </section>
  );
}
