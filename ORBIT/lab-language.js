let hindi = localStorage.getItem('orbit-language') === 'hi';
export const tr = (en, hi) => hindi ? hi : en;
export function initLanguage() {
  const button = document.querySelector('#orbit-language');
  function refresh() {
    document.documentElement.lang = hindi ? 'hi' : 'en';
    button.textContent = hindi ? 'English' : 'हिन्दी';
    button.setAttribute('aria-label', hindi ? 'Switch to English' : 'हिन्दी में देखें');
    for (const element of document.querySelectorAll('[data-hi]')) {
      element.dataset.en ??= element.textContent;
      element.textContent = tr(element.dataset.en, element.dataset.hi);
    }
    document.dispatchEvent(new Event('orbit-language'));
  }
  button.addEventListener('click', () => {
    hindi = !hindi;
    localStorage.setItem('orbit-language', hindi ? 'hi' : 'en');
    refresh();
  });
  refresh();
}
