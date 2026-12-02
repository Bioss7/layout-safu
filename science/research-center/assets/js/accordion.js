(() => {
  function initAccordions() {
    document.querySelectorAll(".js-accordion").forEach((root) => {
      const trigger = root.querySelector(".js-accordion-trigger");
      const body = root.querySelector(".js-accordion-body");
      if (!trigger || !body) return;

      function setExpanded(expanded) {
        trigger.setAttribute("aria-expanded", String(expanded));
        root.classList.toggle("accordion--open", expanded);
        body.hidden = !expanded;
      }

      trigger.addEventListener("click", () => {
        setExpanded(body.hidden);
      });

      root.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || body.hidden) return;
        event.preventDefault();
        setExpanded(false);
        trigger.focus();
      });
    });
  }

  // Каждый компонент подключается отдельно и запускается после готовности DOM.
  document.addEventListener("DOMContentLoaded", initAccordions, { once: true });
})();
