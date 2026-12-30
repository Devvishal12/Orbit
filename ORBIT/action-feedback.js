const pending = new WeakMap();

export async function withButtonFeedback(button, action, labels = {}) {
  const previous = pending.get(button);
  if (previous?.busy || button.disabled) return;
  if (previous) {
    clearTimeout(previous.timeout);
    previous.label.remove();
  }
  const label = document.createElement('span');
  label.className = 'action-feedback';
  label.setAttribute('role', 'status');
  button.append(label);
  const state = { label, busy: true };
  pending.set(button, state);
  button.dataset.actionState = 'loading';
  button.setAttribute('aria-busy', 'true');
  label.textContent = ' · ' + (labels.loading ?? 'Loading…');
  let success = false;
  try {
    success = (await action()) !== false;
  } catch {
    // Existing action details remain in their panel, while the button offers a retry.
  } finally {
    state.busy = false;
    button.removeAttribute('aria-busy');
    button.dataset.actionState = success ? 'success' : 'error';
    label.textContent = ' · ' + (success ? (labels.success ?? 'Done') : (labels.error ?? 'Try again'));
    state.timeout = setTimeout(() => {
      label.remove();
      delete button.dataset.actionState;
      pending.delete(button);
    }, 2400);
  }
}
