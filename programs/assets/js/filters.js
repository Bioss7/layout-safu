// Управляет полями и раскрывающимися группами фильтров каталога.
(() => {
  "use strict";

  document.querySelectorAll(".js-catalog").forEach((catalog) => {
    const form = catalog.querySelector(".js-filters");
    const search = form?.querySelector(".js-filter-search");
    const clear = form?.querySelector(".js-filter-clear");
    const reset = form?.querySelector(".js-filter-reset");

    if (!form || !search || !clear || !reset || form.dataset.filtersReady) return;

    form.dataset.filtersReady = "true";

    const groups = [...form.querySelectorAll(".js-filter-group")];
    const checkboxes = [...form.querySelectorAll('input[type="checkbox"]')];

    search.value = new URLSearchParams(location.search).get("q") || "";

    // Передаёт выбранные значения выдаче и обновляет управляющие кнопки.
    function publishFilters() {
      const selected = {};

      checkboxes.forEach((input) => {
        if (!input.checked) return;

        const key = input.name.replace(/\[\]$/, "");

        if (!selected[key]) selected[key] = [];

        selected[key].push(input.value);
      });

      groups.forEach((group) => {
        const count = group.querySelectorAll('input[type="checkbox"]:checked').length;
        const label = group.querySelector(".js-filter-count");

        if (label) label.textContent = count ? "(" + count + ")" : "";
      });

      clear.hidden = search.value.length === 0;
      reset.disabled = !search.value && Object.keys(selected).length === 0;
      catalog.dispatchEvent(
        new CustomEvent("programs:filters-change", {
          detail: { query: search.value.trim(), selected },
        }),
      );
    }

    // Закрывает группу и синхронизирует её доступное состояние.
    function closeGroup(group) {
      const trigger = group.querySelector(".js-filter-toggle");
      const panel = document.getElementById(trigger?.getAttribute("aria-controls"));

      if (!trigger || !panel) return;

      trigger.setAttribute("aria-expanded", "false");
      panel.hidden = true;
    }

    // Очищает значения и раскрытые панели без нативного отложенного сброса.
    function resetFilters() {
      search.value = "";
      checkboxes.forEach((input) => {
        input.checked = false;
      });
      groups.forEach(closeGroup);
      publishFilters();
    }

    groups.forEach((group) => {
      const trigger = group.querySelector(".js-filter-toggle");
      const panel = document.getElementById(trigger?.getAttribute("aria-controls"));

      if (!trigger || !panel) return;

      // Раскрывает варианты с сохранением нативного управления чекбоксами.
      trigger.addEventListener("click", () => {
        const open = trigger.getAttribute("aria-expanded") !== "true";

        trigger.setAttribute("aria-expanded", String(open));
        panel.hidden = !open;
      });

      // Возвращает фокус на кнопку при закрытии группы клавишей Escape.
      group.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || panel.hidden) return;

        event.preventDefault();
        closeGroup(group);
        trigger.focus();
      });
    });

    // Предотвращает переход при отправке поиска клавишей Enter.
    form.addEventListener("submit", (event) => event.preventDefault());
    form.addEventListener("input", publishFilters);

    // Полный сброс фильтров сразу возвращает начальную выдачу.
    form.addEventListener("reset", (event) => {
      event.preventDefault();
      resetFilters();
    });

    // Очищает только поисковую строку и сохраняет выбранные категории.
    clear.addEventListener("click", () => {
      search.value = "";
      publishFilters();
      search.focus();
    });

    catalog.addEventListener("programs:filters-request", publishFilters);

    // Возвращает обычные поля в исходное состояние из меню демонстрации.
    catalog.addEventListener("programs:demo", (event) => {
      if (event.detail?.state === "default") resetFilters();
    });

    publishFilters();
  });
})();
