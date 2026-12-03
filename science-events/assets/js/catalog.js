// Настраивает каталог и его фильтры в изолированной области видимости.
(() => {
  // Данные дополнительных страниц для проверки поиска и сочетаний фильтров.
  const demoEvents = [
    [
      "Морские экосистемы Белого моря",
      "2026-10-08",
      "lecture",
      "arkhangelsk",
      "ecology",
      "lecture",
      "students",
    ],
    [
      "Прототипирование для северных территорий",
      "2026-10-12",
      "workshop",
      "severodvinsk",
      "engineering",
      "seminar",
      "students",
    ],
    [
      "Традиции и наследие Русского Севера",
      "2026-10-15",
      "discussion",
      "arkhangelsk",
      "history",
      "round-table",
      "all",
    ],
    [
      "Спутниковый мониторинг Арктики",
      "2026-10-19",
      "lecture",
      "naryan-mar",
      "arctic",
      "lecture",
      "researchers",
    ],
    [
      "Введение в анализ научных данных",
      "2026-10-22",
      "workshop",
      "arkhangelsk",
      "it",
      "seminar",
      "teachers",
    ],
    [
      "Динамика берегов арктических морей",
      "2026-11-02",
      "discussion",
      "naryan-mar",
      "arctic",
      "round-table",
      "researchers",
    ],
    [
      "Инженерные решения для холодного климата",
      "2026-11-04",
      "lecture",
      "severodvinsk",
      "engineering",
      "lecture",
      "students",
    ],
    [
      "Цифровые коллекции университетских архивов",
      "2026-11-05",
      "workshop",
      "arkhangelsk",
      "it",
      "seminar",
      "teachers",
    ],
    [
      "Городская экология на Севере",
      "2026-11-09",
      "discussion",
      "severodvinsk",
      "ecology",
      "round-table",
      "all",
    ],
    [
      "История поморских экспедиций",
      "2026-11-11",
      "lecture",
      "arkhangelsk",
      "history",
      "lecture",
      "all",
    ],
    [
      "Обработка данных полевых наблюдений",
      "2026-11-12",
      "workshop",
      "naryan-mar",
      "it",
      "seminar",
      "researchers",
    ],
    [
      "Робототехника в полевых исследованиях",
      "2026-11-16",
      "workshop",
      "severodvinsk",
      "engineering",
      "seminar",
      "students",
    ],
    [
      "Университетские музеи и научная коммуникация",
      "2026-11-18",
      "discussion",
      "arkhangelsk",
      "history",
      "round-table",
      "teachers",
    ],
    [
      "Сезонные изменения экосистем тундры",
      "2026-11-19",
      "lecture",
      "naryan-mar",
      "ecology",
      "lecture",
      "all",
    ],
    [
      "Данные и модели арктического климата",
      "2026-11-23",
      "workshop",
      "arkhangelsk",
      "arctic",
      "seminar",
      "researchers",
    ],
    [
      "Открытые инструменты для преподавания наук о Земле",
      "2026-11-27",
      "workshop",
      "naryan-mar",
      "it",
      "seminar",
      "teachers",
    ],
    [
      "Сообщества коренных народов и меняющийся климат",
      "2026-12-01",
      "discussion",
      "naryan-mar",
      "arctic",
      "round-table",
      "all",
    ],
    [
      "Источники по истории Беломорья",
      "2026-12-03",
      "workshop",
      "arkhangelsk",
      "history",
      "seminar",
      "students",
    ],
    [
      "Безопасность морских конструкций",
      "2026-12-07",
      "lecture",
      "severodvinsk",
      "engineering",
      "lecture",
      "researchers",
    ],
    [
      "Прибрежные экосистемы и биоразнообразие",
      "2026-12-09",
      "discussion",
      "severodvinsk",
      "ecology",
      "round-table",
      "students",
    ],
    [
      "Визуализация открытых данных",
      "2026-12-10",
      "workshop",
      "arkhangelsk",
      "it",
      "seminar",
      "all",
    ],
    [
      "Картография арктических экспедиций",
      "2026-12-14",
      "lecture",
      "naryan-mar",
      "history",
      "lecture",
      "teachers",
    ],
    [
      "Устойчивые материалы для северной инфраструктуры",
      "2026-12-16",
      "discussion",
      "severodvinsk",
      "engineering",
      "round-table",
      "researchers",
    ],
    [
      "Мониторинг качества воды",
      "2026-12-18",
      "workshop",
      "arkhangelsk",
      "ecology",
      "seminar",
      "students",
    ],
    [
      "Арктика в международных исследовательских проектах",
      "2026-12-21",
      "discussion",
      "arkhangelsk",
      "arctic",
      "round-table",
      "researchers",
    ],
  ];
  const months = { october: "2026-10", november: "2026-11", december: "2026-12" };
  const types = {
    conference: "Конференция",
    seminar: "Семинар",
    lecture: "Лекция",
    "round-table": "Круглый стол",
  };
  const venues = {
    arkhangelsk: [
      "Кампус САФУ · Главный корпус",
      "Научно-исследовательское управление",
      "Иванов И. И.",
    ],
    severodvinsk: [
      "Северодвинск · Филиал САФУ",
      "Институт судостроения и морской арктической техники",
      "Петрова А. В.",
    ],
    "naryan-mar": ["Нарьян-Мар · Филиал САФУ", "Научно-образовательный центр", "Соколова Е. М."],
  };
  const dayOfMonth = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  // Создаёт демонстрационную карточку мероприятия на основе образца.
  function createCard(example, [title, date, event, city, topic, type, audience]) {
    const card = example.cloneNode(true);

    Object.assign(card.dataset, { event, city, topic, type, audience });

    const dateLabel = dayOfMonth.format(new Date(date));
    const [day, month] = dateLabel.split(" ");
    const time = card.querySelector("time");
    time.dateTime = date;
    time.textContent = day;
    card.querySelector(".event-card__date-end").textContent = month;
    card.querySelector(".event-card__time").textContent = "14:00 - 16:00";
    card.querySelector(".event-card__title").textContent = title;

    const [location, organizer, lecturer] = venues[city];

    card.querySelector(".event-card__location").textContent = location;

    card.querySelectorAll(".event-card__value").forEach((item, index) => {
      item.textContent = [types[type], organizer, lecturer][index];
    });

    return card;
  }

  // Собирает данные карточки для поиска, фильтрации и сортировки.
  function describeCard(card) {
    const [firstDate, lastDate = firstDate] = [...card.querySelectorAll("time")].map(
      (time) => time.dateTime,
    );
    const titleElement =
      card.querySelector(".event-card__title-full") || card.querySelector(".event-card__title");
    const title = titleElement.textContent.trim();
    const searchable = [...card.querySelectorAll(".event-card__location, .event-card__value")]
      .map((item) => item.textContent)
      .join(" ");

    return { card, firstDate, lastDate, title, searchText: normalize(`${title} ${searchable}`) };
  }

  // Приводит текст к единому виду для поиска и сравнения.
  function normalize(value) {
    return value.toLocaleLowerCase("ru").replace(/\s+/g, " ").trim();
  }

  // Проверяет соответствие записи выбранному фильтру.
  function matchFilter(entry, name, selected) {
    if (name === "date") {
      const firstMonth = entry.firstDate.slice(0, 7);
      const lastMonth = entry.lastDate.slice(0, 7);

      return selected.some((month) => firstMonth <= months[month] && months[month] <= lastMonth);
    }

    return selected.includes(entry.card.dataset[name]);
  }

  // Выбирает форму слова «мероприятие» для указанного количества.
  function countUnit(count) {
    const ending = new Intl.PluralRules("ru").select(count);
    const names = { one: "мероприятие", few: "мероприятия", many: "мероприятий" };

    return names[ending] ?? names.many;
  }

  // Подключает поиск, фильтры и постраничное отображение каталога.
  function initCatalog() {
    const root = document.querySelector(".js-catalog");

    if (!root || root.dataset.initialized) return;

    const examples = [...root.querySelectorAll(".js-event-card")];

    if (!examples.length) return;

    root.dataset.initialized = "true";

    const searchForm = root.querySelector(".js-search-form");
    const search = root.querySelector(".js-search");
    const clear = root.querySelector(".js-search-clear");
    const filters = root.querySelector(".js-filters");
    const filterFields = [...filters.querySelectorAll(".js-field-input")];
    const sort = root.querySelector('[name="sort"]');
    const cards = root.querySelector(".js-catalog-cards");
    const count = root.querySelector(".js-catalog-count");
    const countValue = count.querySelector(".js-catalog-count-value");
    const countUnitLabel = count.querySelector(".js-catalog-count-unit");
    const defaultCountValue = countValue.textContent;
    const defaultCountUnit = countUnitLabel.textContent;
    const empty = root.querySelector(".js-catalog-empty");
    const pagination = root.querySelector(".js-pagination");
    const pageList = root.querySelector(".js-page-list");
    const prev = root.querySelector(".js-page-prev");
    const next = root.querySelector(".js-page-next");
    const tablet = window.matchMedia("(max-width: 768px)");
    const narrow = window.matchMedia("(width < 390px)");
    const tabletPageSize = 3;
    const defaultPageSize = 5;

    // Возвращает число карточек на странице для текущего адаптива.
    const pageSizeForViewport = () => (tablet.matches ? tabletPageSize : defaultPageSize);

    const entries = [...examples, ...demoEvents.map((event) => createCard(examples[0], event))].map(
      describeCard,
    );
    const pageButtons = Array.from(
      { length: Math.ceil(entries.length / tabletPageSize) },
      (_, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pagination__button";
        button.textContent = String(index + 1).padStart(2, "0");
        button.setAttribute("aria-label", `Страница ${index + 1}`);

        button.addEventListener("click", () => goToPage(index + 1));

        return button;
      },
    );

    pageList.append(...pageButtons);

    let query = "";
    let page = 1;
    let pageCount = 0;
    let pageSize = pageSizeForViewport();

    // Обновляет карточки и навигацию с учётом текущих фильтров.
    function render() {
      const selected = filterFields
        .filter((field) => field.value)
        .map((field) => [field.name, field.value.split(",")]);
      const matched = entries.filter(
        (entry) =>
          entry.searchText.includes(query) &&
          selected.every(([name, values]) => matchFilter(entry, name, values)),
      );

      if (sort.value === "date-asc") matched.sort((a, b) => a.firstDate.localeCompare(b.firstDate));

      if (sort.value === "date-desc")
        matched.sort((a, b) => b.firstDate.localeCompare(a.firstDate));

      if (sort.value === "title") matched.sort((a, b) => a.title.localeCompare(b.title, "ru"));

      pageCount = Math.ceil(matched.length / pageSize);
      page = Math.min(page, Math.max(1, pageCount));

      const offset = (page - 1) * pageSize;

      cards.replaceChildren(...matched.slice(offset, offset + pageSize).map((entry) => entry.card));
      cards.hidden = matched.length === 0;
      empty.hidden = matched.length > 0;

      // В демокаталоге показываем подпись из макета до применения поиска или фильтров.
      const isFiltered = Boolean(query || selected.length);

      countValue.textContent = isFiltered ? matched.length : defaultCountValue;
      countUnitLabel.textContent = isFiltered ? ` ${countUnit(matched.length)}` : defaultCountUnit;
      renderPagination();
    }

    // Обновляет видимость, номера и доступность кнопок навигации.
    function renderPagination() {
      pagination.hidden = pageCount <= 1;
      prev.disabled = page === 1;
      next.disabled = page >= pageCount;

      const visiblePages = narrow.matches ? 4 : 6;
      const firstPage = Math.max(1, Math.min(page - 1, pageCount - visiblePages + 1));

      pageButtons.forEach((button, index) => {
        const number = index + 1;

        button.hidden =
          number < firstPage || number > pageCount || number >= firstPage + visiblePages;

        if (number === page) button.setAttribute("aria-current", "page");
        else button.removeAttribute("aria-current");
      });
    }

    // Возвращает каталог на первую страницу и обновляет результаты.
    function resetPage() {
      page = 1;
      render();
    }

    // Пересчитывает размер страницы и навигацию при смене адаптива.
    function updateViewport() {
      const nextPageSize = pageSizeForViewport();

      if (nextPageSize === pageSize) {
        renderPagination();
        return;
      }

      // При смене ширины сохраняем страницу, содержащую первое показанное мероприятие.
      const offset = (page - 1) * pageSize;

      pageSize = nextPageSize;
      page = Math.floor(offset / pageSize) + 1;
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

    // Очищает поисковый запрос и возвращает первую страницу мероприятий.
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

    tablet.addEventListener("change", updateViewport);

    narrow.addEventListener("change", renderPagination);

    // Синхронизирует компонент с данными пользовательского события.
    root.addEventListener("catalog:demo-search", (event) => {
      const { state } = event.detail;

      filters.reset();
      sort.closest(".js-topic").dispatchEvent(new Event("catalog:reset-select"));
      search.value =
        {
          filled: "Арктика",
          results: "Арктика",
          empty: "Несуществующее мероприятие",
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
