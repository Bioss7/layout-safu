// Сворачивает каждую панель фильтров, сохраняя выбранные параметры.
(() => {
  // Подключает независимые кнопки обеих вкладок каталога.
  function initFilters() {
    document.querySelectorAll(".js-filters-toggle").forEach((button) => {
      const fields = document.getElementById(button.getAttribute("aria-controls"));
      const root = button.closest(".js-catalog");

      if (!fields || !root || button.dataset.initialized) return;

      button.dataset.initialized = "true";

      // Общая оболочка принимает состояние только видимой вкладки, включая восстановление после переключения.
      function syncCollapsed() {
        const activeButton = root.querySelector(
          ".js-catalog-filters:not([hidden]) .js-filters-toggle",
        );
        const sidebar = root.querySelector(".js-catalog-sidebar") || button.closest(".filters");

        sidebar?.classList.toggle(
          "filters--collapsed",
          activeButton?.getAttribute("aria-expanded") === "false",
        );
      }

      // Обновляет видимость, доступное название и открытые вложенные контролы.
      function setExpanded(expanded) {
        button.setAttribute("aria-expanded", String(expanded));
        button.setAttribute("aria-label", expanded ? "Свернуть фильтры" : "Развернуть фильтры");
        fields.hidden = !expanded;
        syncCollapsed();

        if (!expanded) {
          fields.querySelectorAll(".js-topic-trigger[aria-expanded=true]").forEach((trigger) => {
            trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
          });
          fields.querySelectorAll(".js-calendar").forEach((calendar) => {
            calendar.dispatchEvent(new Event("calendar:close"));
          });
        }
      }

      button.addEventListener("click", () =>
        setExpanded(button.getAttribute("aria-expanded") !== "true"),
      );

      // Служебные состояния открывают нужное поле даже после сворачивания панели.
      root.addEventListener("catalog:demo-search", (event) => {
        if (event.detail.state !== "filters-collapsed") setExpanded(true);
      });
      root.addEventListener("catalog:tab", syncCollapsed);
      root.addEventListener("catalog:results", syncCollapsed);
      syncCollapsed();
    });
  }

  document.addEventListener("DOMContentLoaded", initFilters, { once: true });
})();
