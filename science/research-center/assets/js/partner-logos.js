// Инициализирует ряды логотипов партнёров после загрузки разметки.
document.addEventListener(
  "DOMContentLoaded",
  () => {
    document.querySelectorAll(".js-partner-logos").forEach((root) => {
      if (root.dataset.logosInitialized) return;

      root.dataset.logosInitialized = "true";

      const tracks = [...root.querySelectorAll(".js-partner-track")];

      // Обновляет длину и копии рядов логотипов для непрерывного движения.
      const updateTracks = () => {
        const leading = parseFloat(getComputedStyle(root).getPropertyValue("--logo-leading"));

        tracks.forEach((track) => {
          const group = track.querySelector(".js-partner-group");
          const row = track.closest(".partner-logos__row");

          if (!group || !row) return;

          const width = group.getBoundingClientRect().width;

          if (!width) return;

          // Начинаем у конца исходного ряда, чтобы следующий набор оказался на линии контейнера.
          const offset = leading - width;
          const copies = Math.max(1, Math.ceil((row.clientWidth - offset) / width));

          while (track.children.length > copies + 1) track.lastElementChild.remove();

          while (track.children.length < copies + 1) {
            const copy = group.cloneNode(true);

            copy.classList.remove("js-partner-group");
            copy.setAttribute("aria-hidden", "true");
            copy.inert = true;
            track.append(copy);
          }

          track.parentElement.style.setProperty("--logo-offset", `${offset}px`);
          track.style.setProperty("--logo-distance", `${width}px`);
          track.style.setProperty("--logo-duration", `${width / 40}s`);
        });

        root.classList.add("partner-logos--animated");
      };

      const observer = new ResizeObserver(updateTracks);

      root.querySelectorAll(".partner-logos__row, .js-partner-group").forEach((item) => {
        observer.observe(item);
      });

      updateTracks();
    });
  },
  { once: true },
);
