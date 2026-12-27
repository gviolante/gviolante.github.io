// Executa antes do CSS para restaurar o tema salvo sem piscar.
// Sem preferência salva, detecta automaticamente pelo horário local:
// período diurno (06h–17h59) abre no claro; período noturno (18h–05h59) abre no escuro.
(() => {
  const storageKey = 'portfolio-theme';
  const readStored = (value) => (value === 'dark' || value === 'light' ? value : null);
  const getTimeTheme = () => {
    const hour = new Date().getHours();
    return hour >= 6 && hour < 18 ? 'light' : 'dark';
  };

  let stored = null;
  let storageWritable = true;
  try {
    stored = readStored(localStorage.getItem(storageKey));
  } catch {
    storageWritable = false;
    /* Armazenamento pode estar indisponível. */
  }
  let userOverride = stored !== null;
  let theme = stored ?? getTimeTheme();

  function syncToggle(button) {
    if (!button) return;
    const isDark = theme === 'dark';
    const label = isDark ? button.dataset.labelLight : button.dataset.labelDark;
    button.setAttribute('aria-pressed', String(isDark));
    if (label) {
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    }
  }

  function applyTheme(notify = false) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themeSource = userOverride ? 'user' : 'auto';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#141914' : '#F4EFE6');
    syncToggle(document.querySelector('.theme-toggle'));
    if (notify) {
      window.dispatchEvent(new CustomEvent('portfolio-theme-change', { detail: { theme, source: userOverride ? 'user' : 'auto' } }));
    }
  }

  applyTheme(false);

  function syncFromStorageOrClock() {
    let nextStored = null;
    try {
      nextStored = readStored(localStorage.getItem(storageKey));
    } catch {
      storageWritable = false;
      if (userOverride) return;
    }
    if (!storageWritable && userOverride && nextStored === null) return;
    const nextOverride = nextStored !== null;
    const nextTheme = nextStored ?? getTimeTheme();
    const changed = nextTheme !== theme;
    userOverride = nextOverride;
    theme = nextTheme;
    if (changed) {
      applyTheme(true);
    } else {
      document.documentElement.dataset.themeSource = userOverride ? 'user' : 'auto';
    }
  }

  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) {
      const nextStored = readStored(event.newValue);
      userOverride = nextStored !== null;
      const next = nextStored ?? getTimeTheme();
      if (next !== theme) {
        theme = next;
        applyTheme(true);
      } else {
        document.documentElement.dataset.themeSource = userOverride ? 'user' : 'auto';
      }
    }
  });

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    syncFromStorageOrClock();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden || userOverride) return;
    syncFromStorageOrClock();
  });

  function bindToggle() {
    const button = document.querySelector('.theme-toggle');
    if (!button) return;
    button.hidden = false;
    syncToggle(button);
    let timer = 0;
    button.addEventListener('click', () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      userOverride = true;
      try {
        localStorage.setItem(storageKey, theme);
        storageWritable = true;
      } catch {
        storageWritable = false;
        /* Alternância continua funcionando nesta sessão. */
      }
      button.classList.remove('is-switching');
      void button.offsetWidth;
      button.classList.add('is-switching');
      clearTimeout(timer);
      timer = setTimeout(() => button.classList.remove('is-switching'), 260);
      applyTheme(true);
    });
  }

  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    bindToggle();
  } else {
    document.addEventListener('DOMContentLoaded', bindToggle);
  }
})();
