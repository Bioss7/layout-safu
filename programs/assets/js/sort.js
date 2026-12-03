// Адаптирует клавиатурное поведение topic-select из scientists для сортировки каталога.
(() => {
  "use strict";

  document.querySelectorAll(".js-catalog-sort-wrap").forEach((root) => {
    const select = root.querySelector(".js-catalog-sort");
    const trigger = root.querySelector(".js-catalog-sort-trigger");
    const label = root.querySelector(".js-catalog-sort-label");
    const list = root.querySelector(".js-catalog-sort-list");
    const options = [...root.querySelectorAll(".js-catalog-sort-option")];

    if (!select || !trigger || !label || !list || !options.length || root.dataset.sortReady) return;

    root.dataset.sortReady = "true";

    let activeIndex = 0;
    let search = "";
    let searchTimer;

    options.forEach((option, index) => {
      if (!option.id) option.id = list.id + "-option-" + index;

      option.tabIndex = -1;
    });

    // Обновляет активный пункт, не перемещая фокус с комбобокса.
    function highlight(index) {
      activeIndex = index;
      options.forEach((option, optionIndex) => {
        option.classList.toggle("catalog__sort-option--active", optionIndex === index);
      });
      trigger.setAttribute("aria-activedescendant", options[index].id);
      const option = options[index];

      // Прокручивает только список; scrollIntoView сдвигал бы всю страницу.
      if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;

      if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
      }
    }

    // Закрывает список и очищает временный поиск по его вариантам.
    function close() {
      list.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      trigger.removeAttribute("aria-activedescendant");
      clearTimeout(searchTimer);
      search = "";
    }

    // Согласует подпись и aria-selected со значением скрытого нативного поля.
    function sync() {
      options.forEach((option) => {
        const selected = option.dataset.value === select.value;

        option.setAttribute("aria-selected", String(selected));

        if (selected) {
          const nativeLabel = select.selectedOptions[0]?.textContent.trim();

          label.textContent = nativeLabel || option.textContent.trim();
        }
      });
    }

    // Открывает список на текущем значении сортировки.
    function open() {
      if (select.disabled || trigger.disabled) return;

      const selectedIndex = options.findIndex((option) => option.dataset.value === select.value);

      list.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      highlight(Math.max(0, selectedIndex));
    }

    // Выбирает вариант и передаёт обычное событие change существующей выдаче.
    function choose(index) {
      if (select.disabled || trigger.disabled) return;

      select.value = options[index].dataset.value;
      sync();
      close();
      select.dispatchEvent(new Event("change", { bubbles: true }));
      trigger.focus({ preventScroll: true });
    }

    // Переключает список мышью или стандартной активацией кнопки.
    trigger.addEventListener("click", () => {
      if (list.hidden) open();
      else close();
    });

    // Поддерживает стрелки, крайние варианты, выбор и поиск по началу подписи.
    trigger.addEventListener("keydown", (event) => {
      const wasOpen = !list.hidden;

      if (event.key === "Escape" || event.key === "Tab") {
        if (wasOpen && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
        }

        close();
        return;
      }

      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();

        if (!wasOpen) open();

        if (event.key === "Home") highlight(0);
        else if (event.key === "End") highlight(options.length - 1);
        else if (wasOpen) {
          const direction = event.key === "ArrowDown" ? 1 : -1;

          highlight((activeIndex + direction + options.length) % options.length);
        }

        return;
      }

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();

        if (wasOpen) choose(activeIndex);
        else open();

        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();

        if (!wasOpen) open();

        clearTimeout(searchTimer);
        search += event.key.toLocaleLowerCase("ru");
        const index = options.findIndex((option) =>
          option.textContent.trim().toLocaleLowerCase("ru").startsWith(search),
        );

        if (index >= 0) highlight(index);

        searchTimer = setTimeout(() => {
          search = "";
        }, 700);
      }
    });

    options.forEach((option, index) => {
      // Сохраняет фокус на комбобоксе до завершения выбора указателем.
      option.addEventListener("mousedown", (event) => event.preventDefault());
      option.addEventListener("pointermove", () => highlight(index));
      option.addEventListener("click", () => choose(index));
    });

    // Закрывает список при переходе фокуса либо нажатии вне компонента.
    root.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
    });
    document.addEventListener("click", (event) => {
      if (!root.contains(event.target)) close();
    });
    select.addEventListener("change", sync);

    // Возвращает исходную подпись при сбросе каталога из демонстрационного меню.
    root.closest(".js-catalog")?.addEventListener("programs:demo", (event) => {
      if (event.detail?.state === "default") {
        select.value = "default";
        sync();
      }

      close();
    });
    sync();
  });
})();
