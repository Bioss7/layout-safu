// Настраивает баннер согласия на cookie в изолированной области видимости.
(() => {
  // Показывает баннер при отсутствии сохранённого согласия и подключает выбор.
  function initCookieBanner() {
    const banner = document.querySelector(".js-cookie-banner");

    if (!banner || banner.dataset.initialized === "true") return;

    banner.dataset.initialized = "true";

    const storageKey = "safu-cookie-consent-v1";

    let consent = null;

    try {
      consent = window.localStorage.getItem(storageKey);
    } catch {
      // При отказе чтения показываем баннер без сохранённого выбора.
      console.warn(
        "[cookie-banner] Не удалось прочитать согласие из localStorage; баннер будет показан.",
      );
    }

    if (consent === "all" || consent === "necessary") return;

    banner.hidden = false;

    banner.querySelectorAll(".js-cookie-banner-choice").forEach((button) => {
      // Сохраняет выбранный вариант согласия и скрывает баннер.
      button.addEventListener("click", () => {
        try {
          window.localStorage.setItem(storageKey, button.dataset.cookieConsent);
        } catch {
          // Отказ хранилища не должен мешать закрытию баннера.
          console.warn(
            "[cookie-banner] Не удалось сохранить согласие в localStorage; выбор действует до перезагрузки страницы.",
          );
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
