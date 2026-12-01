(() => {
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const menu = document.querySelector(".js-demo-menu");
      if (!menu || new URLSearchParams(window.location.search).get("demo") !== "1") return;
      menu.closest(".demo-menu-anchor").hidden = false;
      menu.addEventListener("click", (event) => {
        const button = event.target.closest(".js-demo-state");
        if (!button) return;
        const { state } = button.dataset;
        menu.querySelectorAll(".js-demo-state").forEach((item) => {
          item.setAttribute("aria-pressed", String(item === button));
        });
        menu.open = false;
        // Открываем список после завершения клика по меню.
        setTimeout(
          () =>
            document
              .querySelector(".js-catalog")
              ?.dispatchEvent(new CustomEvent("catalog:demo-search", { detail: { state } })),
          0,
        );
      });
    },
    { once: true },
  );
})();
