// Фильтрует локальные программы, показывает выдачу и обрабатывает отказ чтения данных.
(() => {
  "use strict";

  document.querySelectorAll(".js-catalog").forEach((catalog) => {
    const cardList = catalog.querySelector(".js-catalog-cards");
    const results = catalog.querySelector(".js-catalog-results");
    const countLabel = catalog.querySelector(".js-catalog-count");
    const toolbar = catalog.querySelector(".js-catalog-toolbar");
    const sort = catalog.querySelector(".js-catalog-sort");
    const empty = catalog.querySelector(".js-catalog-empty");
    const error = catalog.querySelector(".js-catalog-error");
    const retry = catalog.querySelector(".js-catalog-retry");

    if (!cardList || !results || !countLabel || !sort || !empty || !error || !retry) return;

    if (catalog.dataset.catalogReady) return;

    catalog.dataset.catalogReady = "true";

    const cards = new Map(
      [...cardList.querySelectorAll(".js-program-card")].map((card) => [
        Number(card.dataset.program),
        card,
      ]),
    );
    const compact = matchMedia("(max-width: 992px)");

    let programs = [];
    let filters = { query: "", selected: {} };
    let currentPage = 1;
    let totalPages = 0;
    let hasError = false;
    let demoState = "default";

    // Сравнивает запрос без учёта регистра, крайних пробелов и различия е/ё.
    function normalize(text) {
      return String(text).trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
    }

    // Выбирает корректное склонение для количества найденных программ.
    function programNoun(count) {
      const last = count % 10;
      const lastTwo = count % 100;

      if (last === 1 && lastTwo !== 11) return "программа";

      if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return "программы";

      return "программ";
    }

    // Синхронизирует независимую пагинацию с итогом текущей выдачи.
    function publishPagination() {
      catalog.dispatchEvent(
        new CustomEvent("programs:pagination-render", {
          detail: { page: currentPage, totalPages },
        }),
      );
    }

    // Применяет OR внутри группы и AND между группами фильтров.
    function matchesFilters(program) {
      const query = normalize(filters.query);
      const searchable = [program.title, program.direction, program.area, program.level].join(" ");

      if (query && !normalize(searchable).includes(query)) return false;

      return Object.entries(filters.selected).every(([key, values]) => {
        const programValues = Array.isArray(program[key]) ? program[key] : [program[key]];

        return values.some((value) => programValues.includes(value));
      });
    }

    // Показывает текущую страницу, пустую выдачу либо сообщение об ошибке.
    function render() {
      const filtered = programs.filter(matchesFilters);

      if (sort.value === "name") {
        filtered.sort(
          (left, right) => left.title.localeCompare(right.title, "ru") || left.id - right.id,
        );
      } else if (sort.value === "price") {
        filtered.sort((left, right) => left.cost - right.cost || left.id - right.id);
      }

      const failed = hasError || demoState === "error";
      const shown = failed || demoState === "empty" ? [] : filtered;
      const perPage = compact.matches ? 3 : 5;
      const count = shown.length;

      totalPages = Math.ceil(count / perPage);
      currentPage = Math.max(1, Math.min(currentPage, totalPages));
      cards.forEach((card) => {
        card.hidden = true;
      });
      shown.slice((currentPage - 1) * perPage, currentPage * perPage).forEach((program) => {
        const card = cards.get(program.id);

        card.hidden = false;
        cardList.append(card);
      });

      error.hidden = !failed;
      empty.hidden = failed || count > 0;
      cardList.hidden = count === 0;
      countLabel.textContent = "Найдено: " + count + " " + programNoun(count);
      let state = "ready";

      if (failed) {
        state = "error";
      } else if (count === 0) {
        state = "empty";
      }

      results.dataset.state = state;

      if (toolbar) toolbar.hidden = count === 0;

      publishPagination();
    }

    // Повторно читает JSON при каждом восстановлении; повреждённые данные не ломают страницу.
    function readPrograms() {
      try {
        const source = document.getElementById("programs-data");
        const parsed = JSON.parse(source?.textContent || "");
        const ids = new Set();

        if (!Array.isArray(parsed)) throw new TypeError("Ожидался массив программ");

        parsed.forEach((program) => {
          if (
            !program ||
            !Number.isInteger(program.id) ||
            ids.has(program.id) ||
            !cards.has(program.id) ||
            typeof program.title !== "string" ||
            !Number.isFinite(program.cost)
          ) {
            throw new TypeError("Некорректная запись программы");
          }

          ids.add(program.id);
        });

        programs = parsed;
        hasError = false;
      } catch {
        programs = [];
        hasError = true;
        console.error("[programs-catalog] Не удалось прочитать локальные данные программ.");
      }

      currentPage = 1;
      render();
    }

    // Возвращает первую страницу после изменения поискового запроса или категории.
    catalog.addEventListener("programs:filters-change", (event) => {
      filters = event.detail;
      currentPage = 1;

      if (demoState === "empty") demoState = "default";

      render();
    });

    // Обновляет выдачу при выборе номера и прокручивает её заголовок в область видимости.
    catalog.addEventListener("programs:page-change", (event) => {
      const number = event.detail.page;

      if (!Number.isInteger(number) || number < 1 || number > totalPages) return;

      currentPage = number;
      render();
      results.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });

    // Сортировка и смена адаптива начинают показ с первой страницы.
    sort.addEventListener("change", () => {
      currentPage = 1;
      render();
    });
    compact.addEventListener("change", () => {
      currentPage = 1;
      render();
    });

    // Повторяет чтение источника после ошибки, сохраняя обычные выбранные фильтры.
    retry.addEventListener("click", () => {
      demoState = "default";
      readPrograms();

      if (!hasError) results.focus({ preventScroll: true });
    });

    // Переключает только согласованные демонстрационные состояния без сетевых запросов.
    catalog.addEventListener("programs:demo", (event) => {
      const state = event.detail?.state;

      if (!["default", "empty", "error"].includes(state)) return;

      demoState = state;
      currentPage = 1;

      if (state === "default") {
        sort.value = "default";
        readPrograms();
      } else {
        render();
      }
    });

    catalog.addEventListener("programs:pagination-request", publishPagination);
    readPrograms();
    catalog.dispatchEvent(new CustomEvent("programs:filters-request"));
  });
})();
