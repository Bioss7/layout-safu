// Инициализирует панели шапки и обработчики после загрузки разметки.
document.addEventListener("DOMContentLoaded", () => {
  const header = document.querySelector(".js-header");

  if (!header || header.dataset.initialized) return;

  header.dataset.initialized = "true";

  const buttons = [...header.querySelectorAll(".js-header-toggle")];
  const panelsWrap = document.querySelector(".js-header-panels");
  const panels = [...(panelsWrap?.querySelectorAll(".js-header-panel") ?? [])];
  const menuSections = [...(panelsWrap?.querySelectorAll(".js-header-section") ?? [])];
  const input = panelsWrap?.querySelector(".js-header-query");
  const searchPanel = panelsWrap?.querySelector('[data-header-panel="search"]');

  let active = null;
  let opener = null;
  let expandedSearch = false;
  let savedScroll = 0;

  const background = [...document.body.children].filter(
    (el) => el !== header && el !== panelsWrap && el.tagName !== "SCRIPT",
  );
  const inertBefore = new Map();

  // Возвращает видимые доступные элементы для перемещения фокуса.
  const focusable = () =>
    [...document.querySelectorAll('a[href], button, input, [tabindex="0"]')].filter(
      (el) =>
        !el.closest("[hidden], [inert]") &&
        el.getClientRects().length &&
        getComputedStyle(el).visibility !== "hidden" &&
        !el.disabled,
    );

  // Переключает компактный и развёрнутый вид поиска и доступность фона.
  function setSearchView(expanded) {
    expandedSearch = expanded;
    header.classList.toggle("header--open", expanded);
    panelsWrap?.classList.toggle("header-panels--open", expanded);
    document.documentElement.classList.toggle("page--search-results", expanded);
    // В компактном состоянии панель привязана к низу шапки и не сдвигает страницу.
    if (searchPanel) (expanded ? panelsWrap : header).append(searchPanel);

    background.forEach((el) => {
      el.inert = expanded && el.matches("footer") ? (inertBefore.get(el) ?? false) : true;
    });
  }

  // Синхронизирует шапку с текущим видом панели поиска.
  searchPanel?.addEventListener("header-search-view", (event) => {
    if (active !== "search") return;

    setSearchView(event.detail.expanded);

    if (expandedSearch) window.scrollTo({ top: 0, behavior: "instant" });
  });

  // Закрывает панель и восстанавливает фон, прокрутку и при необходимости фокус.
  function close(restoreFocus = true) {
    panelsWrap?.classList.remove("header-panels--open");
    searchPanel?.dispatchEvent(new Event("header-search-reset"));

    if (searchPanel) panelsWrap?.append(searchPanel);

    panels.forEach((panel) => {
      panel.hidden = true;
    });

    buttons.forEach((button) => button.setAttribute("aria-expanded", "false"));
    header.classList.remove("header--menu-open", "header--search-open", "header--open");
    document.documentElement.classList.remove("page--header-open");
    document.documentElement.classList.remove("page--search-results");

    background.forEach((el) => {
      el.inert = inertBefore.get(el) ?? false;
    });

    inertBefore.clear();
    header.removeAttribute("aria-label");

    active = null;
    expandedSearch = false;

    window.scrollTo({ top: savedScroll, behavior: "instant" });

    if (restoreFocus) opener?.focus({ preventScroll: true });
  }

  // Переключает раздел меню с учётом повторного нажатия на мобильном экране.
  function selectSection(button) {
    const wasOpen = button.getAttribute("aria-expanded") === "true";
    const mobile = window.matchMedia("(max-width: 768px)").matches;

    menuSections.forEach((item) => {
      const selected = item === button && !(mobile && wasOpen);

      item.classList.toggle("header-panels__section-btn--active", selected);
      item.setAttribute("aria-expanded", String(selected));
      panelsWrap.querySelector(
        '[data-header-submenu="' + item.dataset.headerSection + '"]',
      ).hidden = !selected;
    });
  }

  // Открывает нужную панель, обновляет доступность и переводит фокус внутрь.
  function open(name, button) {
    if (active === name) {
      close();
      return;
    }

    if (active) close(false);

    savedScroll = window.scrollY;
    active = name;

    panelsWrap?.classList.toggle("header-panels--open", name === "menu");
    opener = button;
    header.classList.add("header--" + name + "-open");
    header.classList.toggle("header--open", name === "menu");
    document.documentElement.classList.toggle("page--header-open", name === "menu");

    background.forEach((el) => {
      inertBefore.set(el, el.inert);
      el.inert = true;
    });

    header.setAttribute("aria-label", name === "menu" ? "Меню сайта" : "Поиск по сайту");
    buttons.forEach((item) => item.setAttribute("aria-expanded", String(item === button)));

    panels.forEach((panel) => {
      panel.hidden = panel.dataset.headerPanel !== name;
    });

    if (name === "menu") {
      menuSections.forEach((item) => {
        const selected = item.dataset.headerSection === "university";
        item.classList.toggle("header-panels__section-btn--active", selected);
        item.setAttribute("aria-expanded", String(selected));
        panelsWrap.querySelector(
          '[data-header-submenu="' + item.dataset.headerSection + '"]',
        ).hidden = !selected;
      });

      menuSections.find((item) => item.dataset.headerSection === "university")?.focus();
    } else {
      searchPanel?.dispatchEvent(new Event("header-search-reset"));
      setSearchView(false);
      input?.focus();
    }
  }

  // Подключает открытие панелей к кнопкам шапки.
  buttons.forEach((button) =>
    button.addEventListener("click", () => open(button.dataset.headerToggle, button)),
  );

  // Подключает закрытие панелей к их внутренним кнопкам.
  panelsWrap?.querySelectorAll(".js-header-close").forEach((button) => {
    button.addEventListener("click", () => close());
  });

  // Подключает переключение разделов меню.
  menuSections.forEach((button) => button.addEventListener("click", () => selectSection(button)));

  // Сохраняет доступный раздел меню при переходе между мобильным и настольным видом.
  window.matchMedia("(max-width: 768px)").addEventListener("change", (event) => {
    if (active !== "menu") return;

    const selected = menuSections.find((item) => item.getAttribute("aria-expanded") === "true");

    // В настольном меню нет мобильного раздела филиалов и всегда открыт один раздел.
    if (!event.matches && (!selected || selected.dataset.headerSection === "branches")) {
      const fallback = menuSections.find((item) => item.dataset.headerSection === "university");

      selectSection(fallback);
      fallback.focus({ preventScroll: true });
    }

    panelsWrap.querySelector('[data-header-panel="menu"]').scrollTop = 0;
  });

  // Настраивает выпадающие списки шапки.
  header.querySelectorAll(".js-header-dropdown").forEach((dropdown) => {
    const toggle = dropdown.querySelector("button");

    toggle.setAttribute("aria-expanded", "false");

    // Переключает видимость списка по нажатию на кнопку.
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") !== "true";

      dropdown.classList.toggle("header__dropdown--open", expanded);
      toggle.setAttribute("aria-expanded", String(expanded));
    });

    // Закрывает список, когда фокус выходит за его пределы.
    dropdown.addEventListener("focusout", (event) => {
      if (dropdown.contains(event.relatedTarget)) return;

      dropdown.classList.remove("header__dropdown--open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });

  // Закрывает выпадающие списки при нажатии вне них.
  document.addEventListener("click", (event) => {
    header.querySelectorAll(".js-header-dropdown").forEach((dropdown) => {
      if (dropdown.contains(event.target)) return;

      dropdown.classList.remove("header__dropdown--open");
      dropdown.querySelector("button").setAttribute("aria-expanded", "false");
    });
  });

  // Обрабатывает Escape и удерживает клавиатурный фокус в открытой панели.
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented) return;

    if (event.key === "Tab") input?.classList.add("search-input__field--keyboard");

    if (!active) return;

    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }

    if (event.key !== "Tab" || expandedSearch) return;

    const items = focusable();

    if (!items.length) return;

    const first = items[0],
      last = items[items.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  // Снимает признак клавиатурного ввода при использовании указателя.
  document.addEventListener("pointerdown", () => {
    input?.classList.remove("search-input__field--keyboard");
  });
});
