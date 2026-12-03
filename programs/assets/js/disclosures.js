// Подключает раскрывающиеся панели фильтров каталога и прежней шапки детальной страницы.
(() => {
  "use strict";
  const storage = {
    // Читает сохранённое значение или возвращает запасное при недоступности хранилища.
    read(key, fallback) {
      try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
      } catch {
        console.warn(
          "[programs-disclosures] Не удалось прочитать настройки из localStorage; используется значение по умолчанию.",
        );

        return fallback;
      }
    },

    // Сохраняет значение, учитывая возможную недоступность хранилища.
    write(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        console.warn(
          "[programs-disclosures] Не удалось сохранить настройки в localStorage; изменения действуют до перезагрузки страницы.",
        );
      }
    },
  };
  const disclosures = [...document.querySelectorAll("[data-disclosure], [data-filter-toggle]")];

  // Переключает видимость панели и состояние управляющей кнопки.
  const setDisclosure = (button, open) => {
    const panel = document.getElementById(button.getAttribute("aria-controls"));

    if (!panel) return;

    button.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
  };

  // Переключает выбранную панель и закрывает несовместимые раскрытые панели.
  disclosures.forEach((button) =>
    button.addEventListener("click", () => {
      const open = button.getAttribute("aria-expanded") !== "true";

      if (button.hasAttribute("data-disclosure"))
        disclosures
          .filter((other) => other !== button && other.hasAttribute("data-disclosure"))
          .forEach((other) => setDisclosure(other, false));

      setDisclosure(button, open);

      if (open && button.getAttribute("aria-controls") === "header-search")
        document.getElementById("site-search").focus();
    }),
  );

  // Закрывает панели при нажатии за их пределами.
  document.addEventListener("click", (event) => {
    disclosures
      .filter((button) => button.hasAttribute("data-disclosure"))
      .forEach((button) => {
        const panel = document.getElementById(button.getAttribute("aria-controls"));

        if (!button.contains(event.target) && !panel?.contains(event.target))
          setDisclosure(button, false);
      });
  });

  // Обрабатывает клавиатурную навигацию и управляющие клавиши.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    const active = disclosures.find(
      (button) =>
        button.getAttribute("aria-expanded") === "true" &&
        (button === document.activeElement ||
          document
            .getElementById(button.getAttribute("aria-controls"))
            ?.contains(document.activeElement)),
    );

    if (active) {
      setDisclosure(active, false);
      active.focus();
    } else
      disclosures
        .filter((button) => button.hasAttribute("data-disclosure"))
        .forEach((button) => setDisclosure(button, false));
  });

  const contrast = document.querySelector("[data-contrast]");

  // Переключает контрастное оформление и состояние кнопки.
  function setContrast(on) {
    document.body.classList.toggle("is-contrast", on);
    contrast?.setAttribute("aria-pressed", String(on));
  }

  setContrast(storage.read("safu-contrast", false));

  // Переключает режим контрастности и сохраняет выбор.
  contrast?.addEventListener("click", () => {
    const on = !document.body.classList.contains("is-contrast");

    setContrast(on);
    storage.write("safu-contrast", on);
  });
})();
