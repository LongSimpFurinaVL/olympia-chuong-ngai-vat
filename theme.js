(() => {
  const root = document.documentElement;
  const storageKey = 'olympia-theme';
  try {
    root.dataset.theme = localStorage.getItem(storageKey) === 'dark' ? 'dark' : 'light';
  } catch {
    root.dataset.theme = 'light';
  }

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('themeToggle');
    const label = () => {
      const dark = root.dataset.theme === 'dark';
      button.textContent = dark ? 'Bật chế độ sáng' : 'Bật chế độ tối';
    };
    label();
    button.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      label();
      try { localStorage.setItem(storageKey, root.dataset.theme); } catch {}
    });
    window.addEventListener('storage', event => {
      if (event.key !== storageKey) return;
      root.dataset.theme = event.newValue === 'dark' ? 'dark' : 'light';
      label();
    });
  });
})();
