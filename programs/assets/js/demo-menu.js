// Переключает состояния каталога и формы по образцу меню страницы events.
(() => {
  "use strict";

  const menu = document.querySelector(".js-demo-menu");

  if (!menu || menu.dataset.initialized === "true") return;

  menu.dataset.initialized = "true";

  // Отправляет состояние компоненту после обработчиков закрытия внешних списков.
  menu.addEventListener("click", (event) => {
    const button = event.target.closest(".js-demo-state");

    if (!button || !menu.contains(button)) return;

    const { target, state } = button.dataset;
    const root = document.querySelector(target === "form" ? ".js-contact-form" : ".js-catalog");

    if (!root) return;

    menu.querySelectorAll(".js-demo-state").forEach((item) => {
      if (item.dataset.target === target)
        item.setAttribute("aria-pressed", String(item === button));
    });

    setTimeout(() => {
      const name = target === "form" ? "programs:demo-form" : "programs:demo";
      root.dispatchEvent(new CustomEvent(name, { detail: { state } }));
    }, 0);
  });

  // Закрывает меню клавишей Escape и возвращает фокус на заголовок.
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    menu.open = false;
    menu.querySelector("summary")?.focus();
  });
})();
