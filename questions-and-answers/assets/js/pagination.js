// Адаптация локальной пагинации events. Число страниц зависит от реальных записей.
(() => {
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const root = document.querySelector(".js-catalog");
      const pager = root?.querySelector(".js-pagination");
      if (!pager || pager.dataset.initialized) return;
      const pages = pager.querySelector(".js-pages");
      const previous = pager.querySelector(".js-page-previous");
      const next = pager.querySelector(".js-page-next");
      if (!pages || !previous || !next) return;
      pager.dataset.initialized = "true";
      const size = Math.max(1, Number(pager.dataset.pageSize) || 10);
      let cards = [...root.querySelectorAll(".js-question")].filter((card) => !card.hidden);
      let page = 1;
      function render() {
        const total = Math.max(1, Math.ceil(cards.length / size));
        page = Math.min(page, total);
        cards.forEach((card, index) => {
          card.hidden = Math.floor(index / size) !== page - 1;
        });
        pages.replaceChildren();
        for (let index = 1; index <= total; index++) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "pagination__button";
          button.textContent = String(index).padStart(2, "0");
          button.setAttribute("aria-label", `Страница ${index}`);
          if (index === page) button.setAttribute("aria-current", "page");
          button.addEventListener("click", () => {
            page = index;
            render();
            pages.querySelector('[aria-current="page"]').focus();
          });
          pages.append(button);
        }
        previous.disabled = page === 1;
        next.disabled = page === total;
      }
      previous.addEventListener("click", () => {
        page--;
        render();
      });
      next.addEventListener("click", () => {
        page++;
        render();
      });
      root.addEventListener("catalog:filtered", (event) => {
        cards = event.detail.cards;
        page = 1;
        render();
      });
      render();
    },
    { once: true },
  );
})();
