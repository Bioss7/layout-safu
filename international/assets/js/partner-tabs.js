// Инициализирует вкладки и прокрутку списка партнёров после загрузки разметки.
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".js-partner-network").forEach((root) => {
    const list = root.querySelector(".js-partner-tabs");
    const tabs = [...root.querySelectorAll(".js-partner-tab")];
    const panels = [...root.querySelectorAll(".js-partner-panel")];

    if (!list || !tabs.length || !panels.length || list.dataset.initialized) return;

    list.dataset.initialized = "true";

    // Переключает активную вкладку и связанное содержимое.
    function activate(tab, focus = false) {
      tabs.forEach((item) => {
        const selected = item === tab;

        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
      });

      panels.forEach((panel) => {
        panel.hidden = panel.id !== tab.getAttribute("aria-controls");
      });

      if (focus) tab.focus({ preventScroll: true });

      // Перемещаем только ленту вкладок, не всю страницу.
      const bounds = list.getBoundingClientRect();
      const rect = tab.getBoundingClientRect();

      if (rect.left < bounds.left) list.scrollLeft -= bounds.left - rect.left;

      if (rect.right > bounds.right) list.scrollLeft += rect.right - bounds.right;

      root.dispatchEvent(new Event("partners:change"));
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(tab));

      // Обрабатывает клавиатурную навигацию и управляющие клавиши.
      tab.addEventListener("keydown", (event) => {
        let next = index;

        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;

        event.preventDefault();
        activate(tabs[next], true);
      });
    });

    let drag;
    let suppressClick = false;

    // Запоминает начало взаимодействия указателем.
    list.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;

      suppressClick = false;

      // Многострочные мобильные вкладки не требуют перетаскивания.
      if (getComputedStyle(list).flexWrap !== "nowrap" || list.scrollWidth <= list.clientWidth)
        return;

      drag = { id: event.pointerId, x: event.clientX, scroll: list.scrollLeft, moved: false };
    });

    // Обновляет положение компонента при перемещении указателя.
    list.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;

      const delta = event.clientX - drag.x;

      if (!drag.moved && Math.abs(delta) <= 5) return;

      if (!drag.moved) list.setPointerCapture(event.pointerId);

      drag.moved = true;
      suppressClick = true;
      list.classList.add("partner-network__tabs--dragging");
      list.scrollLeft = drag.scroll - delta;
    });

    // Завершает перетаскивание списка и освобождает захват указателя.
    function stopDrag() {
      if (drag && list.hasPointerCapture(drag.id)) list.releasePointerCapture(drag.id);

      drag = null;
      list.classList.remove("partner-network__tabs--dragging");
    }

    // Обновляет компонент при изменении размеров окна.
    window.addEventListener("resize", () => {
      stopDrag();
      suppressClick = false;
    });

    list.addEventListener("pointerup", stopDrag);

    // Сбрасывает состояние при отмене взаимодействия указателем.
    list.addEventListener("pointercancel", () => {
      stopDrag();
      suppressClick = false;
    });

    list.addEventListener("lostpointercapture", stopDrag);

    // Обрабатывает выход указателя за границы компонента.
    list.addEventListener("pointerleave", () => {
      if (drag && !drag.moved) stopDrag();
    });

    // Подавляет случайное нажатие после перетаскивания вкладок.
    list.addEventListener(
      "click",
      (event) => {
        if (!suppressClick) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        suppressClick = false;
      },
      true,
    );

    activate(tabs.find((tab) => tab.getAttribute("aria-selected") === "true") || tabs[0]);
  });
});
