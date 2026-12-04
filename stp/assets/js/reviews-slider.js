// Адаптация слайдера отзывов главной: шесть страниц повторяющихся предприятий.
(() => {
  // Подключает независимые экземпляры и сохраняет читаемую сетку без Swiper.
  function initCompanySliders() {
    document.querySelectorAll(".js-reviews").forEach((root) => {
      if (root.dataset.initialized) return;

      const viewport = root.querySelector("[data-reviews-viewport]");
      const cards = [...root.querySelectorAll(".stp-company")];
      const pagination = root.querySelector(".pagination");
      const pages = root.querySelector(".js-reviews-pages");
      const previous = root.querySelector(".js-reviews-prev");
      const next = root.querySelector(".js-reviews-next");

      if (!viewport || !cards.length || !pagination || !pages || !previous || !next) return;

      if (typeof Swiper === "undefined") {
        console.warn("Предприятия: Swiper недоступен, сохранена статическая сетка.");
        return;
      }

      root.dataset.initialized = "true";

      const compact = window.matchMedia("(max-width: 1200px)");
      const tablet = window.matchMedia("(max-width: 992px)");
      const mobile = window.matchMedia("(max-width: 576px)");
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const pageCount = 6;
      let swiper;

      // Синхронизирует номер страницы и доступность стрелок без переноса фокуса.
      function updatePagination(index) {
        pages.querySelectorAll(".pagination__button").forEach((button, i) => {
          if (i === index) button.setAttribute("aria-current", "page");
          else button.removeAttribute("aria-current");
        });
        previous.disabled = index === 0;
        next.disabled = index === pageCount - 1;
      }

      // Пересобирает группы на принятых брейкпоинтах, сохраняя текущую страницу.
      function regroup() {
        const index = swiper?.activeIndex || 0;
        const groupSize = mobile.matches ? 1 : tablet.matches ? 2 : compact.matches ? 3 : 4;

        swiper?.destroy(true, true);
        viewport.replaceChildren();

        for (let page = 0; page < pageCount; page += 1) {
          const slide = document.createElement("div");
          slide.className = "reviews-slider__slide swiper-slide";
          const group = document.createElement("div");
          group.className = "reviews-slider__group stp-companies__cards";

          // Недостающие карточки повторяются по прямому указанию пользователя.
          for (let item = 0; item < groupSize; item += 1) {
            group.append(cards[(page * groupSize + item) % cards.length].cloneNode(true));
          }

          slide.append(group);
          viewport.append(slide);
        }

        root.classList.add("reviews-slider--ready");
        pagination.hidden = false;
        swiper = new Swiper(root, {
          slidesPerView: 1,
          spaceBetween: 24,
          speed: reducedMotion.matches ? 0 : 300,
          initialSlide: index,
          loop: false,
          allowTouchMove: true,
          a11y: { enabled: true, slideLabelMessage: "Страница {{index}} из {{slidesLength}}" },
          on: {
            slideChange(instance) {
              updatePagination(instance.activeIndex);
            },
          },
        });
        updatePagination(index);
      }

      for (let i = 0; i < pageCount; i += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "pagination__button pagination__button--companies";
        button.textContent = String(i + 1).padStart(2, "0");
        button.setAttribute("aria-label", `Страница предприятий ${i + 1}`);
        button.addEventListener("click", () => swiper.slideTo(i));
        pages.append(button);
      }

      previous.addEventListener("click", () => swiper.slidePrev());
      next.addEventListener("click", () => swiper.slideNext());
      [compact, tablet, mobile].forEach((query) => query.addEventListener("change", regroup));
      reducedMotion.addEventListener("change", () => {
        swiper.params.speed = reducedMotion.matches ? 0 : 300;
      });
      regroup();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCompanySliders, { once: true });
  } else {
    initCompanySliders();
  }
})();
