// Показывает страницы выдачи и передаёт выбор каталогу через DOM-событие.
(() => {
  "use strict";

  document.querySelectorAll(".js-catalog").forEach((catalog) => {
    const pagination = catalog.querySelector(".js-pagination");
    const pages = pagination?.querySelector(".js-pagination-pages");
    const previous = pagination?.querySelector(".js-pagination-previous");
    const next = pagination?.querySelector(".js-pagination-next");

    if (!pagination || !pages || !previous || !next || pagination.dataset.paginationReady) return;

    pagination.dataset.paginationReady = "true";

    let currentPage = 1;
    let totalPages = 0;

    // Ограничивает переход доступным диапазоном страниц.
    function choosePage(number) {
      if (number < 1 || number > totalPages || number === currentPage) return;

      catalog.dispatchEvent(new CustomEvent("programs:page-change", { detail: { page: number } }));
      const active = pages.querySelector('[aria-current="page"]');

      active?.focus({ preventScroll: true });
    }

    // Обновляет номера, крайние кнопки и доступность пагинации.
    catalog.addEventListener("programs:pagination-render", (event) => {
      currentPage = event.detail.page;
      totalPages = event.detail.totalPages;
      pagination.hidden = totalPages < 2;
      previous.disabled = currentPage <= 1;
      next.disabled = currentPage >= totalPages;
      pages.replaceChildren();

      // Четыре номера вместе со стрелками помещаются на узком экране.
      const start = Math.max(1, Math.min(currentPage - 1, totalPages - 3));
      const end = Math.min(totalPages, start + 3);

      for (let number = start; number <= end; number += 1) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "pagination__button js-pagination-page";
        button.dataset.page = String(number);
        button.textContent = String(number).padStart(2, "0");
        button.setAttribute("aria-label", "Страница " + number);

        if (number === currentPage) button.setAttribute("aria-current", "page");

        pages.append(button);
      }
    });

    // Выбирает номер страницы при обычном клике или активации с клавиатуры.
    pages.addEventListener("click", (event) => {
      const button = event.target.closest(".js-pagination-page");

      if (button) choosePage(Number(button.dataset.page));
    });

    // Переключает соседние страницы, сохраняя блокировку крайних переходов.
    previous.addEventListener("click", () => choosePage(currentPage - 1));
    next.addEventListener("click", () => choosePage(currentPage + 1));
    catalog.dispatchEvent(new CustomEvent("programs:pagination-request"));
  });
})();
