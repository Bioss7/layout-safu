// Доступные пояснения общие для таблицы и карточного представления.
(() => {
  "use strict";

  // Делегирует события, поэтому повторное отображение записей не дублирует обработчики.
  function initTooltips() {
    const root = document.querySelector(".js-catalog");

    if (!root || root.dataset.tooltipsReady) return;

    root.dataset.tooltipsReady = "true";

    let opened = null;
    let pinned = false;

    // Убирает составной эталонный кадр перед обычным взаимодействием.
    function clearReference() {
      root.querySelectorAll(".tooltip--reference").forEach((tooltip) => {
        const panel = tooltip.querySelector(".js-tooltip-panel");
        const trigger = tooltip.querySelector(".js-tooltip-trigger");

        tooltip.classList.remove("tooltip--reference");
        if (trigger) trigger.setAttribute("aria-expanded", "false");
        tooltip
          .querySelector(".tooltip__icon--chevron")
          ?.classList.remove("tooltip__icon--expanded");
        if (panel) {
          panel.hidden = true;
          panel.classList.remove("tooltip__panel--reference-" + tooltip.dataset.kind);
        }
      });
    }

    // Закрывает единственное пояснение и при необходимости возвращает фокус.
    function closeTooltip(restoreFocus = false) {
      if (!opened) return;

      const trigger = opened.querySelector(".js-tooltip-trigger");
      const panel = opened.querySelector(".js-tooltip-panel");

      if (trigger) trigger.setAttribute("aria-expanded", "false");
      opened.querySelector(".tooltip__icon--chevron")?.classList.remove("tooltip__icon--expanded");
      if (panel) panel.hidden = true;
      if (restoreFocus && trigger) trigger.focus({ preventScroll: true });

      opened = null;
      pinned = false;
    }

    // Состояние закрепления различает временное наведение и намеренный клик/касание.
    function openTooltip(tooltip, pin = false) {
      const trigger = tooltip.querySelector(".js-tooltip-trigger");
      const panel = tooltip.querySelector(".js-tooltip-panel");

      if (!trigger || !panel) return;

      if (opened !== tooltip) closeTooltip();

      opened = tooltip;
      pinned = pin;
      trigger.setAttribute("aria-expanded", "true");
      tooltip.querySelector(".tooltip__icon--chevron")?.classList.add("tooltip__icon--expanded");
      panel.hidden = false;
    }

    root.addEventListener("click", (event) => {
      const close = event.target.closest(".js-tooltip-close");

      if (close) {
        const trigger = close.closest(".js-tooltip")?.querySelector(".js-tooltip-trigger");

        clearReference();
        closeTooltip(true);
        trigger?.focus({ preventScroll: true });
        return;
      }

      const trigger = event.target.closest(".js-tooltip-trigger");

      if (!trigger) return;

      const tooltip = trigger.closest(".js-tooltip");

      clearReference();

      if (opened === tooltip && pinned) closeTooltip();
      else openTooltip(tooltip, true);
    });

    root.addEventListener("pointerover", (event) => {
      if (event.pointerType === "touch" || pinned) return;

      const trigger = event.target.closest(".js-tooltip-trigger");

      if (trigger) {
        clearReference();
        openTooltip(trigger.closest(".js-tooltip"));
      }
    });

    root.addEventListener("pointerout", (event) => {
      if (!opened || pinned || opened.contains(event.relatedTarget)) return;

      if (opened.contains(event.target)) closeTooltip();
    });

    document.addEventListener("click", (event) => {
      if (event.target.closest(".js-demo-menu")) return;

      if (opened && !opened.contains(event.target)) closeTooltip();

      if (!event.target.closest(".js-tooltip, .js-demo-menu")) clearReference();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;

      clearReference();
      if (!opened) return;
      event.preventDefault();
      closeTooltip(true);
    });

    // Уход клавиатурой из пояснения закрывает его, не перехватывая Tab.
    root.addEventListener("focusout", (event) => {
      if (opened && opened.contains(event.target) && !opened.contains(event.relatedTarget)) {
        closeTooltip();
      }
    });

    root.addEventListener("competition:before-render", () => {
      clearReference();
      closeTooltip();
    });

    // Меню открывает реальный компонент после синхронного отображения данных.
    root.addEventListener("competition:rendered", (event) => {
      const kind = event.detail.state;
      const compact = window.matchMedia("(max-width: 1200px)").matches;

      if (kind === "figma" && !compact) {
        const targets = [
          ['.js-competition-table thead .js-tooltip[data-kind="passing"]', "passing"],
          ['.js-table-body .js-record:first-child .js-tooltip[data-kind="award"]', "award"],
          ['.js-table-body .js-record:nth-child(3) .js-tooltip[data-kind="scores"]', "scores"],
        ];

        targets.forEach(([selector, state]) => {
          const tooltip = root.querySelector(selector);
          const panel = tooltip?.querySelector(".js-tooltip-panel");
          const trigger = tooltip?.querySelector(".js-tooltip-trigger");

          if (!tooltip || !panel || !trigger) return;

          tooltip.classList.add("tooltip--reference");
          panel.classList.add("tooltip__panel--reference-" + state);
          trigger.setAttribute("aria-expanded", "true");
          tooltip
            .querySelector(".tooltip__icon--chevron")
            ?.classList.add("tooltip__icon--expanded");
          panel.hidden = false;
        });
        return;
      }

      if (!["main", "passing", "award", "scores"].includes(kind)) return;

      const target = compact ? ".js-catalog-cards" : ".js-competition-table";
      const tooltip = root.querySelector(target + ' .js-tooltip[data-kind="' + kind + '"]');

      if (tooltip) openTooltip(tooltip, true);
    });
  }

  document.addEventListener("DOMContentLoaded", initTooltips, { once: true });
})();
