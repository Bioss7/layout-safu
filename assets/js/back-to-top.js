// Настраивает кнопку возврата к началу страницы в изолированной области видимости.
(() => {
  // Подключает кнопку возврата к началу страницы.
  function initBackToTop() {
    const button = document.querySelector(".js-back-to-top");

    if (!button || button.dataset.backToTopReady) return;

    button.dataset.backToTopReady = "true";

    const footer = document.querySelector("footer");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;

    // Обновляет видимость кнопки и её отступ над подвалом.
    function update() {
      frame = 0;

      // Поднимаем фиксированную кнопку на высоту видимой части всего подвала.
      // Базовый отступ остаётся в CSS и меняется вместе с брейкпоинтом.
      const footerOffset = footer
        ? Math.max(0, window.innerHeight - footer.getBoundingClientRect().top)
        : 0;

      button.style.setProperty("--back-to-top-footer-offset", `${footerOffset}px`);
      button.hidden = window.scrollY < window.innerHeight;
    }

    // Планирует обновление положения кнопки на ближайший кадр.
    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    // Прокручивает страницу к началу с учётом предпочтения уменьшенного движения.
    button.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
    });

    window.addEventListener("scroll", scheduleUpdate, { passive: true });

    window.addEventListener("resize", scheduleUpdate);

    window.addEventListener("pageshow", scheduleUpdate);

    // Учитываем загрузку изображений, раскрытие блоков и изменение высоты страницы.
    const observer = new ResizeObserver(scheduleUpdate);
    observer.observe(document.body);

    if (footer) observer.observe(footer);

    update();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBackToTop, { once: true });
  } else {
    initBackToTop();
  }
})();
