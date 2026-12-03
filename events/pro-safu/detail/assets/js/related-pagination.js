// Адаптация science-services/detail/catalog-pagination: на широком экране видны все карточки.
(() => {
  // Подключает постраничную навигацию внутри блока связанных мероприятий.
  function init(root) {
    const pager = root.querySelector(".js-pagination");
    const cards = [...root.querySelectorAll(".js-related-card")];
    const pages = [...root.querySelectorAll(".js-page")];
    const previous = pager?.querySelector(".js-page-prev");
    const next = pager?.querySelector(".js-page-next");
    const status = pager?.querySelector(".js-pagination-status");

    if (
      !pager ||
      !previous ||
      !next ||
      !status ||
      cards.length < 2 ||
      pages.length !== cards.length ||
      root.dataset.initialized
    )
      return;

    root.dataset.initialized = "true";

    const mobile = matchMedia("(max-width: 576px)");

    let current = 0;

    // Обновляет видимые карточки и состояние постраничной навигации.
    function render() {
      const focused = document.activeElement;

      cards.forEach((card, i) => {
        card.hidden = mobile.matches && i !== current;
      });

      pages.forEach((button, i) => {
        if (i === current) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });

      pager.hidden = !mobile.matches;
      previous.disabled = current === 0;
      next.disabled = current === cards.length - 1;

      // Не оставляем фокус на скрытой карточке или недоступной стрелке.
      if (
        mobile.matches &&
        ((focused === previous && previous.disabled) ||
          (focused === next && next.disabled) ||
          cards.some((card) => card.hidden && card.contains(focused)))
      ) {
        pages[current].focus({ preventScroll: true });
      } else if (!mobile.matches && pager.contains(focused)) {
        cards[current].querySelector("a")?.focus({ preventScroll: true });
      }

      status.textContent = `Мероприятие ${current + 1} из ${cards.length}`;
    }

    // Переключает страницу связанных мероприятий.
    function select(index) {
      if (index < 0 || index >= cards.length || index === current) return;

      current = index;
      render();
    }

    pages.forEach((button, index) => button.addEventListener("click", () => select(index)));

    previous.addEventListener("click", () => select(current - 1));

    next.addEventListener("click", () => select(current + 1));

    mobile.addEventListener("change", render);

    render();
  }

  // Находит блоки связанных мероприятий и запускает их инициализацию.
  const start = () => document.querySelectorAll(".js-related-events").forEach(init);

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
