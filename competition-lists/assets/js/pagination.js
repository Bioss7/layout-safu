// Управляет номерами страниц, не вмешиваясь в отбор записей каталога.
(() => {
  // Подключает доступную навигацию и синхронизирует её с выдачей.
  function initPagination() {
    const root = document.querySelector(".js-catalog");
    const nav = root?.querySelector(".js-pagination");

    if (!nav || nav.dataset.initialized) return;

    nav.dataset.initialized = "true";

    const list = nav.querySelector(".js-page-list");
    const prev = nav.querySelector(".js-page-prev");
    const next = nav.querySelector(".js-page-next");
    const mobile = window.matchMedia("(max-width: 576px)");
    const buttons = Array.from({ length: 6 }, () => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pagination__button";
      return button;
    });

    let page = 1;
    let pageCount = 1;

    list.replaceChildren(...buttons);

    // Запрашивает переход; допустимость номера контролирует каталог.
    function requestPage(number) {
      const focused = document.activeElement;
      const restoreFocus = nav.contains(focused);

      root.dispatchEvent(new CustomEvent("catalog:page", { detail: { page: number } }));

      if (!restoreFocus || nav.hidden) return;

      if (focused === prev && !prev.disabled) prev.focus({ preventScroll: true });
      else if (focused === next && !next.disabled) next.focus({ preventScroll: true });
      else list.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    }

    // Сохраняет текущую и крайние страницы в компактном мобильном варианте Figma.
    function pageNumbers() {
      const first = Math.max(1, Math.min(page - 2, pageCount - buttons.length + 1));

      if (!mobile.matches || pageCount <= 5) {
        return Array.from(
          { length: Math.min(pageCount, buttons.length) },
          (_, index) => first + index,
        );
      }

      if (page <= 3) return [1, 2, 3, "...", pageCount];

      if (page >= pageCount - 2) return [1, "...", pageCount - 2, pageCount - 1, pageCount];

      return [1, "...", page, "...", pageCount];
    }

    // Обновляет окно номеров, текущую страницу и доступность стрелок.
    function renderNavigation() {
      nav.hidden = pageCount <= 1;
      prev.disabled = page <= 1;
      next.disabled = page >= pageCount;

      const nodes = pageNumbers().map((number, index) => {
        if (number === "...") {
          const ellipsis = document.createElement("span");

          ellipsis.className = "pagination__ellipsis";
          ellipsis.textContent = "...";
          ellipsis.setAttribute("aria-hidden", "true");
          return ellipsis;
        }

        const button = buttons[index];

        button.dataset.page = number;
        button.textContent = String(number).padStart(2, "0");
        button.setAttribute("aria-label", "Страница " + number);

        if (number === page) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");

        return button;
      });

      list.replaceChildren(...nodes);
    }

    // Получает число страниц и выбранный номер после изменения выдачи.
    root.addEventListener("catalog:results", (event) => {
      page = event.detail.page;
      pageCount = event.detail.pageCount;
      renderNavigation();
    });

    mobile.addEventListener("change", renderNavigation);

    // Обрабатывает клик по номеру страницы делегированным обработчиком.
    list.addEventListener("click", (event) => {
      const button = event.target.closest(".pagination__button");

      if (button) requestPage(Number(button.dataset.page));
    });

    // Переходит на предыдущую страницу.
    prev.addEventListener("click", () => requestPage(page - 1));

    // Переходит на следующую страницу.
    next.addEventListener("click", () => requestPage(page + 1));

    root.dispatchEvent(new Event("catalog:pagination-ready"));
  }

  document.addEventListener("DOMContentLoaded", initPagination, { once: true });
})();
