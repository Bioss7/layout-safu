// Настраивает постраничное переключение карточек в изолированной области видимости.
(() => {
  // Подключает постраничное переключение панелей с карточками.
  function initPagination(root) {
    const pager = root.querySelector(".js-pagination");
    const panels = [...root.querySelectorAll(".js-page-panel")];

    if (!pager || panels.length < 2 || pager.dataset.initialized) return;

    const pages = [...pager.querySelectorAll(".js-page")];
    const previous = pager.querySelector(".js-page-prev");
    const next = pager.querySelector(".js-page-next");
    const status = pager.querySelector(".js-pagination-status");

    if (!previous || !next || !status || pages.length !== panels.length) return;

    pager.dataset.initialized = "true";
    pager.hidden = false;

    let current = 0;

    // Показывает выбранную страницу и обновляет доступность навигации.
    function selectPage(index) {
      if (index === current || index < 0 || index >= pages.length) return;

      panels[current].hidden = true;
      pages[current].removeAttribute("aria-current");
      current = index;
      panels[current].hidden = false;
      pages[current].setAttribute("aria-current", "page");

      // Сохраняем фокус внутри пагинации, если стрелка стала недоступной.
      const focused = document.activeElement;

      previous.disabled = current === 0;
      next.disabled = current === pages.length - 1;

      if ((focused === previous && previous.disabled) || (focused === next && next.disabled)) {
        pages[current].focus();
      }

      status.textContent = `Страница ${current + 1} из ${pages.length}`;
    }

    pages.forEach((button, index) => {
      button.addEventListener("click", () => selectPage(index));
    });

    previous.addEventListener("click", () => selectPage(current - 1));

    next.addEventListener("click", () => selectPage(current + 1));
  }

  document.addEventListener(
    "DOMContentLoaded",
    () => document.querySelectorAll(".js-paginated-catalog").forEach(initPagination),
    { once: true },
  );
})();
