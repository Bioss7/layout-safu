// Настраивает выбор рубрики вопросов в изолированной области видимости.
(() => {
  // Инициализирует выбор рубрики вопросов после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const root = document.querySelector(".js-faq-rubrics");

      if (!root || root.dataset.initialized) return;

      const toggle = root.querySelector(".js-rubrics-toggle");
      const search = root.querySelector(".js-rubrics-search");
      const label = root.querySelector(".js-rubrics-label");
      const empty = root.querySelector(".js-rubrics-empty");
      const options = [...root.querySelectorAll(".js-rubric")];

      if (!toggle || !search || !label || !empty) return;

      root.dataset.initialized = "true";

      // Переключает раскрытие списка и при необходимости переводит фокус.
      function setOpen(open, restoreFocus = false) {
        toggle.setAttribute("aria-expanded", String(open));
        root.classList.toggle("faq-rubrics--open", open);

        if (restoreFocus) toggle.focus();
      }

      toggle.addEventListener("click", () =>
        setOpen(toggle.getAttribute("aria-expanded") !== "true"),
      );

      // Обновляет состояние компонента при вводе значения.
      search.addEventListener("input", () => {
        const query = search.value.toLocaleLowerCase("ru").trim();

        let matches = 0;

        options.forEach((option) => {
          const visible = option.textContent.toLocaleLowerCase("ru").includes(query);

          option.closest(".js-rubric-item").hidden = !visible;

          if (visible) matches++;
        });

        empty.hidden = matches > 0;
      });

      // Выбирает рубрику и уведомляет каталог об изменении фильтра.
      options.forEach((option) =>
        option.addEventListener("click", () => {
          options.forEach((item) => item.setAttribute("aria-pressed", String(item === option)));

          label.textContent = `Рубрики: ${option.dataset.category || "все рубрики"}`;
          root.closest(".js-catalog").dispatchEvent(
            new CustomEvent("rubrics:change", {
              detail: { category: option.dataset.category },
            }),
          );

          const wasOpen = toggle.getAttribute("aria-expanded") === "true";

          setOpen(false, wasOpen);
        }),
      );

      // Обрабатывает клавиатурную навигацию и управляющие клавиши.
      root.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
          event.preventDefault();
          setOpen(false, true);
        }
      });

      // Закрывает список рубрик при нажатии за его пределами.
      document.addEventListener("click", (event) => {
        if (!root.contains(event.target)) setOpen(false);
      });

      matchMedia("(max-width: 992px)").addEventListener("change", () => setOpen(false));
    },
    { once: true },
  );
})();
