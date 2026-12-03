// Адаптировано из abiturient/assets/js/accordion.js; ответы независимы.
(() => {
  // Инициализирует раскрывающиеся блоки после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      document.querySelectorAll(".js-accordion").forEach((root) => {
        if (root.dataset.initialized) return;

        const trigger = root.querySelector(".js-accordion-trigger");
        const body = root.querySelector(".js-accordion-body");

        if (!trigger || !body) return;

        root.dataset.initialized = "true";

        // Переключает видимость ответа и доступное состояние кнопки.
        trigger.addEventListener("click", () => {
          const expanded = trigger.getAttribute("aria-expanded") !== "true";

          trigger.setAttribute("aria-expanded", String(expanded));
          root.classList.toggle("accordion--open", expanded);
          body.hidden = !expanded;
        });
      });
    },
    { once: true },
  );
})();
