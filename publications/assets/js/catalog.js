// Управляет локальной выдачей публикаций и патентов без сетевых запросов и сохранения данных.
(() => {
  const publicationTitle =
    "Journal of Arctic Research Journal of Arctic Research Journal of Arcticnal of Arctic Research";
  const patentTitle = "Способ получения 1-нитронафталина";
  const authors = { ivanov: "Иванов И.И.", petrov: "Петров П.П.", smirnova: "Смирнова А.В." };
  const journals = { scopus: "Scopus", vak: "ВАК", rinc: "РИНЦ" };
  const patentTypes = {
    software: "Свидетельство о регистрации программы для ЭВМ",
    invention: "Изобретение",
    model: "Полезная модель",
  };
  const topicKeys = [
    "science",
    "experiments",
    "social",
    "electro",
    "development",
    "neuro",
    "chemistry",
  ];
  const numberFormat = new Intl.NumberFormat("ru");

  // Нормализует текст для поиска без учета регистра, лишних пробелов и различия е/ё.
  function normalize(value) {
    return value.toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/\s+/g, " ").trim();
  }

  // Первые карточки повторяют макет; остальные записи позволяют проверить реальную пагинацию.
  function createEntries(kind) {
    const publication = kind === "publications";
    const length = publication ? 86 : 15;
    const examples = publication
      ? [
          "Исследование экосистем Арктики",
          "Нейронные сети в научных исследованиях",
          "Химические технологии Севера",
        ]
      : [
          "Программа мониторинга арктических экосистем",
          "Способ переработки древесины",
          "Устройство для исследования материалов",
        ];

    return Array.from({ length }, (_, index) => {
      const initial = index < (publication ? 5 : 4);
      const author = initial ? "ivanov" : ["ivanov", "petrov", "smirnova"][index % 3];
      const initialTitle = publication ? publicationTitle : patentTitle;
      const title = initial ? initialTitle : examples[index % 3];
      const date = initial
        ? "2026-11-15"
        : `${2026 - (index % 3)}-${String(1 + (index % 12)).padStart(2, "0")}-15`;
      const publicationType = ["article", "monograph", "report"][index % 3];
      const patentType = initial ? "software" : ["software", "invention", "model"][index % 3];
      const entry = {
        id: `${kind}-${index + 1}`,
        title,
        author,
        authors:
          !publication || index === 1
            ? [authors[author], authors[author], authors[author]]
            : [authors[author]],
        authorText:
          index === 1 && publication ? "Иванов И.И., Иванов И.И., Иванов И.И." : authors[author],
        type: publication ? publicationType : patentType,
        journal: initial ? "scopus" : ["scopus", "vak", "rinc"][index % 3],
        scope: initial ? "chemistry" : ["chemistry", "it", "engineering"][index % 3],
        year: date.slice(0, 4),
        date,
        topics: [topicKeys[index % topicKeys.length]],
      };

      entry.searchText = normalize(
        [title, entry.authorText, journals[entry.journal], patentTypes[entry.type]]
          .filter(Boolean)
          .join(" "),
      );
      return entry;
    });
  }

  // Создает независимое состояние вкладки, которое сохраняется при переключении.
  function createState() {
    return {
      query: "",
      draft: "",
      sort: "default",
      page: 1,
      filters: {},
      topics: [],
      from: "",
      to: "",
      error: false,
      previewFixture: null,
      lastMatchedCount: null,
    };
  }

  // Подключает каталог, если на странице есть его разметка и оба шаблона карточек.
  function initCatalog() {
    const root = document.querySelector(".js-catalog");
    const publicationTemplate = root?.querySelector(".js-publication-template");
    const patentTemplate = root?.querySelector(".js-patent-template");

    if (!root || !publicationTemplate || !patentTemplate || root.dataset.initialized) return;

    const searchForm = root.querySelector(".js-catalog-form");
    const search = root.querySelector(".js-catalog-query");
    const clear = root.querySelector(".js-search-clear");
    const cards = root.querySelector(".js-catalog-results");
    const count = root.querySelector(".js-catalog-count");
    const empty = root.querySelector(".js-catalog-empty");
    const error = root.querySelector(".js-catalog-error");
    const active = root.querySelector(".js-catalog-active");
    const sort = root.querySelector(".js-catalog-sort");
    const sidebar = root.querySelector(".js-catalog-sidebar");
    const submit = root.querySelector(".js-catalog-submit");
    const toolbar = count?.closest(".catalog__toolbar");
    const layout = root.querySelector(".catalog__layout");
    const results = root.querySelector(".catalog__results");
    const compactMedia = window.matchMedia("(max-width: 576px)");
    const tabletMedia = window.matchMedia("(min-width: 577px) and (max-width: 992px)");
    const tabs = [...root.querySelectorAll(".js-catalog-tab")];
    const forms = [...root.querySelectorAll(".js-catalog-filters")];
    const entries = {
      publications: createEntries("publications"),
      patents: createEntries("patents"),
    };
    const states = { publications: createState(), patents: createState() };

    if (
      !searchForm ||
      !search ||
      !cards ||
      !count ||
      !empty ||
      !error ||
      !sort ||
      forms.length !== 2
    )
      return;

    root.dataset.initialized = "true";

    let kind = "publications";
    let pageCount = 1;
    let loadingTimer;
    let resettingCurrent = false;

    // Возвращает форму текущей вкладки.
    function currentForm() {
      return forms.find((form) => form.dataset.tabPanel === kind);
    }

    // Обновляет подпись и выбранные пункты существующего компонента topic-select.
    function syncSelect(field) {
      field.closest(".js-topic")?.dispatchEvent(new Event("catalog:sync-select"));
    }

    // Заполняет копию шаблона; textContent сохраняет безопасный вывод поисковых данных.
    function renderCard(entry) {
      const template = kind === "publications" ? publicationTemplate : patentTemplate;
      const item = template.content.firstElementChild.cloneNode(true);
      const values = {
        title: entry.title,
        journal: journals[entry.journal],
        type: patentTypes[entry.type] || entry.type,
      };

      Object.entries(values).forEach(([name, value]) => {
        item.querySelectorAll(`.js-card-${name}`).forEach((node) => {
          node.textContent = value;
        });
      });

      item.querySelectorAll(".js-card-author").forEach((node, index) => {
        const group =
          node.closest(".publication-card__datum--author, .patent-card__datum--author") ||
          node.parentElement;

        node.textContent = entry.authors[index] || "";
        group.hidden = index >= entry.authors.length;
      });

      item.dataset.id = entry.id;
      return item;
    }

    // Создает кнопку удаления одного активного условия.
    function createChip(label, action) {
      const button = document.createElement("button");

      button.type = "button";
      button.className = "catalog__chip";
      button.textContent = label;
      button.setAttribute("aria-label", "Убрать параметр: " + label);
      button.addEventListener("click", action);
      return button;
    }

    // Показывает действующие параметры и позволяет убрать каждое условие отдельно.
    function renderActive() {
      if (!active) return;

      const state = states[kind];
      const chips = [];

      currentForm()
        .querySelectorAll(".js-field-input[data-filter]")
        .forEach((field) => {
          const key = field.dataset.filter;
          const values = (state.filters[key] || "").split(",").filter(Boolean);

          values.forEach((value) => {
            const option = [
              ...field.closest(".js-topic").querySelectorAll(".js-topic-option"),
            ].find((item) => item.dataset.value === value);

            chips.push(
              createChip(
                (key === "author" ? "Автор: " : "") + (option?.textContent.trim() || value),
                () => {
                  state.filters[key] = values.filter((item) => item !== value).join(",");
                  field.value = state.filters[key];
                  syncSelect(field);
                  resetPage();
                },
              ),
            );
          });
        });

      state.topics.forEach((value) => {
        const topic = [...currentForm().querySelectorAll(".js-catalog-topic")].find(
          (item) => item.dataset.value === value,
        );

        chips.push(
          createChip(topic?.textContent.trim() || value, () => {
            state.topics = state.topics.filter((item) => item !== value);
            topic?.setAttribute("aria-pressed", "false");
            resetPage();
          }),
        );
      });

      if (state.from || state.to) {
        const dates = [state.from || "…", state.to || "…"].join(" — ");

        chips.push(
          createChip(dates, () => {
            state.from = "";
            state.to = "";
            currentForm()
              .querySelector(".js-calendar")
              ?.dispatchEvent(new CustomEvent("calendar:set", { detail: { from: "", to: "" } }));
            resetPage();
          }),
        );
      }

      active.replaceChildren(...chips);
      active.hidden = chips.length === 0;
    }

    // Применяет пересечение групп фильтров, поиск и включительные границы периода.
    function render() {
      const state = states[kind];
      const query = normalize(state.query);
      const source = state.previewFixture ?? entries[kind];
      const matched = source.filter((entry) => {
        const matchesFields = Object.entries(state.filters).every(
          ([key, value]) => !value || value.split(",").includes(entry[key]),
        );
        const matchesTopics =
          state.topics.length === 0 || state.topics.some((topic) => entry.topics.includes(topic));
        const matchesDates =
          (!state.from || entry.date >= state.from) && (!state.to || entry.date <= state.to);

        return entry.searchText.includes(query) && matchesFields && matchesTopics && matchesDates;
      });

      if (state.sort === "title-asc") matched.sort((a, b) => a.title.localeCompare(b.title, "ru"));

      if (state.sort === "title-desc") matched.sort((a, b) => b.title.localeCompare(a.title, "ru"));

      const pageSize = kind === "publications" ? 5 : 4;

      pageCount = state.error ? 0 : Math.ceil(matched.length / pageSize);
      state.page = Math.min(state.page, Math.max(1, pageCount));

      const offset = (state.page - 1) * pageSize;

      cards.replaceChildren(
        ...(state.error ? [] : matched.slice(offset, offset + pageSize).map(renderCard)),
      );
      cards.hidden = state.error || matched.length === 0;
      empty.hidden = state.error || matched.length > 0;
      error.hidden = !state.error;
      if (!state.error) state.lastMatchedCount = matched.length;

      const displayedCount = state.error
        ? (state.lastMatchedCount ?? matched.length)
        : matched.length;
      const noResults = state.error || matched.length === 0;
      const appliedPreview =
        !state.error && state.previewFixture !== null && state.previewFixture.length > 0;
      const compact = appliedPreview && compactMedia.matches;

      count.textContent = "Найдено: " + numberFormat.format(displayedCount);
      root.dataset.activeTab = kind;
      root.setAttribute("aria-busy", "false");
      root.classList.toggle("catalog--empty", !state.error && matched.length === 0);
      root.classList.toggle("catalog--error", state.error);
      root.classList.toggle("catalog--applied-preview", appliedPreview);

      const section = root.closest(".section--catalog");

      section?.classList.toggle("section--catalog-no-results", noResults);
      section?.classList.toggle(
        "section--catalog-patents-no-results",
        noResults && kind === "patents",
      );
      root
        .querySelector("#patents-filter-fields > .filters__fields")
        ?.classList.toggle("filters__fields--no-results", noResults && kind === "patents");
      toolbar?.classList.toggle("catalog__toolbar--compact", compact);
      results?.classList.toggle("catalog__results--compact", compact);
      layout?.classList.toggle("catalog__layout--compact", compact);

      if (sidebar) sidebar.hidden = compact;

      if (submit) submit.hidden = compact;

      sort.closest(".js-topic").hidden = compact;
      root
        .closest(".publications-page")
        ?.querySelector(".hero__title")
        ?.classList.toggle("hero__title--patents-no-results", noResults && kind === "patents");
      root
        .closest(".publications-page")
        ?.querySelector(".hero__title")
        ?.classList.toggle("hero__title--error", state.error);
      renderActive();
      if (toolbar) toolbar.hidden = noResults && !(kind === "publications" && tabletMedia.matches);

      if (active && (state.error || matched.length === 0)) active.hidden = true;

      root.dispatchEvent(
        new CustomEvent("catalog:results", { detail: { page: state.page, pageCount } }),
      );
    }

    // Любое изменение условий начинает новую выдачу и снимает демонстрационную ошибку.
    function resetPage() {
      clearTimeout(loadingTimer);
      states[kind].previewFixture = null;
      states[kind].page = 1;
      states[kind].error = false;
      render();
    }

    // Синхронизирует кнопку очистки с фактическим содержимым поискового поля.
    function updateSearchClear() {
      if (clear) clear.hidden = !search.value;
    }

    // Восстанавливает все контролы выбранной вкладки и ее баннер.
    function restoreControls() {
      const state = states[kind];

      search.value = state.draft;
      sort.value = state.sort;
      syncSelect(sort);
      updateSearchClear();
      forms.forEach((form) => {
        form.hidden = form.dataset.tabPanel !== kind;
      });
      tabs.forEach((tab) => {
        const selected = tab.dataset.tab === kind;

        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        tab.classList.toggle("catalog__tab--active", selected);
      });
      currentForm()
        .querySelector(".js-calendar")
        ?.dispatchEvent(
          new CustomEvent("calendar:set", { detail: { from: state.from, to: state.to } }),
        );

      const bannerTitle = root.querySelector(".js-catalog-banner-title");
      const bannerDescription = root.querySelector(".js-catalog-banner-description");
      const bannerImage = root.querySelector(".js-catalog-banner-image");
      const panel = root.querySelector("#catalog-panel");

      if (bannerImage) {
        const imageName =
          kind === "publications" ? "publications-banner.png" : "patents-banner.png";

        bannerImage.src = new URL(imageName, bannerImage.src).href;
      }

      if (panel) panel.setAttribute("aria-labelledby", kind + "-tab");

      document
        .querySelector(".hero__title")
        ?.classList.toggle("hero__title--patents", kind === "patents");

      if (bannerTitle)
        bannerTitle.textContent =
          kind === "publications" ? "Отдел научных изданий" : "Центр патентования";

      if (bannerDescription) {
        const key = kind === "publications" ? "publications" : "patents";
        const saved = bannerDescription.dataset[key];

        if (saved) bannerDescription.textContent = saved;
      }
    }

    // Сбрасывает текущую вкладку, не уничтожая параметры второй вкладки.
    function resetCurrent() {
      states[kind] = createState();
      resettingCurrent = true;
      currentForm().reset();
      resettingCurrent = false;
      currentForm()
        .querySelectorAll(".js-catalog-topic")
        .forEach((topic) => topic.setAttribute("aria-pressed", "false"));
      restoreControls();
      resetPage();
    }

    // Переключает вкладку, сохраняя неподтвержденный текст поиска отдельно от примененного.
    function switchTab(nextKind) {
      if (!states[nextKind] || nextKind === kind) return;

      states[kind].draft = search.value;
      clearTimeout(loadingTimer);
      kind = nextKind;
      restoreControls();
      render();
      root.dispatchEvent(new CustomEvent("catalog:tab", { detail: { kind } }));
    }

    // Отправка формы применяет запрос; обычный ввод сохраняет только черновик.
    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      states[kind].query = search.value.trim();
      states[kind].draft = search.value;
      resetPage();
    });

    // Нативный крестик type=search также снимает уже примененный запрос.
    search.addEventListener("input", () => {
      const hadPreview = states[kind].previewFixture !== null;

      states[kind].draft = search.value;
      updateSearchClear();

      if (hadPreview) {
        states[kind].previewFixture = null;
        resetPage();
      }

      if (!search.value && states[kind].query) {
        states[kind].query = "";
        resetPage();
      }
    });

    // Кнопка очистки убирает запрос и возвращает фокус к поиску.
    clear?.addEventListener("click", () => {
      search.value = "";
      states[kind].query = "";
      states[kind].draft = "";
      updateSearchClear();
      resetPage();
      search.focus();
    });

    forms.forEach((form) => {
      // Статическая форма фильтров не отправляет данные браузером.
      form.addEventListener("submit", (event) => event.preventDefault());

      // Считывает только подтвержденные значения компонентов select.
      form.addEventListener("change", (event) => {
        const field = event.target.closest(".js-field-input[data-filter]");

        if (!field || form.hidden) return;

        states[kind].filters[field.dataset.filter] = field.value;
        resetPage();
      });

      // Поля календаря передают только валидный диапазон без промежуточного ввода.
      form.addEventListener("calendar:change", (event) => {
        if (form.hidden) return;

        states[kind].from = event.detail.from;
        states[kind].to = event.detail.to;
        resetPage();
      });

      // Нативный reset выполняется после события, поэтому рендер переносится в микрозадачу.
      form.addEventListener("reset", () => {
        if (form.hidden || resettingCurrent) return;

        states[kind] = createState();
        queueMicrotask(() => {
          form
            .querySelectorAll(".js-catalog-topic")
            .forEach((topic) => topic.setAttribute("aria-pressed", "false"));
          restoreControls();
          render();
        });
      });

      // Темы внутри группы объединяются по ИЛИ, остальные группы — по И.
      form.addEventListener("click", (event) => {
        const topic = event.target.closest(".js-catalog-topic");

        if (!topic) return;

        const selected = states[kind].topics.includes(topic.dataset.value);

        states[kind].topics = selected
          ? states[kind].topics.filter((value) => value !== topic.dataset.value)
          : [...states[kind].topics, topic.dataset.value];
        topic.setAttribute("aria-pressed", String(!selected));
        resetPage();
      });
    });

    // Сортировка не меняет ни запрос, ни выбранные условия.
    sort.addEventListener("change", () => {
      states[kind].sort = sort.value || "default";
      resetPage();
    });

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => switchTab(tab.dataset.tab));

      // Вкладки поддерживают привычную навигацию стрелками, Home и End.
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;

        event.preventDefault();

        let next =
          event.key === "ArrowLeft"
            ? (index - 1 + tabs.length) % tabs.length
            : (index + 1) % tabs.length;

        if (event.key === "Home") next = 0;

        if (event.key === "End") next = tabs.length - 1;

        switchTab(tabs[next].dataset.tab);
        tabs[next].focus();
      });
    });

    // Сброс доступен и в пустой выдаче, и рядом с активными параметрами.
    root
      .querySelectorAll('.js-catalog-reset:not([type="reset"])')
      .forEach((button) => button.addEventListener("click", resetCurrent));

    // Повтор снимает только искусственную ошибку и сохраняет исходные параметры поиска.
    root.querySelectorAll(".js-catalog-retry").forEach((button) =>
      button.addEventListener("click", () => {
        states[kind].error = false;
        render();
      }),
    );

    root.addEventListener("catalog:pagination-ready", render);
    compactMedia.addEventListener("change", render);
    tabletMedia.addEventListener("change", render);

    // Каталог проверяет границы номера, запрошенного отдельным компонентом пагинации.
    root.addEventListener("catalog:page", (event) => {
      const page = event.detail.page;

      if (!Number.isInteger(page) || page < 1 || page > pageCount || page === states[kind].page)
        return;

      states[kind].page = page;
      render();
      count.focus({ preventScroll: true });
      count.scrollIntoView({ block: "center", behavior: "instant" });
    });

    // Счетчики макетных крайних значений меняют только вкладки служебного предпросмотра.
    function setTabCounts(values) {
      tabs.forEach((tab) => {
        const counter = tab.querySelector(".js-catalog-tab-count");

        if (counter) counter.textContent = numberFormat.format(values[tab.dataset.tab]);
      });
    }

    // Переключает проверяемые состояния без фиктивной серверной интеграции.
    root.addEventListener("catalog:demo-search", (event) => {
      const name = event.detail.state;

      if (["counts-one", "counts-mixed", "counts-large"].includes(name)) {
        let patentCount = 15;

        if (name === "counts-one") patentCount = 1;

        if (name === "counts-large") patentCount = 1000;

        switchTab(name === "counts-large" ? "patents" : "publications");

        setTabCounts({
          publications: name === "counts-one" ? 1 : 1000,
          patents: patentCount,
        });
        return;
      }

      setTabCounts({ publications: entries.publications.length, patents: entries.patents.length });

      if (name === "calendar-range") {
        switchTab("patents");
        resetCurrent();
        states[kind].from = "2026-11-10";
        states[kind].to = "2026-11-24";
        render();

        const calendar = currentForm().querySelector(".js-calendar");

        calendar?.dispatchEvent(
          new CustomEvent("calendar:set", {
            detail: { from: states[kind].from, to: states[kind].to },
          }),
        );
        // Меню может находиться далеко от поля: сначала показываем сам календарный контрол.
        calendar?.scrollIntoView({ block: "end", behavior: "instant" });
        calendar?.dispatchEvent(new CustomEvent("calendar:open", { detail: { mode: "days" } }));
        return;
      }

      if (name.startsWith("calendar-")) {
        resetPage();

        const calendar = currentForm().querySelector(".js-calendar");
        const calendarModes = { day: "days", month: "months", year: "years" };
        const requestedMode = name.replace("calendar-", "");

        calendar?.scrollIntoView({ block: "end", behavior: "instant" });

        if (name === "calendar-invalid") calendar?.dispatchEvent(new Event("calendar:invalid"));
        else
          calendar?.dispatchEvent(
            new CustomEvent("calendar:open", {
              detail: { mode: calendarModes[requestedMode] || requestedMode },
            }),
          );
        return;
      }

      if (name === "filters-collapsed") {
        resetPage();

        const toggle = currentForm().querySelector(".js-filters-toggle");

        if (toggle?.getAttribute("aria-expanded") === "true") toggle.click();
        return;
      }

      if (name === "error") {
        states[kind].error = true;
        render();
        return;
      }

      resetCurrent();

      if (name === "filled") search.value = "Арктики";

      if (name === "results") {
        search.value = kind === "publications" ? "Arctic" : "нитронафталин";
        states[kind].previewFixture = [entries[kind][0]];
        states[kind].filters.author = "ivanov";

        const authorField = currentForm().querySelector('[data-filter="author"]');

        authorField.value = "ivanov";
        syncSelect(authorField);
      }

      if (name === "empty") states[kind].previewFixture = [];

      states[kind].draft = search.value;
      states[kind].query = name === "filled" ? "" : search.value;
      updateSearchClear();
      render();

      if (name === "loading") {
        root.setAttribute("aria-busy", "true");
        loadingTimer = setTimeout(render, 700);
      }

      if (name === "select" || name === "sort") {
        const trigger =
          name === "sort"
            ? sort.closest(".js-topic")?.querySelector(".js-topic-trigger")
            : currentForm().querySelector(".js-topic-trigger");

        trigger?.focus();
        trigger?.click();
      }
    });

    setTabCounts({ publications: entries.publications.length, patents: entries.patents.length });
    restoreControls();
    render();
  }

  document.addEventListener("DOMContentLoaded", initCatalog, { once: true });
})();
