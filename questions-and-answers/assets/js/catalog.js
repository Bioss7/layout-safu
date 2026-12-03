// Поиск адаптирован из events/assets/js/catalog.js; данные остаются в HTML.
(() => {
  // Инициализирует каталог и его фильтры после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const root = document.querySelector(".js-catalog");

      if (!root || root.dataset.initialized) return;

      const form = root.querySelector(".js-filters");
      const search = root.querySelector(".js-search");
      const clear = root.querySelector(".js-search-clear");
      const count = root.querySelector(".js-count");
      const empty = root.querySelector(".js-empty");
      const cards = [...root.querySelectorAll(".js-question")];

      if (!form || !search || !clear || !count || !empty) return;

      root.dataset.initialized = "true";

      let category = "";

      // Приводит текст к единому виду для поиска и сравнения.
      const normalize = (value) => value.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();

      // Обновляет карточки и навигацию с учётом текущих фильтров.
      function render() {
        const query = normalize(search.value);
        const matching = cards.filter((card) => {
          const title = card.querySelector(".accordion__text").textContent;
          const matches =
            (!category || card.dataset.category === category) && normalize(title).includes(query);

          card.hidden = !matches;
          return matches;
        });
        const total = matching.length;
        const mod100 = total % 100;
        const mod10 = total % 10;

        let word = "вопросов";

        if (mod100 < 11 || mod100 > 14) {
          if (mod10 === 1) word = "вопрос";
          else if (mod10 >= 2 && mod10 <= 4) word = "вопроса";
        }

        count.textContent = `Найдено: ${total} ${word}`;
        empty.hidden = total > 0;
        clear.hidden = !search.value && document.activeElement !== search;
        search
          .closest(".filters__search")
          .classList.toggle("filters__search--filled", Boolean(search.value));
        root.dispatchEvent(new CustomEvent("catalog:filtered", { detail: { cards: matching } }));
      }

      // Обрабатывает отправку формы без стандартного перехода страницы.
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        render();
      });

      // Обновляет состояние компонента при вводе значения.
      search.addEventListener("input", () => {
        clear.hidden = false;
        search
          .closest(".filters__search")
          .classList.toggle("filters__search--filled", Boolean(search.value));
      });

      // Обновляет состояние компонента при получении фокуса.
      search.addEventListener("focus", () => {
        clear.hidden = false;
      });

      // Обновляет состояние компонента при потере фокуса.
      search.addEventListener("blur", () => {
        clear.hidden = !search.value;
      });

      // Очищает поисковый запрос и обновляет список вопросов.
      clear.addEventListener("click", () => {
        search.value = "";
        render();
        search.focus();
      });

      // Синхронизирует компонент с данными пользовательского события.
      root.addEventListener("rubrics:change", (event) => {
        category = event.detail.category;
        render();
      });

      render();
    },
    { once: true },
  );
})();
