// Адаптация локального каталога scientists: выдача конкурсного списка без сетевых запросов.
(() => {
  "use strict";

  // Подключает выдачу и сохраняет единственное состояние поиска, фильтров и страницы.
  function initCatalog() {
    const root = document.querySelector(".js-catalog");
    const source = document.getElementById("competition-data");
    const rowTemplate = document.getElementById("competition-row");
    const cardTemplate = document.getElementById("competition-card");

    if (!root || !source || !rowTemplate || !cardTemplate || root.dataset.catalogReady) return;

    root.dataset.catalogReady = "true";

    const table = root.querySelector(".js-competition-table");
    const tableBody = root.querySelector(".js-table-body");
    const cards = root.querySelector(".js-catalog-cards");
    const count = root.querySelector(".js-catalog-count");
    const bottom = root.querySelector(".js-catalog-bottom");
    const error = root.querySelector(".js-catalog-error");
    const retry = root.querySelector(".js-catalog-retry");
    const search = root.querySelector(".js-search");
    const message = root.querySelector(".js-search-message");
    const messageText = root.querySelector(".js-search-message-text");
    const compact = window.matchMedia("(max-width: 1200px)");
    const checkboxes = [...root.querySelectorAll('.js-filters input[type="checkbox"]')];

    let records;

    try {
      records = JSON.parse(source.textContent);
    } catch (cause) {
      console.error("Конкурсный список: не удалось прочитать демонстрационные данные.", cause);
      error.hidden = false;
      table.hidden = true;
      cards.hidden = true;
      bottom.hidden = true;
      return;
    }

    let query = "";
    let selected = [];
    let page = 1;
    let pageSize = compact.matches ? 10 : 30;
    let mode = "default";
    let demoState = "default";

    // Заполняет копию шаблона текстом и создаёт уникальные связи подсказок.
    function renderRecord(record, template, prefix) {
      const node = template.content.firstElementChild.cloneNode(true);

      node.dataset.code = record.code;

      if (node.tagName === "ARTICLE") {
        node.setAttribute("aria-label", "Поступающий " + record.code);
      }

      node.querySelectorAll("[data-field]").forEach((field) => {
        const value = record[field.dataset.field];

        if (typeof value === "boolean") field.textContent = value ? "Да" : "Нет";
        else field.textContent = String(value);
      });

      node.querySelectorAll(".js-record-award").forEach((award) => {
        award.hidden = !record.award;
        award
          .querySelector(".tooltip__icon--award")
          ?.classList.toggle("tooltip__icon--award-accent", record.awardColor === "accent");
        award
          .querySelector(".tooltip__icon--award")
          ?.classList.toggle("tooltip__icon--award-muted", record.awardColor === "muted");
      });

      node.querySelectorAll(".js-tooltip").forEach((tooltip) => {
        const panel = tooltip.querySelector(".js-tooltip-panel");
        const trigger = tooltip.querySelector(".js-tooltip-trigger");

        if (!panel || !trigger) return;

        panel.id = prefix + "-" + tooltip.dataset.kind;
        trigger.setAttribute("aria-controls", panel.id);
      });

      return node;
    }

    // Возвращает записи после совместного применения точного кода и булевых фильтров.
    function matchingRecords() {
      return records.filter((record) => {
        const matchesCode = !query || record.code === query;
        const matchesFilters = selected.every((key) => record[key] === true);

        return matchesCode && matchesFilters;
      });
    }

    // Синхронизирует таблицу, карточки, сообщения, счётчик и независимую пагинацию.
    function render() {
      root.dispatchEvent(new Event("competition:before-render"));

      const figma = mode === "figma";
      const failed = mode === "error";
      const matching = figma ? records : matchingRecords();
      const pageCount = figma ? 6 : Math.max(1, Math.ceil(matching.length / pageSize));

      page = Math.max(1, Math.min(page, pageCount));

      const first = (page - 1) * pageSize;
      const visible = matching.slice(first, first + pageSize);
      const displayRecords = visible.map((record, index) => {
        if (!figma) return record;

        let awardColor = "red";

        if (index % 3 === 1) awardColor = "accent";

        if (demoState === "main" && index === 0) awardColor = "muted";

        return {
          ...record,
          code: "202600101",
          main: true,
          passing: true,
          order: index + 1,
          award: index % 3 !== 2,
          awardColor,
        };
      });

      tableBody.replaceChildren(
        ...displayRecords.map((record, index) => renderRecord(record, rowTemplate, "row-" + index)),
      );
      cards.replaceChildren(
        ...displayRecords.map((record, index) =>
          renderRecord(record, cardTemplate, "card-" + index),
        ),
      );

      error.hidden = !failed;
      root
        .querySelector(".catalog__search-field")
        .classList.toggle("catalog__search-field--error", failed);
      search.classList.toggle("catalog__input--error", failed);
      table.hidden = failed || matching.length === 0;
      cards.hidden = failed || matching.length === 0;
      bottom.hidden = failed || matching.length === 0;
      message.hidden = failed || (!figma && !(query && matching.length === 0));
      messageText.textContent = "Не найдены данные по абитуриенту " + (figma ? "202600101" : query);

      const start = matching.length ? first + 1 : 0;
      const end = Math.min(first + pageSize, matching.length);

      count.textContent = start + "–" + end + " из " + matching.length + " поступающих";
      root.dispatchEvent(new CustomEvent("catalog:results", { detail: { page, pageCount } }));

      if (figma && !compact.matches) {
        tableBody.children[6]?.classList.add("competition-table__row--hover");
      }

      if (demoState === "hover") {
        cards.querySelector(".applicant-card")?.classList.add("applicant-card--hover");
      }

      root.dispatchEvent(new CustomEvent("competition:rendered", { detail: { state: demoState } }));
    }

    // Получает подтверждённый поисковый запрос и выбранные фильтры из формы.
    root.addEventListener("competition:filters", (event) => {
      query = event.detail.query;
      selected = event.detail.selected;
      page = 1;
      mode = "default";
      demoState = "default";
      render();
    });

    // Выдача проверяет номер страницы независимо от управляющей кнопки.
    root.addEventListener("catalog:page", (event) => {
      if (!Number.isInteger(event.detail?.page)) return;

      page = event.detail.page;
      render();
    });

    root.addEventListener("catalog:pagination-ready", render);

    // Перестраивает количество записей, сохраняя ранее видимую первую запись.
    compact.addEventListener("change", () => {
      const first = (page - 1) * pageSize;

      pageSize = compact.matches ? 10 : 30;
      page = Math.floor(first / pageSize) + 1;
      render();
    });

    // Воспроизводит макетные сочетания отдельно от согласованной демологики.
    root.addEventListener("competition:demo", (event) => {
      const state = event.detail.state;
      demoState = state;
      const figmaStates = ["figma", "hover", "main", "passing", "award", "scores"];

      query = "";
      selected = [];
      page = 1;
      mode = figmaStates.includes(state) ? "figma" : "default";
      search.value = mode === "figma" || state === "filled" ? "202600101" : "";
      checkboxes.forEach((checkbox) => {
        checkbox.checked = mode === "figma" && checkbox.name === "main";
      });

      if (state === "empty") {
        search.value = "999999999";
        query = search.value;
      }

      if (state === "error") {
        mode = "error";
        const main = checkboxes.find((checkbox) => checkbox.name === "main");

        if (main) main.checked = true;
      }

      render();
      root.dispatchEvent(new CustomEvent("competition:search-sync", { detail: { query } }));
    });

    // После демонстрационной ошибки возвращает рабочий начальный список.
    retry.addEventListener("click", () => {
      root.dispatchEvent(new CustomEvent("competition:demo", { detail: { state: "default" } }));
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", initCatalog, { once: true });
})();
