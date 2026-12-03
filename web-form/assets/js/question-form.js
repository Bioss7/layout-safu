// Адаптация формы events: валидация и отправка остаются локальной демонстрацией.
(() => {
  // Инициализирует единственную форму, сохраняя изоляцию от общей оболочки.
  function initQuestionForm() {
    const root = document.querySelector(".js-contact-form");

    if (!root || root.dataset.initialized) return;

    root.dataset.initialized = "true";

    const form = root.querySelector(".js-question-form");
    const fields = [...form.querySelectorAll(".js-field-input")];
    const radios = [...form.querySelectorAll('[name="course"]')];
    const upload = form.querySelector(".js-file-upload");
    const submit = form.querySelector(".js-submit");
    const submitLabel = form.querySelector(".js-submit-label");
    const status = form.querySelector(".js-form-status");
    const result = root.querySelector(".js-form-result");
    const again = root.querySelector(".js-form-again");
    const challenge = form.querySelector(".js-captcha-challenge");

    let pending = false;
    let sendTimer;
    let captchaCode = "7K4M2";
    let failed = false;

    // Возвращает видимый элемент для фокуса и доступного состояния скрытого select.
    function visibleField(field) {
      if (field.type === "hidden")
        return field.closest(".js-topic").querySelector(".js-topic-trigger");

      return field;
    }

    // Показывает ошибку рядом с полем и связывает её с видимым контролом.
    function setError(field, message) {
      const error = form.querySelector(`#error-${field.name}`);

      error.textContent = message;
      field.setAttribute("aria-invalid", String(Boolean(message)));
      visibleField(field).setAttribute("aria-invalid", String(Boolean(message)));
      field.closest(".js-field").classList.toggle("form-field--invalid", Boolean(message));
    }

    // Проверяет обязательность, формат и демонстрационный код.
    function validate(field) {
      const value = field.value.trim();
      const required = field.required || field.dataset.required === "true";

      let message = "";

      if (required && (field.type === "checkbox" ? !field.checked : !value)) {
        message =
          field.type === "checkbox"
            ? "Необходимо согласие на обработку данных"
            : "Заполните обязательное поле";
      } else if (field.type === "email" && field.validity.typeMismatch) {
        message = "Укажите корректную электронную почту";
      } else if (field.type === "tel" && value) {
        const digits = value.replace(/\D/g, "").length;

        if (digits < 10 || digits > 15) message = "Укажите корректный телефон";
      } else if (
        field.name === "captcha" &&
        value.toUpperCase().replace(/\s/g, "") !== captchaCode
      ) {
        message = "Неверный код с картинки";
      }

      setError(field, message);
      return !message;
    }

    // Обрабатывает обязательную радиогруппу как одно поле.
    function validateCourse() {
      const valid = radios.some((radio) => radio.checked);

      form.querySelector("#error-course").textContent = valid ? "" : "Выберите номер курса";
      radios.forEach((radio) => radio.setAttribute("aria-invalid", String(!valid)));
      return valid;
    }

    // Проверяет всю форму и переводит фокус на первую ошибку.
    function validateAll() {
      const invalid = fields.filter((field) => !validate(field));
      const courseValid = validateCourse();

      if (invalid.length) visibleField(invalid[0]).focus();
      else if (!courseValid) radios[0].focus();

      return invalid.length === 0 && courseValid;
    }

    // Синхронизирует кнопки очистки с фактическим значением полей.
    function updateClear(field) {
      const clear = field.closest(".js-field").querySelector(".js-field-clear");

      if (clear) clear.hidden = !field.value || pending;
    }

    fields.forEach((field) => {
      // Перепроверяет изменённое поле, если ошибка уже была показана.
      ["input", "change"].forEach((eventName) =>
        field.addEventListener(eventName, () => {
          updateClear(field);

          if (field.getAttribute("aria-invalid") === "true") validate(field);
        }),
      );

      // Показывает ошибку после выхода из заполненного либо обязательного поля.
      field.addEventListener("blur", () => {
        if (field.value || field.required) validate(field);
      });
    });

    // Очищает связанное поле и возвращает фокус.
    form.querySelectorAll(".js-field-clear").forEach((button) => {
      button.addEventListener("click", () => {
        const field = button.closest(".js-field").querySelector(".js-field-input");

        field.value = "";
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.focus();
      });
    });

    // Снимает ошибку радиогруппы после выбора курса.
    radios.forEach((radio) => radio.addEventListener("change", validateCourse));

    // Заменяет демонстрационный код, не обращаясь к сервисам CAPTCHA.
    form.querySelector(".js-captcha-refresh").addEventListener("click", () => {
      const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

      captchaCode = Array.from(
        { length: 5 },
        () => alphabet[Math.floor(Math.random() * alphabet.length)],
      ).join("");
      challenge.textContent = [...captchaCode].join(" ");
      challenge.setAttribute("aria-label", `Демонстрационный код: ${challenge.textContent}`);
      form.elements.captcha.value = "";
      setError(form.elements.captcha, "");
      updateClear(form.elements.captcha);
      form.elements.captcha.focus();
    });

    // Блокирует форму на время отправки и закрывает раскрытые списки.
    function busy(value) {
      pending = value;
      form.setAttribute("aria-busy", String(value));
      root.classList.toggle("contact-form--pending", value);
      form.querySelectorAll("input, textarea, button").forEach((control) => {
        control.disabled = value;
      });
      form.querySelectorAll(".js-topic-trigger[aria-expanded='true']").forEach((trigger) => {
        trigger.setAttribute("aria-expanded", "false");
        trigger.removeAttribute("aria-activedescendant");
        trigger.closest(".js-topic").querySelector(".js-topic-list").hidden = true;
      });
      upload.dispatchEvent(new CustomEvent("web-form:upload-lock", { detail: { locked: value } }));
      submitLabel.textContent = value ? "Отправляем" : "Отправить заявку";
      fields.forEach(updateClear);
      status.hidden = !value;
      status.textContent = value ? "Демонстрационная отправка. Данные и файлы не передаются." : "";
    }

    // Возвращает форму после результата или отменяет незавершённую демонстрацию.
    function restore() {
      clearTimeout(sendTimer);
      busy(false);
      form.hidden = false;
      result.hidden = true;
      failed = false;
    }

    // Показывает результат демонстрации, сохраняя введённые значения для повтора.
    function showResult(error) {
      busy(false);
      failed = error;
      form.hidden = true;
      result.hidden = false;
      root.querySelector(".js-result-title").textContent = error
        ? "Не удалось отправить заявку"
        : "Заявка отправлена";
      root.querySelector(".js-result-text").textContent = error
        ? "Попробуйте ещё раз. Введённые данные сохранены в форме до закрытия страницы."
        : "Спасибо за обращение! Это пример успешной отправки формы.";
      again.textContent = error ? "Повторить отправку" : "Заполнить ещё раз";
      result.focus();
    }

    // Имитирует ожидание ответа без сетевого запроса и сохранения данных.
    function send() {
      if (pending) return;

      busy(true);
      sendTimer = setTimeout(() => {
        const error =
          new URLSearchParams(location.search).get("form-demo") === "error" &&
          !root.dataset.retried;

        showResult(error);
      }, 1200);
    }

    // Проверяет поля и состояние файлов перед локальной демонстрацией отправки.
    form.addEventListener("submit", (event) => {
      event.preventDefault();

      if (pending || !validateAll()) return;

      if (upload.dataset.pending === "true" || upload.dataset.invalid === "true") {
        status.hidden = false;
        status.textContent =
          upload.dataset.pending === "true"
            ? "Дождитесь завершения прикрепления файлов."
            : "Удалите или замените файлы с ошибками.";
        upload.querySelector(".js-file-choose").focus();
        return;
      }

      send();
    });

    // Повторяет отправку после ошибки или очищает форму после успеха.
    again.addEventListener("click", () => {
      const retry = failed;

      restore();

      if (retry) {
        root.dataset.retried = "true";
        send();
      } else {
        reset();
        form.elements.name.focus();
      }
    });

    // Возвращает исходный код, ошибки и значения всех компонентов.
    function reset() {
      restore();
      form.reset();
      captchaCode = "7K4M2";
      challenge.textContent = "7 K 4 M 2";
      challenge.setAttribute("aria-label", "Демонстрационный код: 7 K 4 M 2");
      delete root.dataset.retried;
      fields.forEach((field) => {
        setError(field, "");
        updateClear(field);
      });
      form.querySelector("#error-course").textContent = "";
      radios.forEach((radio) => radio.removeAttribute("aria-invalid"));
    }

    // Заполняет только демонстрационными данными и выбирает реальные пункты списков.
    function fill() {
      const values = {
        name: "Анна",
        surname: "Иванова",
        email: "anna@example.com",
        phone: "+7 (999) 123-45-67",
        question: "Хочу узнать о поступлении в университет.",
        captcha: captchaCode,
      };

      Object.entries(values).forEach(([name, value]) => {
        form.elements[name].value = value;
      });
      form
        .querySelectorAll(".js-topic")
        .forEach((select) => select.querySelector(".js-topic-option").click());
      radios[0].checked = true;
      form.elements.consent.checked = true;
      fields.forEach(updateClear);
    }

    root.addEventListener("web-form:restore", restore);

    // Позволяет проверить состояния, не передавая персональных данных.
    root.addEventListener("web-form:demo-form", (event) => {
      const state = event.detail.state;

      reset();

      if (["filled", "pending", "success", "error", "retry"].includes(state)) fill();

      if (state === "select") form.querySelector(".js-topic-trigger").click();
      else if (state === "invalid") validateAll();
      else if (state === "pending") busy(true);
      else if (state === "success") showResult(false);
      else if (state === "error") showResult(true);
      else if (state === "retry") {
        root.dataset.retried = "true";
        send();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initQuestionForm, { once: true });
})();
