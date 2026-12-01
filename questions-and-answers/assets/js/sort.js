// В Figma критерии названы «Текст»: меняется выбор, порядок записей сохраняется.
(() => {
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const root = document.querySelector(".js-sort");
      if (!root || root.dataset.initialized) return;
      const trigger = root.querySelector(".js-sort-trigger");
      const menu = root.querySelector(".js-sort-menu");
      const label = root.querySelector(".js-sort-label");
      const reset = root.querySelector(".js-sort-reset");
      const options = [...root.querySelectorAll(".js-sort-option")];
      if (!trigger || !menu || !label || !reset) return;
      root.dataset.initialized = "true";
      function setOpen(open, focus = false) {
        trigger.setAttribute("aria-expanded", String(open));
        menu.hidden = !open;
        if (focus) trigger.focus();
      }
      trigger.addEventListener("click", () => setOpen(menu.hidden));
      options.forEach((option) =>
        option.addEventListener("click", () => {
          options.forEach((item) => item.setAttribute("aria-checked", String(item === option)));
          label.textContent = "Текст";
          root.classList.add("filters__sort--selected");
          setOpen(false, true);
        }),
      );
      reset.addEventListener("click", () => {
        options.forEach((item, index) => item.setAttribute("aria-checked", String(index === 0)));
        label.textContent = "Сортировка";
        root.classList.remove("filters__sort--selected");
        setOpen(false, true);
      });
      root.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !menu.hidden) {
          event.preventDefault();
          setOpen(false, true);
        }
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          setOpen(true);
          const index = options.indexOf(document.activeElement);
          let next = 0;
          if (event.key === "End") next = options.length - 1;
          else if (event.key === "ArrowDown") next = (index + 1) % options.length;
          else if (event.key === "ArrowUp") next = (index - 1 + options.length) % options.length;
          options[next].focus();
        }
      });
      document.addEventListener("click", (event) => {
        if (!root.contains(event.target)) setOpen(false);
      });
    },
    { once: true },
  );
})();
