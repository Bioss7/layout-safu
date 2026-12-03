// Пагинация отвечает за кнопки и фокус; отбор записей выполняет каталог.
(() => {
  // Инициализирует постраничную навигацию после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const root = document.querySelector(".js-catalog");
      const pager = root?.querySelector(".js-pagination");

      if (!pager || pager.dataset.initialized) return;

      pager.dataset.initialized = "true";

      const pages = pager.querySelector(".js-pages");
      const prev = pager.querySelector(".js-page-prev");
      const next = pager.querySelector(".js-page-next");

      let current = 1;
      let total = 0;

      // Синхронизирует компонент с данными пользовательского события.
      root.addEventListener("catalog:render", (event) => {
        current = event.detail.page;
        total = event.detail.totalPages;

        const focused = pages.contains(document.activeElement);

        pager.hidden = total <= 1;
        prev.disabled = current === 1;
        next.disabled = current >= total;
        pages.replaceChildren();

        // На узком экране одновременно видны до четырёх страниц, как в макете.
        const first = Math.max(1, Math.min(current - 1, total - 3));

        for (let number = first; number <= Math.min(total, first + 3); number++) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "pagination__button js-page";
          button.dataset.page = String(number);
          button.textContent = String(number).padStart(2, "0");
          button.setAttribute("aria-label", `Страница ${number}`);

          if (number === current) button.setAttribute("aria-current", "page");

          pages.append(button);
        }

        if (focused) pages.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
      });

      // Уведомляет каталог о выборе страницы.
      function go(page) {
        root.dispatchEvent(new CustomEvent("catalog:page", { detail: { page } }));
      }

      // Уведомляет каталог о выборе номера страницы.
      pages.addEventListener("click", (event) => {
        const button = event.target.closest(".js-page");

        if (button) go(Number(button.dataset.page));
      });

      prev.addEventListener("click", () => go(Math.max(1, current - 1)));

      next.addEventListener("click", () => go(Math.min(total, current + 1)));

      root.dispatchEvent(new CustomEvent("catalog:refresh"));
    },
    { once: true },
  );
})();
