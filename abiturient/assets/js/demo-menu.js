// Настраивает меню демонстрационных состояний в изолированной области видимости.
(() => {
  // Инициализирует меню демонстрационных состояний после загрузки разметки.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      const menu = document.querySelector(".js-demo-menu");
      const form = document.querySelector(".js-question-form");

      if (!menu || !form || new URLSearchParams(location.search).get("demo") !== "form") return;

      menu.closest(".demo-menu-anchor").hidden = false;

      const submit = form.querySelector(".js-question-submit");
      const status = form.querySelector(".js-form-status");
      const trigger = form.querySelector(".js-topic-trigger");
      const topic = form.querySelector('[name="topic"]');
      const submitText = submit.textContent;

      // Применяет выбранное демонстрационное состояние формы.
      menu.addEventListener("click", (event) => {
        const button = event.target.closest(".js-demo-state");

        if (!button) return;

        const state = button.dataset.state;

        menu.querySelectorAll(".js-demo-state").forEach((item) => {
          item.setAttribute("aria-pressed", String(item === button));
        });

        // Каждый пример начинается с чистой формы; состояние не хранится между загрузками.
        form.reset();
        submit.disabled = false;
        submit.textContent = submitText;
        form.removeAttribute("aria-busy");
        status.hidden = true;
        status.textContent = "";

        form
          .querySelectorAll("[aria-invalid]")
          .forEach((item) => item.removeAttribute("aria-invalid"));

        form
          .querySelectorAll(".form-field--error")
          .forEach((item) => item.classList.remove("form-field--error"));

        form.querySelectorAll(".form-field__error").forEach((item) => {
          item.textContent = "";
        });

        form
          .querySelectorAll(".js-topic-option")
          .forEach((item) => item.setAttribute("aria-selected", "false"));

        form.querySelector(".js-topic-value").textContent = "Выберите тему вопроса";
        form.querySelector(".js-topic-list").hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        form.querySelector(".js-topic").classList.remove("topic-select--open");
        topic.value = "";

        if (!["default", "invalid", "select"].includes(state)) {
          topic.value = "budget";
          form.querySelector('[data-value="budget"]').setAttribute("aria-selected", "true");
          form.querySelector(".js-topic-value").textContent = "Поступление - бюджет";
          form.querySelector('[name="name"]').value = "Тестовый абитуриент";
          form.querySelector('[name="email"]').value = "test@example.com";
          form.querySelector('[name="question"]').value = "Как подать документы онлайн?";
          form.querySelector(".js-consent").checked = true;
        }

        form.querySelectorAll(".js-field-input").forEach((item) => {
          item.dispatchEvent(new Event("input", { bubbles: true }));
        });

        if (state === "invalid") form.requestSubmit();

        // Отложенный click не закрывается обработчиком клика вне селекта.
        if (state === "select") setTimeout(() => trigger.click(), 0);

        if (state === "pending") {
          submit.disabled = true;
          submit.textContent = "Отправка…";
          form.setAttribute("aria-busy", "true");
        }

        if (["success", "error"].includes(state)) {
          status.textContent =
            state === "success"
              ? "Демонстрация: вопрос успешно отправлен. Данные не отправлялись."
              : "Демонстрация ошибки отправки. Выберите «Повтор», чтобы восстановить форму.";
          status.hidden = false;
        }

        form.scrollIntoView({ block: "start" });
      });
    },
    { once: true },
  );
})();
