// Локальная демовыдача. Данные не отправляются и не сохраняются.
(() => {
  // Инициализирует каталог и его фильтры после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const root = document.querySelector(".js-catalog");

      if (!root || root.dataset.initialized) return;

      root.dataset.initialized = "true";

      const form = root.querySelector(".js-filters");
      const sort = root.querySelector('[name="sort"]');
      const search = root.querySelector(".js-search");
      const clear = root.querySelector(".js-search-clear");
      const cards = [...root.querySelectorAll(".js-event-card")];
      const list = root.querySelector(".catalog__cards");
      const mobile = matchMedia("(max-width: 576px)");
      const tablet = matchMedia("(max-width: 992px)");

      let page = 1;

      // Синхронизирует порядок фильтров с текущим адаптивом.
      function syncFilterOrder() {
        // Порядок полей меняется в адаптивах Figma. DOM сохраняет порядок Tab.
        const keys = tablet.matches
          ? ["profile", "format", "department", "audience"]
          : ["profile", "department", "format", "audience"];
        const fields = root.querySelector(".filters__fields");

        keys.forEach((key) => fields.append(form.elements[key].closest(".js-topic")));
      }

      // Обновляет карточки и навигацию с учётом текущих фильтров.
      function render() {
        const invalid = /[<>*]/.test(search.value);

        search.setAttribute("aria-invalid", String(invalid));
        search.classList.toggle("filters__input--invalid", invalid);
        root
          .querySelector(".filters__search")
          .classList.toggle("filters__search--invalid", invalid);
        root.querySelector(".js-search-error").hidden = !invalid;
        root.querySelector(".js-search-icon").hidden = invalid;
        root.querySelector(".js-search-alert").hidden = !invalid;
        clear.hidden = invalid || !search.value;

        const query = search.value.trim().toLocaleLowerCase("ru");
        const matches = cards.filter((card) => {
          if (invalid || !card.textContent.toLocaleLowerCase("ru").includes(query)) return false;

          return ["profile", "department", "format", "audience"].every((key) => {
            const selected = form.elements[key].value.split(",").filter(Boolean);

            return !selected.length || selected.includes(card.dataset[key]);
          });
        });

        if (sort.value === "Сначала новые") {
          matches.sort((a, b) => Number(b.dataset.recordId) - Number(a.dataset.recordId));
        } else if (sort.value === "По названию") {
          matches.sort((a, b) =>
            a
              .querySelector(".event-card__title")
              .textContent.localeCompare(b.querySelector(".event-card__title").textContent, "ru"),
          );
        }

        let size = 9;

        if (tablet.matches) size = 4;

        if (mobile.matches) size = 2;

        const totalPages = Math.ceil(matches.length / size);

        page = Math.max(1, Math.min(page, totalPages || 1));

        cards.forEach((card) => {
          card.hidden = true;
        });

        matches.forEach((card) => list.append(card));

        matches.slice((page - 1) * size, page * size).forEach((card) => {
          card.hidden = false;
        });

        const count = matches.length;
        const last = count % 10;
        const teens = count % 100 >= 11 && count % 100 <= 14;

        let word = "мероприятий";

        if (!teens && last === 1) word = "мероприятие";
        else if (!teens && last >= 2 && last <= 4) word = "мероприятия";

        root.querySelector(".js-results-count").textContent = `Найдено: ${count} ${word}`;
        root.querySelector(".js-empty").hidden = count > 0;
        root.querySelector(".js-catalog-status").textContent = count
          ? `Страница ${page} из ${totalPages}`
          : "Нет результатов";
        root.dispatchEvent(new CustomEvent("catalog:render", { detail: { page, totalPages } }));
      }

      // Возвращает каталог на первую страницу и обновляет результаты.
      function resetPage() {
        page = 1;
        render();
      }

      form.addEventListener("submit", (event) => event.preventDefault());

      root.querySelector(".js-sort").addEventListener("submit", (event) => event.preventDefault());

      // Обновляет состояние компонента при вводе значения.
      search.addEventListener("input", () => {
        root.querySelector(".filters__search").classList.remove("filters__search--demo-hover");
        resetPage();
      });

      // Синхронизирует компонент при изменении выбранного значения или адаптива.
      form.addEventListener("change", (event) => {
        // Поиск уже обновлён на input. Повторный render при blur перемещает
        // карточку между pointerdown и click и поглощает переход по ссылке.
        if (event.target !== search) resetPage();
      });

      sort.addEventListener("change", resetPage);

      // Восстанавливает состояние компонента после сброса формы.
      form.addEventListener("reset", () => {
        root.querySelector(".filters__search").classList.remove("filters__search--demo-hover");
        queueMicrotask(resetPage);
      });

      sort.form.addEventListener("reset", () => queueMicrotask(resetPage));

      // Очищает поисковый запрос и возвращает первую страницу.
      clear.addEventListener("click", () => {
        search.value = "";
        resetPage();
        search.focus();
      });

      const toggle = root.querySelector(".js-filter-toggle");

      // Переключает видимость полей фильтрации.
      toggle.addEventListener("click", () => {
        const fields = root.querySelector(".filters__fields");
        fields.hidden = !fields.hidden;
        toggle.setAttribute("aria-expanded", String(!fields.hidden));
      });

      // Синхронизирует компонент с данными пользовательского события.
      root.addEventListener("catalog:page", (event) => {
        page = event.detail.page;
        render();
      });

      root.addEventListener("catalog:refresh", render);

      mobile.addEventListener("change", render);

      // Синхронизирует компонент при изменении выбранного значения или адаптива.
      tablet.addEventListener("change", () => {
        syncFilterOrder();
        render();
      });

      syncFilterOrder();
      render();
    },
    { once: true },
  );
})();
