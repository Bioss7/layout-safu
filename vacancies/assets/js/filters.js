// Сворачивает поля фильтров, сохраняя их выбранные значения.
(() => {
  // Подключает кнопку раскрытия панели фильтров.
  function initFilters() {
    const button = document.querySelector(".js-filters-toggle");
    const fields = document.getElementById(button?.getAttribute("aria-controls"));

    if (!button || !fields || button.dataset.initialized) return;

    button.dataset.initialized = "true";

    // Меняет видимость полей и доступное название кнопки.
    button.addEventListener("click", () => {
      const expanded = button.getAttribute("aria-expanded") !== "true";

      button.setAttribute("aria-expanded", String(expanded));
      button.setAttribute("aria-label", expanded ? "Свернуть фильтры" : "Развернуть фильтры");
      fields.hidden = !expanded;
      button.closest(".filters").classList.toggle("filters--collapsed", !expanded);

      if (!expanded) {
        fields.querySelectorAll(".js-topic-trigger[aria-expanded=true]").forEach((trigger) => {
          trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        });
      }
    });

    // Меню состояний должно показывать открываемое поле даже после сворачивания панели.
    button.closest(".js-catalog").addEventListener("catalog:demo-search", () => {
      fields.hidden = false;
      button.closest(".filters").classList.remove("filters--collapsed");
      button.setAttribute("aria-expanded", "true");
      button.setAttribute("aria-label", "Свернуть фильтры");
    });
  }

  document.addEventListener("DOMContentLoaded", initFilters, { once: true });
})();
