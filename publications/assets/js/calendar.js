(() => {
  // Разбирает календарную дату без преобразования часового пояса и нормализации ошибок.
  function parseDate(value, iso = false) {
    if (!value) return null;

    const pattern = iso ? /^(\d{4})-(\d{2})-(\d{2})$/ : /^(\d{2})\.(\d{2})\.(\d{4})$/;
    const match = pattern.exec(value.trim());

    if (!match) return false;

    const year = Number(match[iso ? 1 : 3]);
    const month = Number(match[2]) - 1;
    const day = Number(match[iso ? 3 : 1]);
    const date = new Date(0);
    date.setFullYear(year, month, day);
    date.setHours(0, 0, 0, 0);

    if (
      year < 1 ||
      date.getFullYear() !== year ||
      date.getMonth() !== month ||
      date.getDate() !== day
    ) {
      return false;
    }

    return date;
  }

  // Сериализует дату локально: UTC иначе сдвинул бы границы диапазона.
  function isoDate(date) {
    if (!date) return "";

    return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  // Форматирует значение текстового поля независимо от локали браузера.
  function inputDate(date) {
    if (!date) return "";

    return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getFullYear()).padStart(4, "0")}`;
  }

  // Краткая подпись повторяет макет; поля сохраняют однозначный числовой формат.
  function periodLabel(from, to) {
    const short = (date, year) => {
      const month = date
        .toLocaleDateString("ru-RU", { month: "short" })
        .replace(/\./g, "")
        .slice(0, 3);
      const suffix = year ? ` ${date.getFullYear()}` : "";

      return `${date.getDate()} ${month}${suffix}`;
    };

    if (from && to) {
      return `${short(from, from.getFullYear() !== to.getFullYear())} — ${short(to, true)}`;
    }

    if (from) return `С ${short(from, true)}`;
    if (to) return `До ${short(to, true)}`;

    return "Период не выбран";
  }

  // Создаёт кнопку действия с безопасным текстовым содержимым.
  function button(className, text, label) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.textContent = text;

    if (label) element.setAttribute("aria-label", label);

    return element;
  }

  // Инициализирует одну независимую пару полей или выпадающий период публикации.
  function initCalendar(root, index) {
    if (root.dataset.calendarReady) return;

    const triggers = [...root.querySelectorAll(".js-calendar-toggle")];
    const fromInput = root.querySelector(".js-calendar-from");
    const toInput = root.querySelector(".js-calendar-to");
    const value = root.querySelector(".js-calendar-value");
    const error = root.querySelector(".js-calendar-error");
    const emptyLabel = value?.textContent || "Год публикации";

    if (!triggers.length) return;

    if (typeof AirDatepicker === "undefined") {
      console.error("Календарь: локальная библиотека Air Datepicker не загружена.");

      if (error) {
        error.hidden = false;
        error.textContent = "Календарь недоступен. Даты можно ввести вручную.";
      }

      return;
    }

    root.dataset.calendarReady = "true";

    const popup = document.createElement("div");
    popup.className = "calendar__popup js-calendar-popup";
    popup.id = `calendar-popup-${index}`;
    popup.hidden = true;
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-label", root.dataset.calendarLabel || "Период публикации");
    const caption = document.createElement("p");
    caption.className = "calendar__caption";
    caption.textContent = root.dataset.calendarLabel || "Период публикации";
    const modes = document.createElement("div");
    modes.className = "calendar__modes";
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "Режим календаря");
    const modeNames = { days: "День", months: "Месяц", years: "Год" };

    for (const [mode, title] of Object.entries(modeNames)) {
      const tab = button("calendar__mode", title);
      tab.dataset.mode = mode;
      modes.append(tab);
    }

    const navigation = document.createElement("div");
    navigation.className = "calendar__navigation";
    const title = document.createElement("p");
    title.className = "calendar__title";
    title.setAttribute("aria-live", "polite");
    const arrows = document.createElement("div");
    arrows.className = "calendar__arrows";
    const previous = button("calendar__arrow calendar__arrow--previous", "", "Предыдущий период");
    const next = button("calendar__arrow", "", "Следующий период");
    arrows.append(previous, next);
    navigation.append(title, arrows);
    const host = document.createElement("div");
    host.className = "calendar__picker";
    const years = document.createElement("div");
    years.className = "calendar__years";
    years.setAttribute("role", "group");
    years.setAttribute("aria-label", "Выбор года");
    years.hidden = true;
    const footer = document.createElement("p");
    footer.className = "calendar__summary";
    footer.setAttribute("aria-live", "polite");
    popup.append(caption, modes, navigation, host, years, footer);
    root.append(popup);

    let activeTrigger = triggers[0];
    let mode = "days";
    let yearStart = 2016;
    let from = null;
    let to = null;
    let syncing = false;
    let keyboardDate = new Date(2026, 10, 1);

    const picker = new AirDatepicker(host, {
      inline: true,
      range: true,
      dynamicRange: true,
      toggleSelected: false,
      firstDay: 1,
      startDate: new Date(2026, 10, 1),
      fixedHeight: true,
      monthsField: "months",
      classes: "calendar__datepicker",
      navTitles: { days: "MMMM yyyy", months: "yyyy" },
      // Библиотека отвечает за диапазон; внешняя оболочка синхронизирует поля и каталог.
      onSelect({ date }) {
        if (syncing) return;

        const dates = Array.isArray(date) ? date : [date];
        from = dates[0] || null;
        to = dates[1] || null;
        clearError();
        updateValues();
        emitChange();
        decorateCells();
      },
      // При выборе месяца библиотека сама спускается к дням.
      onChangeView(view) {
        queueMicrotask(() => {
          mode = view || picker.currentView;
          updateView();
        });
      },
      // Перестроенные ячейки снова получают доступную клавиатурную семантику.
      onChangeViewDate() {
        queueMicrotask(updateView);
      },
    });

    // Убирает ошибку только после исправления или явного восстановления состояния.
    function clearError() {
      if (error) {
        error.hidden = true;
        error.textContent = "";
      }

      fromInput?.removeAttribute("aria-invalid");
      toInput?.removeAttribute("aria-invalid");
    }

    // Показывает конкретную ошибку, не меняя ранее применённый диапазон каталога.
    function showError(message, invalidInputs) {
      if (error) {
        error.hidden = false;
        error.textContent = message;
      }

      for (const input of invalidInputs) {
        if (!input) continue;

        input.setAttribute("aria-invalid", "true");

        if (error?.id) input.setAttribute("aria-describedby", error.id);
      }
    }

    // Передаёт только проверенные границы периода в каталог.
    function emitChange() {
      root.dispatchEvent(
        new CustomEvent("calendar:change", {
          bubbles: true,
          detail: { from: isoDate(from), to: isoDate(to) },
        }),
      );
    }

    // Обновляет оба текстовых представления единого диапазона.
    function updateValues() {
      if (fromInput) fromInput.value = inputDate(from);
      if (toInput) toInput.value = inputDate(to);

      const summary = periodLabel(from, to);

      if (value) value.textContent = from || to ? summary : emptyLabel;

      footer.textContent = summary;
      root.classList.toggle("calendar--filled", Boolean(from || to));
    }

    // Восстанавливает диапазон через публичный API без обратного события каталога.
    function syncPicker() {
      syncing = true;
      picker.clear({ silent: true });
      const dates = [from, to].filter(Boolean);

      if (dates.length) picker.selectDate(dates, { silent: true });

      syncing = false;
      decorateCells();
    }

    // Сохраняет корректный ручной ввод, включая открытые границы диапазона.
    function commitInputs() {
      const nextFrom = parseDate(fromInput?.value || "");
      const nextTo = parseDate(toInput?.value || "");
      clearError();

      if (nextFrom === false || nextTo === false) {
        const invalid = [];

        if (nextFrom === false) invalid.push(fromInput);
        if (nextTo === false) invalid.push(toInput);

        showError("Введите существующую дату в формате ДД.ММ.ГГГГ.", invalid);
        return;
      }

      if (nextFrom && nextTo && nextFrom > nextTo) {
        showError("Дата «от» не должна быть позже даты «до».", [fromInput, toInput]);
        return;
      }

      from = nextFrom;
      to = nextTo;
      syncPicker();
      updateValues();
      emitChange();
    }

    // Даёт ячейкам библиотеки текстовые подписи и клавиатурный фокус.
    function decorateCells() {
      const cells = [...host.querySelectorAll(".air-datepicker-cell")];

      for (const cell of cells) {
        cell.setAttribute("role", "button");
        cell.tabIndex = -1;
        cell.setAttribute("aria-pressed", String(cell.classList.contains("-selected-")));

        if (cell.dataset.isoDate) {
          const date = parseDate(cell.dataset.isoDate, true);

          if (date)
            cell.setAttribute(
              "aria-label",
              date.toLocaleDateString("ru-RU", {
                day: "numeric",
                month: "long",
                year: "numeric",
              }),
            );
        }
      }

      const focused = cells.find((cell) => cell.dataset.isoDate === isoDate(keyboardDate));
      const fallback =
        focused || cells.find((cell) => cell.classList.contains("-selected-")) || cells[0];

      if (fallback) fallback.tabIndex = 0;
    }

    // Строит прокручиваемые 84 года, как в макете; стрелки листают соседние блоки.
    function renderYears() {
      years.replaceChildren();

      for (let year = yearStart; year < yearStart + 84; year += 1) {
        const item = button("calendar__year", String(year));
        item.dataset.year = String(year);
        item.setAttribute("aria-pressed", String(year === picker.viewDate.getFullYear()));
        years.append(item);
      }
    }

    // Согласует навигацию оболочки с текущим представлением библиотеки.
    function updateView() {
      for (const tab of modes.children)
        tab.setAttribute("aria-pressed", String(tab.dataset.mode === mode));

      const isYears = mode === "years";
      host.hidden = isYears;
      years.hidden = !isYears;
      arrows.hidden = mode === "months";

      if (isYears) {
        title.textContent = `${yearStart}–${yearStart + 83}`;
        renderYears();
      } else if (mode === "months") {
        title.textContent = String(picker.viewDate.getFullYear());
      } else {
        const dateTitle = picker.viewDate.toLocaleDateString("ru-RU", {
          month: "long",
          year: "numeric",
        });
        title.textContent = dateTitle
          .replace(/ г\.$/, "")
          .replace(/^./, (letter) => letter.toUpperCase());
      }

      decorateCells();
    }

    // Выбор года и месяца меняет навигацию, а не применённые границы периода.
    function setMode(nextMode) {
      mode = nextMode;

      if (mode !== "years") picker.setCurrentView(mode, { silent: true });

      updateView();

      if (mode === "years") years.scrollTop = 0;
    }

    // Определяет доступное место: геометрию самого календаря по-прежнему задаёт CSS.
    function placePopup() {
      if (popup.hidden) return;

      const bounds = root.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop || 0;
      const viewportBottom = viewportTop + (viewport?.height || window.innerHeight);
      const above = Math.max(0, bounds.top - viewportTop - 20);
      const below = Math.max(0, viewportBottom - bounds.bottom - 20);
      const requiredHeight = 463;
      const opensAbove = below < requiredHeight && above > below;
      const available = opensAbove ? above : below;

      if (bounds.bottom <= viewportTop || bounds.top >= viewportBottom) {
        close();
        return;
      }

      popup.classList.toggle("calendar__popup--above", opensAbove);
      popup.style.setProperty("--calendar-available-height", `${available}px`);
    }

    // Открывает только один календарь и не переносит страницу при фокусировании.
    function open(trigger = triggers[0], nextMode = "days") {
      document.dispatchEvent(new CustomEvent("calendar:opening", { detail: root }));
      activeTrigger = trigger;
      popup.hidden = false;
      root.classList.add("calendar--open");

      for (const toggle of triggers) toggle.setAttribute("aria-expanded", "true");

      setMode(nextMode);
      placePopup();
      popup.scrollTop = 0;
      requestAnimationFrame(() =>
        modes.querySelector(`[data-mode="${mode}"]`)?.focus({ preventScroll: true }),
      );
    }

    // Возвращает фокус только при закрытии клавиатурой, не перехватывая внешний клик.
    function close(restoreFocus = false) {
      popup.hidden = true;
      root.classList.remove("calendar--open");

      for (const trigger of triggers) trigger.setAttribute("aria-expanded", "false");

      if (restoreFocus) activeTrigger.focus({ preventScroll: true });
    }

    for (const trigger of triggers) {
      trigger.setAttribute("aria-expanded", "false");
      trigger.setAttribute("aria-controls", popup.id);
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.addEventListener("click", () => {
        if (!popup.hidden && activeTrigger === trigger) {
          close();
          return;
        }

        open(trigger);
      });
    }

    for (const input of [fromInput, toInput].filter(Boolean)) {
      input.addEventListener("change", commitInputs);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commitInputs();
        }

        if (event.key === "ArrowDown" && event.altKey) {
          event.preventDefault();
          open(
            triggers.find(
              (trigger) => trigger.dataset.calendarFocus === (input === fromInput ? "from" : "to"),
            ),
          );
        }
      });
    }

    // Переключает режимы кнопками, сохраняя текущую позицию календаря.
    modes.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-mode]");

      if (tab) setMode(tab.dataset.mode);
    });

    // Нативный выбор года переводит к двенадцати месяцам выбранного года.
    years.addEventListener("click", (event) => {
      const item = event.target.closest("[data-year]");

      if (!item) return;

      const date = new Date(picker.viewDate);
      date.setFullYear(Number(item.dataset.year), picker.viewDate.getMonth(), 1);
      picker.setViewDate(date);
      setMode("months");
      requestAnimationFrame(() =>
        host.querySelector('[tabindex="0"]')?.focus({ preventScroll: true }),
      );
    });

    // Стрелки работают с месяцами, годами и соседними блоками списка лет.
    function navigate(direction) {
      if (mode === "years") {
        yearStart = Math.max(1, yearStart + direction * 84);
        updateView();
        years.scrollTop = 0;
        return;
      }

      if (direction < 0) picker.prev();
      else picker.next();

      updateView();
    }

    previous.addEventListener("click", () => navigate(-1));
    next.addEventListener("click", () => navigate(1));

    // Показывает клавиатурный фокус прокруткой popup, сохраняя положение страницы.
    popup.addEventListener("focusin", (event) => {
      if (!(event.target instanceof HTMLElement)) return;

      const bounds = popup.getBoundingClientRect();
      const target = event.target.getBoundingClientRect();

      if (target.top < bounds.top + 16) {
        popup.scrollTop += target.top - bounds.top - 16;
      } else if (target.bottom > bounds.bottom - 16) {
        popup.scrollTop += target.bottom - bounds.bottom + 16;
      }
    });

    // Клавиатурный выбор дней через API; месяцы используют штатный обработчик библиотеки.
    host.addEventListener("keydown", (event) => {
      const cell = event.target.closest(".air-datepicker-cell");

      if (!cell) return;

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();

        if (mode === "days") {
          const date = parseDate(cell.dataset.isoDate || "", true);

          if (date) {
            if (picker.selectedDates.length === 2) picker.clear({ silent: true });

            picker.selectDate(date);
          }
        } else {
          cell.click();
          queueMicrotask(() =>
            host.querySelector('[tabindex="0"]')?.focus({ preventScroll: true }),
          );
        }

        return;
      }

      const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

      if (!(event.key in offsets)) return;

      event.preventDefault();
      event.stopPropagation();

      if (mode === "days") {
        keyboardDate = parseDate(cell.dataset.isoDate || "", true) || picker.viewDate;
        keyboardDate = new Date(keyboardDate);
        keyboardDate.setDate(keyboardDate.getDate() + offsets[event.key]);
        picker.setViewDate(keyboardDate);
        updateView();
        requestAnimationFrame(() => {
          host
            .querySelector(`[data-iso-date="${isoDate(keyboardDate)}"]`)
            ?.focus({ preventScroll: true });
        });
      } else {
        const cells = [...host.querySelectorAll(".air-datepicker-cell")];
        let step = offsets[event.key];

        if (event.key === "ArrowUp") step = -3;
        if (event.key === "ArrowDown") step = 3;

        const nextCell = cells[(cells.indexOf(cell) + step + cells.length) % cells.length];
        cell.tabIndex = -1;
        nextCell.tabIndex = 0;
        nextCell.focus({ preventScroll: true });
      }
    });

    // Закрывает диалог по Escape и после ухода фокуса за пределы компонента.
    root.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !popup.hidden) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    });
    root.addEventListener("focusout", (event) => {
      // Перерисовка ячеек временно убирает фокус без настоящего перехода наружу.
      if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
    });
    document.addEventListener("pointerdown", (event) => {
      if (!root.contains(event.target)) close();
    });
    document.addEventListener("calendar:opening", (event) => {
      if (event.detail !== root) close();
    });
    window.addEventListener("resize", placePopup, { passive: true });
    window.visualViewport?.addEventListener("resize", placePopup, { passive: true });
    // Прокрутка внутри popup не должна менять его выбранную сторону.
    document.addEventListener(
      "scroll",
      (event) => {
        if (event.target instanceof Node && root.contains(event.target)) return;

        placePopup();
      },
      { capture: true, passive: true },
    );
    root.addEventListener("calendar:set", (event) => {
      const nextFrom = parseDate(event.detail?.from || "", true);
      const nextTo = parseDate(event.detail?.to || "", true);

      if (nextFrom === false || nextTo === false || (nextFrom && nextTo && nextFrom > nextTo))
        return;

      from = nextFrom;
      to = nextTo;
      clearError();
      syncPicker();
      updateValues();
      close();
    });
    root.addEventListener("calendar:close", () => close());
    root.addEventListener("calendar:open", (event) =>
      open(triggers[0], event.detail?.mode || "days"),
    );
    root.addEventListener("calendar:invalid", () => {
      if (fromInput) fromInput.value = "31.02.2026";

      showError("Введите существующую дату в формате ДД.ММ.ГГГГ.", [fromInput]);
    });
    root.closest("form")?.addEventListener("reset", () => {
      from = null;
      to = null;
      clearError();
      syncPicker();
      updateValues();
      close();
    });

    updateValues();
    updateView();
  }

  // Скрипт безопасен на страницах без календарей и при повторном подключении.
  function init() {
    document.querySelectorAll(".js-calendar").forEach(initCalendar);
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
