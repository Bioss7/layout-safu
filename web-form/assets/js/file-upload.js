// Прикрепление файлов работает только в памяти страницы, без чтения содержимого и сети.
(() => {
  // Подключает выбор, перетаскивание и демонстрационные состояния загрузчика.
  function initFileUpload() {
    const root = document.querySelector(".js-file-upload");

    if (!root || root.dataset.initialized) return;

    root.dataset.initialized = "true";

    const form = root.closest("form");
    const input = root.querySelector(".js-file-input");
    const choose = root.querySelector(".js-file-choose");
    const chooseLabel = root.querySelector(".js-file-choose-label");
    const zone = root.querySelector(".js-file-dropzone");
    const lead = root.querySelector(".js-file-lead");
    const list = root.querySelector(".js-file-list");
    const hint = root.querySelector(".js-file-hint");
    const template = root.querySelector(".js-file-template");
    const maxSize = 10 * 1024 * 1024;
    const defaultHint = hint.textContent;

    let records = [];
    let nextId = 0;
    let locked = false;
    let demoDisabled = false;
    let dragDepth = 0;

    // Возвращает подпись размера без чтения содержимого файла.
    function sizeLabel(size) {
      return (size / (1024 * 1024)).toLocaleString("ru", { maximumFractionDigits: 1 });
    }

    // Синхронизирует блокировки, ошибки и состояние для родительской формы.
    function render() {
      const error = records.find((record) => record.error);
      const disabled = locked || demoDisabled;
      const focusedFile = list.contains(document.activeElement)
        ? document.activeElement.dataset.fileId
        : null;

      root.classList.toggle("file-upload--error", Boolean(error));
      root.classList.toggle("file-upload--disabled", disabled);
      input.disabled = disabled;
      choose.disabled = disabled;
      chooseLabel.textContent = error ? "Выбрать другой" : "Выбрать файлы";
      hint.textContent = error ? error.error : defaultHint;
      root.dataset.invalid = String(Boolean(error));
      root.dataset.pending = String(records.some((record) => record.state === "uploading"));
      root.setAttribute("aria-busy", root.dataset.pending);
      zone.setAttribute("aria-disabled", String(disabled));
      list.replaceChildren();

      records.forEach((record) => {
        const row = template.content.firstElementChild.cloneNode(true);
        const meta = row.querySelector(".js-file-meta");
        const remove = row.querySelector(".js-file-remove");
        const progress = row.querySelector(".js-file-progress");
        const bar = row.querySelector(".js-file-bar");
        const attached = record.state === "attached";

        row.dataset.fileId = record.id;
        row.classList.toggle("file-upload__file--error", Boolean(record.error));
        row.classList.toggle("file-upload__file--attached", attached);
        row.querySelector(".js-file-name").textContent = record.name;
        row.querySelector(".js-file-check").hidden = !attached;
        meta.textContent =
          record.state === "uploading"
            ? `Загрузка · ${record.progress}%`
            : `${record.extension.toUpperCase()} · ${sizeLabel(record.size)} МБ${attached ? " · Прикреплён" : ""}`;
        remove.dataset.fileId = record.id;
        remove.setAttribute("aria-label", `Удалить файл «${record.name}»`);
        remove.disabled = disabled;
        progress.hidden = record.state !== "uploading";
        progress.setAttribute("aria-valuenow", record.progress);
        bar.style.width = `${record.progress}%`;
        list.append(row);
      });

      // Обновление прогресса не должно терять клавиатурный фокус кнопки удаления.
      if (focusedFile && !disabled) {
        list
          .querySelector(`[data-file-id="${focusedFile}"] .js-file-remove`)
          ?.focus({ preventScroll: true });
      }

      root.dispatchEvent(new CustomEvent("web-form:upload-change", { bubbles: true }));
    }

    // Сбрасывает подсветку после выхода из зоны, отпускания или блокировки.
    function clearDrag() {
      dragDepth = 0;
      root.classList.remove("file-upload--dragover");
      lead.textContent = "Перетащите файлы сюда";
    }

    // Удаляет все записи и отменяет их незавершённые таймеры.
    function reset() {
      records.forEach((record) => clearInterval(record.timer));
      records = [];
      demoDisabled = false;
      root.classList.remove("file-upload--hover");
      input.value = "";
      clearDrag();
      render();
    }

    // Показывает имитацию прогресса; удалённая запись больше не обновляет интерфейс.
    function simulate(record) {
      record.timer = setInterval(() => {
        record.progress = Math.min(100, record.progress + 16);

        if (record.progress === 100) {
          record.state = "attached";
          clearInterval(record.timer);
        }

        render();
      }, 180);
    }

    // Проверяет выбранные файлы и добавляет валидные записи к уже прикреплённым.
    function addFiles(files) {
      if (locked || demoDisabled) return;

      records = records.filter((record) => !record.error);
      root.classList.remove("file-upload--hover");
      clearDrag();

      Array.from(files).forEach((file) => {
        const extension = file.name.split(".").pop().toLowerCase();
        const record = {
          id: String(++nextId),
          name: file.name,
          size: file.size,
          extension,
          state: "uploading",
          progress: 0,
          error: "",
        };
        const accepted = records.filter((item) => !item.error).length;

        if (!["pdf", "jpg", "jpeg", "png"].includes(extension)) {
          record.error = "Этот формат не поддерживается. Выберите PDF, JPG или PNG.";
        } else if (file.size > maxSize) {
          record.error = `Файл весит ${sizeLabel(file.size)} МБ. Допустимый размер — до 10 МБ на файл.`;
        } else if (accepted >= 5) {
          record.error = "Можно прикрепить не более 5 файлов. Удалите лишние файлы.";
        }

        if (record.error) record.state = "error";
        else simulate(record);

        records.push(record);
      });

      input.value = "";
      render();
    }

    // Открывает нативный выбор файлов только по действию пользователя.
    choose.addEventListener("click", () => input.click());

    // Обрабатывает повторный выбор, включая ранее удалённый файл.
    input.addEventListener("change", () => addFiles(input.files));

    // Удаляет файл и отменяет его загрузку, сохраняя фокус на соседнем действии.
    list.addEventListener("click", (event) => {
      const button = event.target.closest(".js-file-remove");

      if (!button || locked || demoDisabled) return;

      const record = records.find((item) => item.id === button.dataset.fileId);

      if (!record) return;

      const index = records.indexOf(record);

      clearInterval(record.timer);
      records.splice(index, 1);
      render();
      const remaining = list.querySelectorAll(".js-file-remove");
      (remaining[Math.min(index, remaining.length - 1)] || choose).focus();
    });

    // Счётчик вложенных входов предотвращает мерцание при движении над детьми зоны.
    zone.addEventListener("dragenter", (event) => {
      if (!Array.from(event.dataTransfer.types).includes("Files")) return;

      event.preventDefault();

      if (locked || demoDisabled) return;

      dragDepth += 1;
      root.classList.add("file-upload--dragover");
      lead.textContent = "Отпустите файлы здесь";
    });

    // Разрешает только локальное прикрепление, без открытия файла браузером.
    zone.addEventListener("dragover", (event) => {
      if (!Array.from(event.dataTransfer.types).includes("Files")) return;

      event.preventDefault();
      event.dataTransfer.dropEffect = locked || demoDisabled ? "none" : "copy";
    });

    // Убирает подсветку после выхода из всей зоны.
    zone.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);

      if (!dragDepth) clearDrag();
    });

    // Принимает перетащенные файлы через ту же проверку, что и нативный выбор.
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      clearDrag();
      addFiles(event.dataTransfer.files);
    });

    zone.addEventListener("dragend", clearDrag);
    zone.addEventListener("pointercancel", clearDrag);
    window.addEventListener("blur", clearDrag);
    form.addEventListener("reset", reset);

    // Блокирует все действия с файлами на время демонстрационной отправки.
    root.addEventListener("web-form:upload-lock", (event) => {
      locked = event.detail.locked;
      clearDrag();
      render();
    });

    // Воспроизводит эталонные примеры без выбора реальных файлов и без таймеров.
    root.addEventListener("web-form:upload-demo", (event) => {
      reset();
      const state = event.detail.state;

      demoDisabled = state === "disabled";
      root.classList.toggle("file-upload--hover", state === "hover");

      if (state === "dragover") {
        root.classList.add("file-upload--dragover");
        lead.textContent = "Отпустите файлы здесь";
      }

      if (["uploading", "attached", "error", "limit"].includes(state)) {
        const record = {
          id: String(++nextId),
          name: "document.pdf",
          extension: "pdf",
          size: 2.4 * 1024 * 1024,
          progress: 64,
          state,
          error: "",
        };

        if (state === "error") {
          record.name = "document.exe";
          record.extension = "exe";
          record.size = 1.2 * 1024 * 1024;
          record.error = "Этот формат не поддерживается. Выберите PDF, JPG или PNG.";
        } else if (state === "limit") {
          record.size = 14 * 1024 * 1024;
          record.error = "Файл весит 14 МБ. Допустимый размер — до 10 МБ на файл.";
        }

        records.push(record);
      }

      render();
    });

    render();
  }

  document.addEventListener("DOMContentLoaded", initFileUpload, { once: true });
})();
