/**
 * ChartsOffice Progressive Web App (PWA) Registration & Install Prompt
 * Additive only: leaves desktop experience untouched.
 */
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;

    if (localStorage.getItem('chartsoffice_pwa_dismissed') === '1') return;
    if (window.matchMedia('(display-mode: standalone)').matches) return;

    showInstallBanner();
  });

  function showInstallBanner() {
    if (document.getElementById('pwa-install-banner')) return;
    const banner = document.createElement('div');
    banner.id = 'pwa-install-banner';
    banner.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:9999;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:14px;background:#0f172a;border:1px solid rgba(16,185,129,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.45);color:#f8fafc;font-family:var(--font-sans, sans-serif);font-size:12px;';
    banner.innerHTML = `
      <img src="/images/icon-192.png" alt="ChartsOffice" style="width:28px;height:28px;border-radius:8px;">
      <div style="display:flex;flex-direction:column;gap:1px;">
        <strong style="font-size:12px;color:#fff;">Install ChartsOffice App</strong>
        <span style="font-size:10.5px;color:#94a3b8;">Quick launch &amp; full-screen charts</span>
      </div>
      <button id="btn-pwa-install" type="button" style="margin-left:6px;padding:6px 12px;border-radius:10px;background:#10b981;color:#fff;font-weight:700;font-size:11px;border:none;cursor:pointer;">Install</button>
      <button id="btn-pwa-dismiss" type="button" title="Dismiss" style="padding:4px 6px;border-radius:8px;background:transparent;color:#94a3b8;font-size:13px;border:none;cursor:pointer;">✕</button>
    `;
    document.body.appendChild(banner);

    document.getElementById('btn-pwa-install')?.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (_) {}
      deferredPrompt = null;
      banner.remove();
    });

    document.getElementById('btn-pwa-dismiss')?.addEventListener('click', () => {
      localStorage.setItem('chartsoffice_pwa_dismissed', '1');
      banner.remove();
    });
  }
})();
