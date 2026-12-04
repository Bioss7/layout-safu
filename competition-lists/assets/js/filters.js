// Адаптация поисковых хуков scientists и чекбоксов programs.
(() => {
  "use strict";

  // Отправляет подтверждённый код и четыре независимых булевых фильтра в выдачу.
  function initFilters() {
    const root = document.querySelector(".js-catalog");
    const form = root?.querySelector(".js-search-form");
    const filters = root?.querySelector(".js-filters");
    const search = root?.querySelector(".js-search");
    const clear = root?.querySelector(".js-search-clear");
    const icon = root?.querySelector(".js-search-icon");

    if (!form || !filters || !search || !clear || !icon || form.dataset.filtersReady) return;

    form.dataset.filtersReady = "true";

    let query = "";

    // Оформление заполненного поля не выполняет поиск до отправки формы.
    function syncSearch() {
      clear.hidden = search.value.length === 0;
      icon.hidden = search.value.length > 0;
    }

    // Не сохраняет запрос в URL или хранилище и не выполняет сетевую отправку.
    function publishFilters() {
      const selected = [...filters.querySelectorAll("input:checked")].map((input) => input.name);

      root.dispatchEvent(new CustomEvent("competition:filters", { detail: { query, selected } }));
      syncSearch();
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      query = search.value.trim();
      publishFilters();
    });

    filters.addEventListener("submit", (event) => event.preventDefault());
    filters.addEventListener("change", publishFilters);

    // Нативный крестик поля и ручная очистка возвращают результаты без повторного Enter.
    search.addEventListener("input", () => {
      syncSearch();

      if (!search.value && query) {
        query = "";
        publishFilters();
      }
    });

    clear.addEventListener("click", () => {
      search.value = "";
      query = "";
      publishFilters();
      search.focus();
    });

    root.addEventListener("competition:search-sync", (event) => {
      query = event.detail.query;
      syncSearch();
    });

    syncSearch();
  }

  document.addEventListener("DOMContentLoaded", initFilters, { once: true });
})();
