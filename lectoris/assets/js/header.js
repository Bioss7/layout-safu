// Настраивает мобильное меню шапки в изолированной области видимости.
(() => {
  const root = document.querySelector(".js-header");

  if (!root || root.dataset.initialized) return;

  const toggle = root.querySelector(".js-header-toggle");
  const menu = root.querySelector(".js-header-menu");

  if (!toggle || !menu) return;

  root.dataset.initialized = "true";

  const mobile = window.matchMedia("(max-width: 992px)");

  let open = false;

  // Синхронизирует видимость меню, блокировку прокрутки и фокус.
  function update(restoreFocus = false) {
    root.classList.toggle("header--open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
    menu.hidden = mobile.matches && !open;

    if (restoreFocus) toggle.focus();
  }

  // Переключает раскрытие мобильного меню.
  toggle.addEventListener("click", () => {
    open = !open;
    update();
  });

  // Закрывает мобильное меню при выборе ссылки.
  menu.addEventListener("click", (event) => {
    if (mobile.matches && event.target.closest("a")) {
      open = false;
      update(true);
    }
  });

  // Обрабатывает клавиатурную навигацию и управляющие клавиши.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !open) return;

    open = false;
    update(true);
  });

  // Закрывает меню при нажатии за пределами шапки.
  document.addEventListener("click", (event) => {
    if (!open || root.contains(event.target)) return;

    open = false;
    update();
  });

  // Синхронизирует компонент при изменении выбранного значения или адаптива.
  mobile.addEventListener("change", () => {
    open = false;
    update();
  });

  update();
})();
