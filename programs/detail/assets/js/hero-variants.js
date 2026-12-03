// Переключает цветовые схемы первого экрана через служебное меню.
(() => {
  "use strict";

  const menu = document.querySelector(".js-program-theme-menu");
  const intro = document.querySelector(".js-program-intro");

  if (!menu || !intro || menu.dataset.initialized === "true") return;

  const buttons = [...menu.querySelectorAll(".js-program-theme")];
  const themes = [
    "bachelor-specialist",
    "healthcare-1",
    "healthcare-2",
    "math-natural-sciences",
    "social-sciences",
    "arts-culture",
    "education",
    "agriculture",
  ];
  const modifiers = themes.map((theme) => `program-intro--${theme}`);

  if (!buttons.length) return;

  menu.dataset.initialized = "true";

  // Сохраняет базовые классы секции и синхронизирует выбранную схему с кнопками.
  function applyTheme(theme) {
    if (!themes.includes(theme)) return;

    intro.classList.remove(...modifiers);
    intro.classList.add(`program-intro--${theme}`);

    buttons.forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.programTheme === theme));
    });
  }

  applyTheme("arts-culture");

  // Нативные кнопки одинаково переключают схему мышью и клавиатурой.
  menu.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;

    const button = event.target.closest(".js-program-theme");

    if (!button || !menu.contains(button)) return;

    applyTheme(button.dataset.programTheme);
  });

  // Закрывает раскрытое меню и возвращает фокус на его заголовок.
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !menu.open) return;

    event.preventDefault();
    menu.open = false;
    menu.querySelector("summary")?.focus();
  });
})();
