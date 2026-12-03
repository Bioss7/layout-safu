// Меню проверки адаптировано из events и управляет формой и загрузчиком отдельно.
(() => {
  // Подключает меню один раз после появления разметки.
  function initDemoMenu() {
    const menu = document.querySelector(".js-demo-menu");
    const form = document.querySelector(".js-contact-form");

    if (!menu || !form || menu.dataset.initialized) return;

    menu.dataset.initialized = "true";

    // Откладывает переключение до завершения обработчика закрытия select по внешнему клику.
    menu.addEventListener("click", (event) => {
      const button = event.target.closest(".js-demo-state");

      if (!button) return;

      const { target, state } = button.dataset;

      menu.querySelectorAll(`[data-target="${target}"]`).forEach((item) => {
        item.setAttribute("aria-pressed", String(item === button));
      });
      setTimeout(() => {
        if (target === "upload") {
          form.dispatchEvent(new CustomEvent("web-form:restore"));
          form
            .querySelector(".js-file-upload")
            .dispatchEvent(new CustomEvent("web-form:upload-demo", { detail: { state } }));
        } else {
          form.dispatchEvent(new CustomEvent("web-form:demo-form", { detail: { state } }));
        }
      }, 0);
    });
  }

  document.addEventListener("DOMContentLoaded", initDemoMenu, { once: true });
})();
