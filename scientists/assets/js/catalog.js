// Подключает локальную демовыдачу, поиск и фильтрацию без сетевых запросов.
(() => {
  const departments = {
    natural: "Высшая школа естественных наук и технологий",
    engineering: "Высшая инженерная школа",
    humanities: "Высшая школа социально-гуманитарных наук",
  };
  const degrees = {
    candidate: "Кандидат технических наук",
    doctor: "Доктор наук",
    none: "Без ученой степени",
  };
  const examples = [
    [
      "Панкратов Евгений Владимирович",
      "technology",
      "natural",
      "candidate",
      "yes",
      "Доцент",
      "Материаловедение и технологии",
    ],
    [
      "Алексеева Мария Сергеевна",
      "environment",
      "natural",
      "doctor",
      "yes",
      "Профессор",
      "Арктические экосистемы",
    ],
    [
      "Смирнов Алексей Петрович",
      "technology",
      "engineering",
      "candidate",
      "no",
      "Доцент",
      "Морские технологии",
    ],
    [
      "Яковлева Анна Андреевна",
      "humanities",
      "humanities",
      "doctor",
      "yes",
      "Профессор",
      "История Русского Севера",
    ],
    [
      "Иванов Илья Михайлович",
      "environment",
      "natural",
      "none",
      "no",
      "Научный сотрудник",
      "Арктические экосистемы",
    ],
  ];
  const numberFormat = new Intl.NumberFormat("ru");
  const pluralRules = new Intl.PluralRules("ru");

  // Убирает различия регистра, пробелов и букв е/ё при поиске.
  function normalize(value) {
    return value.toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/\s+/g, " ").trim();
  }

  // Создает запись демокаталога; первые шесть повторяют визуальный эталон Figma.
  function createEntry(index) {
    const example = index < 6 ? examples[0] : examples[(index - 6) % examples.length];
    const [name, direction, department, degree, supervisor, position, interests] = example;

    return {
      id: index + 1,
      name,
      direction,
      department,
      degree,
      supervisor,
      position,
      interests,
      photo: index === 35 ? null : "/scientists/assets/img/catalog/01.png",
      profileUrl: "#",
      searchText: normalize(name + " " + interests),
    };
  }

  // Настраивает выдачу; в DOM создаются только карточки текущей страницы.
  function initCatalog() {
    const root = document.querySelector(".js-catalog");
    const example = root?.querySelector(".catalog__item");

    if (!example || root.dataset.initialized) return;

    root.dataset.initialized = "true";

    const template = example.cloneNode(true);
    const searchForm = root.querySelector(".js-search-form");
    const search = root.querySelector(".js-search");
    const clear = root.querySelector(".js-search-clear");
    const filters = root.querySelector(".js-filters");
    const fields = [...filters.querySelectorAll(".js-field-input")];
    const sort = root.querySelector('[name="sort"]');
    const cards = root.querySelector(".js-catalog-cards");
    const count = root.querySelector(".js-catalog-count");
    const empty = root.querySelector(".js-catalog-empty");
    const entries = Array.from({ length: 36 }, (_, index) => createEntry(index));
    const pageSize = 6;
    const mobile = window.matchMedia("(max-width: 576px)");

    // На телефоне используется сокращенная подпись из кадра 926:1692.
    function updatePlaceholder() {
      search.placeholder = mobile.matches
        ? "ФИО или научные интересы"
        : "ФИО или ключевые слова научных интересов";
    }

    mobile.addEventListener("change", updatePlaceholder);
    updatePlaceholder();

    let query = "";
    let page = 1;
    let pageCount = 1;

    // Заполняет копию семантической карточки демонстрационными данными.
    function renderCard(entry) {
      const item = template.cloneNode(true);
      const card = item.querySelector(".js-person-card");
      const link = item.querySelector(".person-card__link");
      const photo = item.querySelector(".person-card__photo");

      // Отсутствие фотографии не меняет размеры карточки и не оставляет битую картинку.
      function showPhotoPlaceholder() {
        const placeholder = document.createElement("span");

        placeholder.className = "person-card__placeholder";
        placeholder.textContent = "Фото отсутствует";
        photo.replaceWith(placeholder);
      }

      card.dataset.id = entry.id;
      item.querySelector(".js-person-name").textContent = entry.name;
      photo.alt = entry.id <= 6 ? entry.name : "Демонстрационная фотография ученого";

      if (entry.photo) {
        photo.addEventListener("error", showPhotoPlaceholder, { once: true });
        photo.src = entry.photo;
      } else {
        showPhotoPlaceholder();
      }

      item.querySelector(".js-person-position").textContent = entry.position;
      item.querySelector(".js-person-department").textContent = departments[entry.department];
      item.querySelector(".js-person-degree").textContent = degrees[entry.degree];
      item.querySelector(".js-person-tag").hidden = entry.supervisor !== "yes";
      link.setAttribute("aria-label", "Профиль: " + entry.name);
      link.href = entry.profileUrl;
      return item;
    }

    // Применяет поиск, пересечение групп фильтров и выбранный порядок.
    function render() {
      const selected = fields
        .filter((field) => field.value)
        .map((field) => [field.name, field.value.split(",")]);
      const matched = entries.filter(
        (entry) =>
          entry.searchText.includes(query) &&
          selected.every(([name, values]) => values.includes(entry[name])),
      );

      if (sort.value === "name-asc") matched.sort((a, b) => a.name.localeCompare(b.name, "ru"));

      if (sort.value === "name-desc") matched.sort((a, b) => b.name.localeCompare(a.name, "ru"));

      pageCount = Math.ceil(matched.length / pageSize);
      page = Math.min(page, Math.max(1, pageCount));

      const offset = (page - 1) * pageSize;
      const nouns = { one: "ученый", few: "ученых", many: "ученых", other: "ученых" };

      cards.replaceChildren(...matched.slice(offset, offset + pageSize).map(renderCard));
      cards.hidden = matched.length === 0;
      empty.hidden = matched.length > 0;
      count.textContent =
        "Найдено: " +
        numberFormat.format(matched.length) +
        " " +
        nouns[pluralRules.select(matched.length)];
      root.dispatchEvent(new CustomEvent("catalog:results", { detail: { page, pageCount } }));
    }

    // Возвращает выдачу на первую страницу после изменения условий.
    function resetPage() {
      page = 1;
      render();
    }

    // Очищает поисковый запрос и восстанавливает выдачу с текущими фильтрами.
    function clearSearch() {
      search.value = "";
      query = "";
      clear.hidden = true;
      resetPage();
      search.focus();
    }

    // Поиск применяется только при отправке формы; нативная очистка также восстанавливает выдачу.
    search.addEventListener("input", () => {
      clear.hidden = !search.value;

      if (!search.value && query) {
        query = "";
        resetPage();
      }
    });

    // Перехватывает отправку статической формы и обновляет локальные результаты.
    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      query = normalize(search.value);
      resetPage();
    });

    clear.addEventListener("click", clearSearch);

    // Фильтры не отправляют данные на сервер.
    filters.addEventListener("submit", (event) => event.preventDefault());

    filters.addEventListener("change", resetPage);

    // Сброс каталога очищает поиск, сортировку и фильтры вместе с визуальными селектами.
    filters.addEventListener("reset", () => {
      search.value = "";
      query = "";
      clear.hidden = true;
      sort.closest(".js-topic").dispatchEvent(new Event("catalog:reset-select"));
      queueMicrotask(resetPage);
    });

    // Позволяет восстановить весь каталог прямо из пустой выдачи.
    root.querySelector(".js-catalog-reset").addEventListener("click", () => {
      filters.reset();
      search.focus();
    });

    sort.addEventListener("change", resetPage);
    root.addEventListener("catalog:pagination-ready", render);

    // Принимает номер страницы от отдельного компонента навигации.
    root.addEventListener("catalog:page", (event) => {
      const number = event.detail.page;

      if (!Number.isInteger(number) || number < 1 || number > pageCount || number === page) return;

      page = number;
      render();
      count.focus({ preventScroll: true });
      count.scrollIntoView({ block: "center", behavior: "instant" });
    });

    // Воспроизводит состояния каталога через служебное меню без сохранения данных.
    root.addEventListener("catalog:demo-search", (event) => {
      const { state } = event.detail;

      filters.reset();
      sort.closest(".js-topic").dispatchEvent(new Event("catalog:reset-select"));
      search.value =
        {
          filled: "Панкратов",
          results: "Арктические экосистемы",
          empty: "Несуществующий ученый 123",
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
