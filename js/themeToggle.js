(() => {
    const button = document.getElementById('themeToggleFab');
    if (!button) return;

    const storageKey = 'gympilot-theme';
    const body = document.body;
    const label = button.querySelector('.theme-toggle-label');
    const icon = button.querySelector('.theme-toggle-icon');
    let currentTheme = 'original';

    try {
        currentTheme = localStorage.getItem(storageKey) === 'luxe' ? 'luxe' : 'original';
    } catch (error) {
        console.warn('GymPilot could not read the saved theme preference.', error);
    }

    const renderTheme = () => {
        const isLuxe = currentTheme === 'luxe';
        if (isLuxe) body.dataset.theme = 'luxe';
        else delete body.dataset.theme;

        button.setAttribute('aria-pressed', String(isLuxe));
        button.setAttribute('aria-label', isLuxe ? 'Switch to original theme' : 'Switch to Luxe theme');
        button.setAttribute('title', isLuxe ? 'Switch to original theme' : 'Switch to Luxe theme');
        label.textContent = isLuxe ? 'Original theme' : 'Luxe theme';
        icon.textContent = isLuxe ? '◈' : '✦';
        window.dispatchEvent(new CustomEvent('gympilot-theme-change', {
            detail: { theme: currentTheme }
        }));
    };

    renderTheme();
    button.addEventListener('click', () => {
        currentTheme = currentTheme === 'luxe' ? 'original' : 'luxe';
        renderTheme();
        try {
            localStorage.setItem(storageKey, currentTheme);
        } catch (error) {
            console.warn('GymPilot could not save the theme preference.', error);
        }
    });
})();
