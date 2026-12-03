// Инициализирует панель поиска в шапке после загрузки разметки.
document.addEventListener("DOMContentLoaded", () => {
  const root = document.querySelector("#header-search");

  if (!root || root.dataset.initialized) return;

  root.dataset.initialized = "true";

  const input = root.querySelector(".js-header-query");
  const form = root.querySelector(".js-header-search-form");
  const clear = root.querySelector(".js-header-clear");
  const body = root.querySelector(".header-panels__search-body");
  const count = root.querySelector(".js-header-search-count");
  const list = root.querySelector(".header-panels__search-results");
  const empty = root.querySelector(".header-panels__search-empty");
  const emptyQuery = root.querySelector(".js-search-empty-query");
  const pagination = root.querySelector(".pagination--search");
  const pages = root.querySelector(".js-search-pages");
  const previous = root.querySelector(".js-search-previous");
  const next = root.querySelector(".js-search-next");
  const sort = root.querySelector(".js-search-sort");
  const trigger = sort.querySelector(".js-sort-trigger");
  const menu = sort.querySelector(".js-sort-menu");
  const label = sort.querySelector(".js-sort-label");
  const options = [...sort.querySelectorAll(".js-sort-option")];

  // Приводит текст к единому виду для поиска и сравнения.
  const normalize = (value) =>
    value.toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/\s+/g, " ").trim();

  // Локальные демонстрационные записи: серверный поиск здесь не подключён.
  const items = [...root.querySelectorAll(".js-header-result")].map((element) => ({
    element,
    text: normalize(element.textContent + " " + (element.dataset.searchKeywords || "")),
    date: element.querySelector("time").dateTime,
  }));
  const pageSize = 4;

  let matches = [];
  let page = 1;
  let order = "relevance";
  let timer;

  // Переключает меню сортировки и при необходимости возвращает фокус.
  function setSortOpen(open, returnFocus = false) {
    trigger.setAttribute("aria-expanded", String(open));
    menu.hidden = !open;

    if (returnFocus) trigger.focus({ preventScroll: true });
  }

  // Переключает развёрнутый вид поиска и уведомляет шапку.
  function showView(expanded) {
    root.classList.toggle("header-panels__search--expanded", expanded);
    root.dispatchEvent(new CustomEvent("header-search-view", { detail: { expanded } }));
  }

  // Отменяет отложенный поиск и снимает состояние загрузки.
  function cancel() {
    clearTimeout(timer);
    root.setAttribute("aria-busy", "false");
  }

  // Возвращает компонент в исходное состояние.
  function reset() {
    cancel();
    input.value = "";
    matches = [];
    page = 1;
    order = "relevance";

    items.forEach(({ element }) => (element.hidden = true));

    body.hidden = true;
    empty.hidden = true;
    pagination.hidden = true;
    count.textContent = "";
    label.textContent = "Сортировка";

    options.forEach((option) => {
      option.setAttribute("aria-pressed", String(option.dataset.searchSort === order));
    });

    clear.classList.add("search-input__clear--hidden");
    setSortOpen(false);
    root.classList.remove("header-panels__search--expanded", "header-panels__search--loading");
  }

  // Выводит отсортированные результаты поиска и постраничную навигацию.
  function render() {
    const sorted = [...matches];

    if (order === "date") sorted.sort((a, b) => b.date.localeCompare(a.date));

    const total = Math.max(1, Math.ceil(sorted.length / pageSize));

    page = Math.min(page, total);

    items.forEach(({ element }) => (element.hidden = true));

    sorted.forEach(({ element }) => list.append(element));

    sorted.slice((page - 1) * pageSize, page * pageSize).forEach(({ element }) => {
      element.hidden = false;
    });

    body.hidden = false;
    list.hidden = sorted.length === 0;
    empty.hidden = sorted.length !== 0;
    count.textContent = `Найдено: ${sorted.length}`;
    pagination.hidden = false;
    previous.disabled = page === 1;
    next.disabled = page === total;
    pages.replaceChildren();

    for (let number = 1; number <= total; number += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "js-search-page pagination__button";
      button.dataset.page = String(number);
      button.textContent = String(number).padStart(2, "0");
      button.setAttribute("aria-label", `Страница ${number}`);

      if (number === page) button.setAttribute("aria-current", "page");

      pages.append(button);
    }
  }

  // Переключает страницу результатов и обновляет отображение.
  function changePage(number) {
    page = number;
    render();
    pages.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    body.scrollIntoView({ block: "start", behavior: "instant" });
  }

  root.addEventListener("header-search-reset", reset);

  // Обрабатывает отправку формы без стандартного перехода страницы.
  form.addEventListener("submit", (event) => {
    event.preventDefault();

    const query = normalize(input.value);

    if (!query) return;

    cancel();
    setSortOpen(false);
    page = 1;
    showView(true);
    body.hidden = false;
    list.hidden = true;
    empty.hidden = true;
    pagination.hidden = true;

    items.forEach(({ element }) => (element.hidden = true));

    emptyQuery.textContent = input.value.trim();
    count.textContent = "Поиск…";
    root.setAttribute("aria-busy", "true");
    root.classList.add("header-panels__search--loading");
    // Задержка демонстрирует состояние поиска; очистка и закрытие отменяют таймер.
    timer = setTimeout(() => {
      matches = items.filter((item) => item.text.includes(query));
      root.setAttribute("aria-busy", "false");
      root.classList.remove("header-panels__search--loading");
      render();
    }, 400);
  });

  // Обновляет состояние компонента при вводе значения.
  input.addEventListener("input", () => {
    clear.classList.toggle("search-input__clear--hidden", input.value.length === 0);
  });

  // Очищает поиск, возвращает компактный вид и фокус в поле.
  clear.addEventListener("click", () => {
    reset();
    showView(false);
    input.focus({ preventScroll: true });
  });

  previous.addEventListener("click", () => changePage(page - 1));

  next.addEventListener("click", () => changePage(page + 1));

  // Переключает страницу по номеру выбранной кнопки.
  pages.addEventListener("click", (event) => {
    const button = event.target.closest(".js-search-page");

    if (button) changePage(Number(button.dataset.page));
  });

  trigger.addEventListener("click", () => setSortOpen(menu.hidden));

  options.forEach((option) => {
    // Применяет выбранный порядок сортировки и обновляет результаты.
    option.addEventListener("click", () => {
      order = option.dataset.searchSort;
      page = 1;

      options.forEach((item) => item.setAttribute("aria-pressed", String(item === option)));

      label.textContent = option.textContent;
      setSortOpen(false, true);

      if (root.getAttribute("aria-busy") !== "true") render();
    });
  });

  // Обрабатывает клавиатурную навигацию и управляющие клавиши.
  sort.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      event.preventDefault();
      setSortOpen(false, true);
    }

    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;

    event.preventDefault();
    setSortOpen(true);

    const index = options.indexOf(document.activeElement);

    let target = 0;

    if (event.key === "End") target = options.length - 1;

    if (event.key === "ArrowDown") target = (index + 1) % options.length;

    if (event.key === "ArrowUp") {
      target = index < 0 ? options.length - 1 : (index - 1 + options.length) % options.length;
    }

    options[target].focus();
  });

  // Закрывает меню сортировки при нажатии за его пределами.
  document.addEventListener("click", (event) => {
    if (!sort.contains(event.target)) setSortOpen(false);
  });

  // Обрабатывает выход фокуса за пределы компонента.
  sort.addEventListener("focusout", (event) => {
    if (!sort.contains(event.relatedTarget)) setSortOpen(false);
  });

  reset();
});
