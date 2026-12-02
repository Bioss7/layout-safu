(() => {
  function initCookieBanner() {
    const banner = document.querySelector(".js-cookie-banner");
    if (!banner || banner.dataset.initialized === "true") return;
    banner.dataset.initialized = "true";

    const storageKey = "safu-cookie-consent-v1";
    let consent = null;
    try {
      consent = window.localStorage.getItem(storageKey);
    } catch {
      // В приватном режиме хранилище может быть недоступно: выбор остаётся локальным.
    }
    if (consent === "all" || consent === "necessary") return;

    banner.hidden = false;
    banner.querySelectorAll(".js-cookie-banner-choice").forEach((button) => {
      button.addEventListener("click", () => {
        try {
          window.localStorage.setItem(storageKey, button.dataset.cookieConsent);
        } catch {
          // Отказ хранилища не должен мешать закрытию баннера.
        }
        banner.hidden = true;
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCookieBanner, { once: true });
  } else {
    initCookieBanner();
  }
})();
