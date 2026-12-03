// Меню воспроизводит только применимые состояния локального каталога.
(() => {
  // Инициализирует меню демонстрационных состояний после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const menu = document.querySelector(".js-demo-menu");
      const root = document.querySelector(".js-catalog");

      if (!menu || !root || menu.dataset.initialized) return;

      menu.dataset.initialized = "true";

      // Переключает демонстрационный поиск и состояние фильтров каталога.
      menu.addEventListener("click", (event) => {
        const button = event.target.closest(".js-demo-state");

        if (!button) return;

        event.stopPropagation();

        const state = button.dataset.state;

        root.querySelector(".js-filters").reset();
        root.querySelector(".js-sort").reset();
        queueMicrotask(() => {
          root.querySelector(".filters__fields").hidden = false;
          root.querySelector(".js-filter-toggle").setAttribute("aria-expanded", "true");

          const search = root.querySelector(".js-search");
          search.value =
            { filled: "интеллект", empty: "Несуществующее мероприятие", invalid: "<тест>" }[
              state
            ] || "";
          search.dispatchEvent(new Event("input", { bubbles: true }));
          root
            .querySelector(".filters__search")
            .classList.toggle("filters__search--demo-hover", state === "hover");

          if (state === "focus" || state === "filled") search.focus({ preventScroll: true });
          else search.blur();

          if (state === "select") root.querySelector(".js-topic-trigger").click();

          menu
            .querySelectorAll(".js-demo-state")
            .forEach((item) => item.setAttribute("aria-pressed", String(item === button)));

          root.scrollIntoView({ block: "start" });
        });
      });
    },
    { once: true },
  );
})();
