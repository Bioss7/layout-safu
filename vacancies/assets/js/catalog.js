// Управляет демонстрационным каталогом вакансий без сетевых запросов и сохранения данных.
(() => {
  // Подключает отбор записей и отдельные компоненты страницы.
  function initCatalog() {
    const root = document.querySelector(".js-catalog");
    const list = root?.querySelector(".js-catalog-cards");

    if (!root || !list || root.dataset.initialized) return;

    root.dataset.initialized = "true";

    const samples = [...list.children];
    const searchForm = root.querySelector(".js-search-form");
    const search = root.querySelector(".js-search");
    const clear = root.querySelector(".js-search-clear");
    const filters = root.querySelector(".js-filters");
    const fields = [...filters.querySelectorAll(".js-field-input")];
    const sort = root.querySelector('[name="sort"]');
    const regular = root.querySelector(".js-catalog-regular");
    const empty = root.querySelector(".js-catalog-empty");
    const error = root.querySelector(".js-catalog-error");
    const count = root.querySelector(".js-catalog-count");
    const plural = new Intl.PluralRules("ru");
    const number = new Intl.NumberFormat("ru");
    const employmentLabels = {
      permanent: "Постоянная",
      temporary: "Временная",
      internship: "Стажировка",
    };
    const cityLabels = {
      arkhangelsk: "Архангельск",
      severodvinsk: "Северодвинск",
      "naryan-mar": "Нарьян-Мар",
    };
    const titles = ["Инженер-проектировщик", "Аналитик данных", "Специалист по работе с клиентами"];

    let query = "";
    let page = 1;
    let failed = false;
    let forcedEmpty = false;

    // Нормализует пользовательский запрос, сохраняя исходное значение поля.
    function normalize(value) {
      return value.toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/\s+/g, " ").trim();
    }

    // Первые шесть записей повторяют макет; остальные предназначены для проверки навигации.
    const entries = Array.from({ length: 86 }, (_, index) => {
      const initial = index < 6;
      const card = initial ? samples[index] : samples[0].cloneNode(true);
      const titleNode = card.querySelector(".js-vacancy-title");
      const title = initial ? titleNode.textContent : titles[index % titles.length];
      const salary = initial ? 40000 : 45000 + (index % 12) * 5000;
      const employment = initial
        ? "permanent"
        : ["permanent", "temporary", "internship"][index % 3];
      const city = initial ? "arkhangelsk" : Object.keys(cityLabels)[index % 3];
      const direction =
        initial && ![1, 3].includes(index) ? "education" : ["engineering", "it"][index % 2];
      const date = initial
        ? "2026-12-12"
        : `2026-${String(1 + (index % 12)).padStart(2, "0")}-${String(1 + (index % 28)).padStart(2, "0")}`;

      titleNode.textContent = title;
      titleNode.id = `vacancy-${index}`;
      card.querySelector("article").setAttribute("aria-labelledby", titleNode.id);
      card.dataset.salary = salary;
      card.dataset.date = date;

      if (!initial) {
        card.querySelector(".vacancy-card__employer").textContent =
          "Демонстрационный работодатель САФУ";
        card.querySelector(".js-vacancy-city").textContent = cityLabels[city];
        card.querySelector(".js-vacancy-salary").textContent = `от ${number.format(salary)} руб.`;
        card.querySelector(".js-vacancy-employment").textContent = employmentLabels[employment];

        const time = card.querySelector(".js-vacancy-date");

        time.dateTime = date;
        time.textContent = date.split("-").reverse().join(".");
      }

      return { card, title, salary, date, employment, city, direction };
    });

    // Публикует число страниц через контракт перенесённой пагинации.
    function render() {
      let selected = entries.filter((entry) => {
        if (!normalize(entry.title).includes(query)) return false;

        return fields.every((field) => {
          const values = field.value.split(",").filter(Boolean);

          return values.length === 0 || values.includes(entry[field.name]);
        });
      });

      if (forcedEmpty) selected = [];

      if (sort.value === "newest") selected.sort((a, b) => b.date.localeCompare(a.date));
      else if (sort.value === "salary") selected.sort((a, b) => b.salary - a.salary);

      const pageCount = Math.ceil(selected.length / 6);
      const category = plural.select(selected.length);
      const noun = { one: "вакансия", few: "вакансии", many: "вакансий", other: "вакансии" }[
        category
      ];

      page = Math.max(1, Math.min(page, pageCount || 1));
      count.textContent = `Найдено: ${selected.length} ${noun}`;
      regular.hidden = failed || selected.length === 0;
      empty.hidden = failed || selected.length !== 0;
      error.hidden = !failed;
      root.classList.toggle("catalog--empty", !empty.hidden);
      root.classList.toggle("catalog--error", failed);
      clear.hidden = search.value.length === 0;
      const active = fields.filter((field) => field.value);
      root.querySelector(".js-catalog-active").hidden = active.length === 0;
      root.querySelector(".js-catalog-parameters").textContent = active
        .map((field) => {
          const topic = field.closest(".js-topic");
          const values = field.value.split(",");
          const labels = [...topic.querySelectorAll(".js-topic-option")]
            .filter((option) => values.includes(option.dataset.value))
            .map((option) => option.textContent.trim());
          return (
            topic.querySelector(".js-topic-trigger").getAttribute("aria-label") +
            ": " +
            labels.join(", ")
          );
        })
        .join("; ");
      list.replaceChildren(...selected.slice((page - 1) * 6, page * 6).map((entry) => entry.card));
      root.dispatchEvent(
        new CustomEvent("catalog:results", {
          detail: { page, pageCount: failed ? 0 : pageCount },
        }),
      );
    }

    // Применяет изменённые параметры начиная с первой страницы.
    function apply() {
      page = 1;
      failed = false;
      forcedEmpty = false;
      render();
    }

    // Возвращает исходный поиск, выбранные поля и сортировку.
    function reset() {
      const restoreFocus = document.activeElement?.closest(".js-catalog-empty, .js-catalog-active");
      search.value = "";
      query = "";
      root
        .querySelectorAll(".js-topic")
        .forEach((topic) => topic.dispatchEvent(new Event("catalog:reset-select")));
      apply();

      if (restoreFocus) search.focus({ preventScroll: true });
    }

    // Поиск применяется только кнопкой или клавишей Enter.
    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      query = normalize(search.value);
      apply();
    });

    // Показывает очистку сразу после ввода без преждевременного изменения выдачи.
    search.addEventListener("input", () => {
      clear.hidden = search.value.length === 0;
    });

    // Очищает поисковый запрос, сохраняя фильтры и сортировку.
    clear.addEventListener("click", () => {
      search.value = "";
      query = "";
      apply();
      search.focus({ preventScroll: true });
    });

    filters.addEventListener("submit", (event) => event.preventDefault());
    filters.addEventListener("reset", reset);
    fields.forEach((field) => field.addEventListener("change", apply));
    sort.addEventListener("change", apply);
    root
      .querySelectorAll('.js-catalog-reset:not([type="reset"])')
      .forEach((button) => button.addEventListener("click", reset));

    // Повтор устраняет демонстрационную ошибку, сохраняя применённые параметры.
    root.querySelector(".js-catalog-retry").addEventListener("click", () => {
      failed = false;
      render();
      count.focus({ preventScroll: true });
    });

    // Пагинация не меняет параметры отбора.
    root.addEventListener("catalog:page", (event) => {
      page = event.detail.page;
      render();
    });
    root.addEventListener("catalog:pagination-ready", render);

    // Меню воспроизводит состояния Figma теми же контролами, что и обычный пользователь.
    root.addEventListener("catalog:demo-search", (event) => {
      const state = event.detail.state;

      if (state === "error") {
        failed = true;
        render();
        return;
      }

      reset();

      if (["filled", "results"].includes(state)) search.value = "Педагог";

      if (state === "results") {
        query = normalize(search.value);
        filters.querySelector('[data-value="permanent"]').click();
      }

      if (state === "empty") forcedEmpty = true;

      if (state === "filters-collapsed") root.querySelector(".js-filters-toggle").click();

      if (state === "select" || state === "sort") {
        const topic =
          state === "sort" ? sort.closest(".js-topic") : filters.querySelector(".js-topic");

        topic.querySelector(".js-topic-trigger").click();
      }

      render();
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", initCatalog, { once: true });
})();
