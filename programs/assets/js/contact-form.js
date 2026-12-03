// Настраивает контактную форму и выбор темы в изолированной области видимости.
(() => {
  "use strict";
  const contactForm = document.querySelector(".js-contact-form");

  if (contactForm && contactForm.dataset.initialized !== "true") {
    contactForm.dataset.initialized = "true";
    const fields = [...contactForm.querySelectorAll("input,select,textarea")];
    const topic = contactForm.querySelector(".js-contact-form-topic");
    const topicInput = topic.querySelector("[name=topic]");
    const topicTrigger = topic.querySelector(".js-contact-form-topic-trigger");
    const topicList = topic.querySelector(".js-contact-form-topic-list");
    const topicOptions = [...topicList.querySelectorAll("[role=option]")];

    let activeTopic = -1,
      typeAhead = "",
      typeAheadTimer;

    // Подсвечивает вариант темы и обновляет связь с полем выбора.
    const highlightTopic = (index) => {
      activeTopic = index;

      topicOptions.forEach((option, i) => option.classList.toggle("is-active", i === index));

      if (index >= 0) {
        topicTrigger.setAttribute("aria-activedescendant", topicOptions[index].id);
        topicOptions[index].scrollIntoView({ block: "nearest" });
      } else topicTrigger.removeAttribute("aria-activedescendant");
    };

    // Закрывает список тем и сбрасывает состояние раскрытия.
    const closeTopic = () => {
      topicList.hidden = true;
      topicTrigger.setAttribute("aria-expanded", "false");
      topicTrigger.removeAttribute("aria-activedescendant");
    };

    // Открывает список тем и подсвечивает выбранный вариант.
    const openTopic = () => {
      topicList.hidden = false;
      topicTrigger.setAttribute("aria-expanded", "true");

      const selected = topicOptions.findIndex(
        (option) => option.dataset.value === topicInput.value,
      );

      highlightTopic(selected < 0 ? 0 : selected);
    };

    // Выбирает тему и синхронизирует поле формы и подпись.
    const selectTopic = (index) => {
      if (index < 0) return;

      const option = topicOptions[index];

      topicInput.value = option.dataset.value;
      topicTrigger.querySelector(".js-contact-form-topic-label").textContent =
        option.textContent.trim();
      topicTrigger.classList.add("is-filled");

      topicOptions.forEach((item) => item.setAttribute("aria-selected", String(item === option)));

      closeTopic();
      validate(topicInput);
      topicTrigger.focus({ preventScroll: true });
    };

    topicTrigger.addEventListener("click", () => (topicList.hidden ? openTopic() : closeTopic()));

    // Выбирает тему по нажатию на вариант списка.
    topicList.addEventListener("click", (event) => {
      const option = event.target.closest("[role=option]");

      if (option) selectTopic(topicOptions.indexOf(option));
    });

    // Обрабатывает клавиатурную навигацию и управляющие клавиши.
    topicTrigger.addEventListener("keydown", (event) => {
      const open = !topicList.hidden;

      if (event.key === "Tab") {
        closeTopic();
        return;
      }

      if (event.key === "Escape") {
        closeTopic();
        event.preventDefault();
        return;
      }

      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();

        if (!open) openTopic();

        if (event.key === "Home") highlightTopic(0);
        else if (event.key === "End") highlightTopic(topicOptions.length - 1);
        else if (open)
          highlightTopic(
            (activeTopic + (event.key === "ArrowDown" ? 1 : -1) + topicOptions.length) %
              topicOptions.length,
          );
        else if (event.key === "ArrowUp") highlightTopic(topicOptions.length - 1);

        return;
      }

      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open ? selectTopic(activeTopic) : openTopic();
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        clearTimeout(typeAheadTimer);
        typeAhead += event.key.toLocaleLowerCase("ru");

        if (!open) openTopic();

        const index = topicOptions.findIndex((option) =>
          option.textContent.trim().toLocaleLowerCase("ru").startsWith(typeAhead),
        );

        if (index >= 0) highlightTopic(index);

        typeAheadTimer = setTimeout(() => {
          typeAhead = "";
        }, 700);
      }
    });

    // Закрывает список тем при нажатии за его пределами.
    document.addEventListener("click", (event) => {
      if (!topic.contains(event.target)) closeTopic();
    });

    // Обновляет состояние компонента при потере фокуса.
    topicTrigger.addEventListener("blur", () => {
      closeTopic();
      validate(topicInput);
    });

    // Сохраняем фокус на поле выбора до обработки нажатия на вариант.
    topicList.addEventListener("mousedown", (event) => event.preventDefault());

    // Проверяет значение поля и обновляет сообщение об ошибке.
    function validate(field) {
      let error = "";

      if (
        (field.required || field.hasAttribute("data-required")) &&
        (field.type === "checkbox" ? !field.checked : !field.value.trim())
      )
        error =
          field.type === "checkbox"
            ? "Необходимо согласие на обработку данных."
            : "Заполните это поле.";
      else if (field.type === "email" && field.validity.typeMismatch)
        error = "Укажите корректный адрес электронной почты.";
      else if (
        field.name === "phone" &&
        field.value.trim() &&
        !/^\d{10,15}$/.test(field.value.replace(/\D/g, ""))
      )
        error = "Укажите номер телефона с кодом города или оператора.";

      field.setAttribute("aria-invalid", String(Boolean(error)));

      if (field === topicInput) topicTrigger.setAttribute("aria-invalid", String(Boolean(error)));

      const message = contactForm.querySelector('[id="error-' + field.name + '"]');

      if (message) message.textContent = error;

      return !error;
    }

    fields.forEach((field) => {
      field.addEventListener("blur", () => validate(field));

      // Обновляет состояние компонента при вводе значения.
      field.addEventListener("input", () => {
        if (field.getAttribute("aria-invalid") === "true") validate(field);
      });
    });

    const status = contactForm.querySelector(".contact-form__status");
    const retry = contactForm.querySelector(".js-contact-form-retry");
    const fieldsPanel = contactForm.querySelector(".contact-form__fields");
    const actions = contactForm.querySelector(".contact-form__actions");
    const submit = contactForm.querySelector('[type="submit"]');
    const submitLabel = submit.textContent;
    const topicLabel = topicTrigger.querySelector(".js-contact-form-topic-label");
    const topicPlaceholder = topicLabel.textContent;

    let submitTimer;

    // Возвращает форму после демонстрации, сохраняя значения в текущей вкладке.
    function restore() {
      clearTimeout(submitTimer);
      closeTopic();
      fields.forEach((field) => {
        field.disabled = false;
      });
      topicTrigger.disabled = false;
      submit.disabled = false;
      submit.textContent = submitLabel;
      contactForm.removeAttribute("aria-busy");
      contactForm.classList.remove("contact-form--result", "contact-form--sending");
      fieldsPanel.hidden = false;
      actions.hidden = false;
      status.hidden = true;
      status.textContent = "";

      if (retry) retry.hidden = true;
    }

    // Показывает явно обозначенный результат без сетевой отправки данных.
    function showResult(failed) {
      restore();
      contactForm.classList.add("contact-form--result");
      fieldsPanel.hidden = true;
      actions.hidden = true;
      status.textContent = failed
        ? "Демонстрация ошибки отправки. Данные не отправлялись. Вернитесь к форме и повторите проверку."
        : "Демонстрация: поля заполнены корректно. Заявка не отправлена. Для обращения напишите на fdp@narfu.ru.";
      status.hidden = false;

      if (retry) retry.hidden = false;
    }

    // Имитирует ожидание для проверки оформления отправляемой формы.
    function showSending() {
      restore();
      fields.forEach((field) => {
        field.disabled = true;
      });
      topicTrigger.disabled = true;
      submit.disabled = true;
      submit.textContent = "Демонстрация отправки…";
      contactForm.setAttribute("aria-busy", "true");
      contactForm.classList.add("contact-form--sending");
    }

    // Заполняет форму вымышленными данными только для просмотра состояния.
    function fillExample() {
      const values = {
        surname: "Иванова",
        name: "Анна",
        patronymic: "Ивановна",
        phone: "+7 900 000-00-00",
        email: "example@example.com",
        message: "Какие документы нужны для поступления?",
      };

      fields.forEach((field) => {
        if (field.type === "checkbox") field.checked = true;
        else if (Object.hasOwn(values, field.name)) field.value = values[field.name];
      });
      selectTopic(0);
    }

    // Переключает состояния из меню; персональные данные не сохраняются.
    contactForm.addEventListener("programs:demo-form", (event) => {
      const state = event.detail?.state;
      restore();
      contactForm.reset();
      topicInput.value = "";
      topicLabel.textContent = topicPlaceholder;
      topicTrigger.classList.remove("is-filled");
      topicTrigger.removeAttribute("aria-invalid");
      topicOptions.forEach((option) => option.setAttribute("aria-selected", "false"));
      fields.forEach((field) => {
        field.removeAttribute("aria-invalid");
        const error = contactForm.querySelector('[id="error-' + field.name + '"]');

        if (error) error.textContent = "";
      });

      if (["filled", "sending", "success", "error", "retry"].includes(state)) fillExample();
      if (state === "open") openTopic();
      if (state === "invalid") fields.forEach(validate);
      if (state === "sending") showSending();
      if (state === "success" || state === "error") showResult(state === "error");
      if (state === "retry") topicTrigger.focus({ preventScroll: true });
    });

    // Повторно открывает заполненную форму после результата демонстрации.
    retry?.addEventListener("click", () => {
      restore();
      topicTrigger.focus();
    });

    // Обрабатывает отправку формы без стандартного перехода страницы.
    contactForm.addEventListener("submit", (event) => {
      event.preventDefault();

      const invalid = fields.filter((field) => !validate(field));

      if (invalid.length) {
        (invalid[0] === topicInput ? topicTrigger : invalid[0]).focus();
        return;
      }

      showSending();
      submitTimer = setTimeout(() => showResult(false), 500);
    });
  }
})();
