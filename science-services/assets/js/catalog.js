// Настраивает каталог и его фильтры в изолированной области видимости.
(() => {
  // Первые 12 карточек повторяют кадр Figma. Остальные записи нужны для проверки выдачи.
  const demoServices = [
    ["Спектральный анализ воды", "analysis", "environment", "arctic", "spectrometer", 3600],
    ["Микроскопия композитов", "analysis", "materials", "arctic", "microscope", 6200],
    ["Моделирование морских течений", "research", "digital", "institute", "station", 9200],
    ["Экспертиза защитных покрытий", "expertise", "materials", "institute", "microscope", 7800],
  ];
  const categories = {
    analysis: "Анализы и испытания",
    research: "Научные исследования",
    expertise: "Экспертиза",
  };
  const providers = { arctic: "ЦКП «Арктика»", institute: "Научно-образовательный центр" };
  const numberFormat = new Intl.NumberFormat("ru");
  const pluralRules = new Intl.PluralRules("ru");

  // Приводит текст к единому виду для поиска и сравнения.
  function normalize(value) {
    return value.toLocaleLowerCase("ru").replace(/\s+/g, " ").trim();
  }

  // Создаёт демонстрационную запись услуги на основе карточки-образца.
  function createEntry(example, index) {
    const card = example.cloneNode(true);

    let demo = index >= 12 ? demoServices[(index - 12) % demoServices.length] : null;

    if (index === 12) {
      demo = [
        "Химический анализ проб воды",
        "analysis",
        "environment",
        "arctic",
        "spectrometer",
        4500,
      ];
    }

    const [title, category, direction, provider, equipment, amount] = demo ?? [
      "Анализ донных отложений",
      "analysis",
      "environment",
      "arctic",
      "spectrometer",
      4800,
    ];

    if (demo) {
      card.querySelector(".service-card__tag").textContent = categories[category];
      card.querySelector(".service-card__title").textContent = title;
      card.querySelector(".service-card__provider").textContent = providers[provider];
      card.querySelector(".service-card__description").textContent =
        "Демонстрационная запись для проверки каталога.";
      card.querySelector(".service-card__amount").textContent = `${numberFormat.format(amount)} ₽`;
    }

    // Детальная готова только для этой услуги; остальные адреса остаются заглушками.
    card.querySelector(".service-card__footer a").href =
      title === "Химический анализ проб воды" ? "/science-services/detail/" : "#";
    return {
      card,
      title,
      category,
      direction,
      provider,
      equipment,
      amount,
      searchText: normalize(card.textContent),
    };
  }

  // Подключает поиск, фильтры и постраничное отображение каталога.
  function initCatalog() {
    const root = document.querySelector(".js-catalog");
    const example = root?.querySelector(".js-service-card");

    if (!example || root.dataset.initialized) return;

    root.dataset.initialized = "true";

    const searchForm = root.querySelector(".js-search-form");
    const search = root.querySelector(".js-search");
    const clear = root.querySelector(".js-search-clear");
    const filters = root.querySelector(".js-filters");
    const filterFields = [...filters.querySelectorAll(".js-field-input")];
    const sort = root.querySelector('[name="sort"]');
    const cards = root.querySelector(".js-catalog-cards");
    const count = root.querySelector(".js-catalog-count");
    const empty = root.querySelector(".js-catalog-empty");
    const pagination = root.querySelector(".js-pagination");
    const pageList = root.querySelector(".js-page-list");
    const prev = root.querySelector(".js-page-prev");
    const next = root.querySelector(".js-page-next");
    const mobile = window.matchMedia("(max-width: 576px)");
    const tablet = window.matchMedia("(max-width: 1200px)");
    const entries = Array.from({ length: 86 }, (_, index) => createEntry(example, index));
    const pageButtons = Array.from({ length: 6 }, () => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pagination__button";

      button.addEventListener("click", () => goToPage(Number(button.dataset.page)));

      return button;
    });

    pageList.append(...pageButtons);

    let query = "";
    let page = 1;
    let pageCount = 1;
    let pageSize = getPageSize();

    // Возвращает число услуг на странице для текущей ширины экрана.
    function getPageSize() {
      if (mobile.matches) return 4;

      if (tablet.matches) return 6;

      return 12;
    }

    // Обновляет карточки и навигацию с учётом текущих фильтров.
    function render() {
      const selected = filterFields
        .filter((field) => field.value)
        .map((field) => [field.name, field.value.split(",")]);
      const matched = entries.filter(
        (entry) =>
          entry.searchText.includes(query) &&
          selected.every(([name, values]) => values.includes(entry[name])),
      );

      if (sort.value === "price-asc") matched.sort((a, b) => a.amount - b.amount);

      if (sort.value === "price-desc") matched.sort((a, b) => b.amount - a.amount);

      if (sort.value === "title") matched.sort((a, b) => a.title.localeCompare(b.title, "ru"));

      pageCount = Math.ceil(matched.length / pageSize);
      page = Math.min(page, Math.max(1, pageCount));

      const offset = (page - 1) * pageSize;

      cards.replaceChildren(...matched.slice(offset, offset + pageSize).map((entry) => entry.card));
      cards.hidden = matched.length === 0;
      empty.hidden = matched.length > 0;

      const nouns = { one: "услуга", few: "услуги", many: "услуг" };

      count.textContent = `Найдено: ${matched.length} ${nouns[pluralRules.select(matched.length)]}`;
      renderPagination();
    }

    // Обновляет видимость, номера и доступность кнопок навигации.
    function renderPagination() {
      pagination.hidden = pageCount <= 1;
      prev.disabled = page <= 1;
      next.disabled = page >= pageCount;

      const first = Math.max(1, Math.min(page - 2, pageCount - pageButtons.length + 1));

      pageButtons.forEach((button, index) => {
        const number = first + index;

        button.hidden = number > pageCount;
        button.dataset.page = number;
        button.textContent = String(number).padStart(2, "0");
        button.setAttribute("aria-label", `Страница ${number}`);

        if (number === page) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
    }

    // Возвращает каталог на первую страницу и обновляет результаты.
    function resetPage() {
      page = 1;
      render();
    }

    // Проверяет номер страницы и обновляет каталог и положение фокуса.
    function goToPage(number) {
      if (number < 1 || number > pageCount || number === page) return;

      page = number;
      render();
      count.focus({ preventScroll: true });
      count.scrollIntoView({ block: "center" });
    }

    // Пересчитывает страницу при смене адаптива, сохраняя позицию в списке.
    function resize() {
      const previousOffset = (page - 1) * pageSize;

      pageSize = getPageSize();
      page = Math.floor(previousOffset / pageSize) + 1;
      render();
    }

    // Обновляет состояние компонента при вводе значения.
    search.addEventListener("input", () => {
      clear.hidden = !search.value;

      if (!search.value && query) {
        query = "";
        resetPage();
      }
    });

    // Обрабатывает отправку формы без стандартного перехода страницы.
    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      query = normalize(search.value);
      resetPage();
    });

    // Очищает поисковый запрос и возвращает первую страницу услуг.
    clear.addEventListener("click", () => {
      search.value = "";
      query = "";
      clear.hidden = true;
      resetPage();
      search.focus();
    });

    filters.addEventListener("submit", (event) => event.preventDefault());

    filters.addEventListener("change", resetPage);

    filters.addEventListener("reset", () => queueMicrotask(resetPage));

    sort.addEventListener("change", resetPage);

    prev.addEventListener("click", () => goToPage(page - 1));

    next.addEventListener("click", () => goToPage(page + 1));

    mobile.addEventListener("change", resize);

    tablet.addEventListener("change", resize);

    // Синхронизирует компонент с данными пользовательского события.
    root.addEventListener("catalog:demo-search", (event) => {
      const { state } = event.detail;

      filters.reset();
      sort.closest(".js-topic").dispatchEvent(new Event("catalog:reset-select"));
      search.value =
        {
          filled: "Анализ",
          results: "донных отложений",
          empty: "Несуществующая услуга",
        }[state] ?? "";
      query = state === "filled" ? "" : normalize(search.value);
      clear.hidden = !search.value;
      resetPage();
      root.scrollIntoView({ block: "start" });

      if (state === "select") {
        const trigger = filters.querySelector(".js-topic-trigger");
        trigger.focus();
        trigger.click();
      } else {
        search.focus({ preventScroll: true });
      }
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", initCatalog, { once: true });
})();
