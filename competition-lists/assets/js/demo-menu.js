// Меню проверки по образцу events/scientists; демонстрация не меняет внешние данные.
(() => {
  "use strict";

  // Переключает только применимые состояния страницы конкурсного списка.
  function initDemoMenu() {
    const menu = document.querySelector(".js-demo-menu");
    const root = document.querySelector(".js-catalog");

    if (!menu || !root || menu.dataset.demoReady) return;

    menu.dataset.demoReady = "true";

    menu.addEventListener("click", (event) => {
      const button = event.target.closest(".js-demo-state");

      if (!button) return;

      menu.querySelectorAll(".js-demo-state").forEach((item) => {
        item.setAttribute("aria-pressed", String(item === button));
      });

      root.dispatchEvent(
        new CustomEvent("competition:demo", {
          detail: { state: button.dataset.state },
        }),
      );
      menu.open = false;
    });
  }

  document.addEventListener("DOMContentLoaded", initDemoMenu, { once: true });
})();
