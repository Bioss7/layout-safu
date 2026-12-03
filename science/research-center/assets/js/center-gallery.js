// Инициализирует галерею фотографий после загрузки разметки.
document.addEventListener("DOMContentLoaded", () => {
  const root = document.querySelector(".reviews-slider--gallery");

  if (!root || typeof Swiper === "undefined") return;

  const viewport = root.querySelector("[data-reviews-viewport]");
  const controls = root.querySelector(".reviews-slider__controls");
  const count = root.closest(".center-gallery").querySelector(".js-center-gallery-count");
  const cards = [...viewport.querySelectorAll(".center-gallery__slide")];

  if (cards.length < 2) return;

  const dotsList = root.querySelector(".slider-dots");
  const prevBtn = root.querySelector(".reviews-slider__arrow--prev");
  const nextBtn = root.querySelector(".reviews-slider__arrow--next");
  const compact = matchMedia("(max-width: 1200px)");
  const tablet = matchMedia("(max-width: 992px)");
  const mobile = matchMedia("(max-width: 576px)");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let swiper;
  let sliderWidth = root.clientWidth;

  // Определяет число видимых фотографий для текущего адаптива.
  function slidesPerView() {
    const visible = mobile.matches ? 1 : tablet.matches ? 2 : compact.matches ? 3 : 4;

    return Math.min(visible, cards.length - 1);
  }

  const dots = cards.map((_, index) => {
    const item = document.createElement("li");
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "slider-dots__dot";
    dot.setAttribute("aria-controls", viewport.id);
    dot.setAttribute("aria-label", `Фотография ${index + 1}`);

    dot.addEventListener("click", () => swiper.slideToLoop(index));

    item.append(dot);
    dotsList.append(item);
    return dot;
  });

  // Обновляет счётчик фотографий и активный индикатор галереи.
  function updateSelection(photo) {
    count.textContent = `${photo + 1} / ${cards.length}`;

    dots.forEach((dot, index) => {
      const selected = index === photo;

      dot.classList.toggle("slider-dots__dot--active", selected);

      if (selected) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
  }

  // Пересоздаёт слайдер галереи с текущим числом видимых фотографий.
  function initSlider(photo) {
    swiper?.destroy(true, true);

    const visible = slidesPerView();

    swiper = new Swiper(root, {
      slidesPerView: visible,
      slidesPerGroup: 1,
      spaceBetween: 16,
      speed: reducedMotion.matches ? 0 : 600,
      loop: true,
      // С запасом слайдов переход по точке работает и при четырёх видимых фото.
      loopAdditionalSlides: cards.length - visible >= 2 ? 1 : 0,
      resizeObserver: false,
      updateOnWindowResize: false,
      allowTouchMove: true,
      keyboard: { enabled: true, onlyInViewport: true },
      a11y: { enabled: true },
      on: {
        // Синхронизирует выбранную фотографию с текущим слайдом.
        realIndexChange(sw) {
          updateSelection(sw.realIndex);
        },
      },
    });
    updateSelection(swiper.realIndex);

    if (photo !== swiper.realIndex) swiper.slideToLoop(photo, 0);
  }

  prevBtn.addEventListener("click", () => swiper.slidePrev());

  nextBtn.addEventListener("click", () => swiper.slideNext());

  initSlider(0);
  controls.hidden = false;
  new ResizeObserver(() => {
    const width = root.clientWidth;

    if (width === sliderWidth) return;

    sliderWidth = width;

    const photo = swiper.realIndex;

    if (slidesPerView() !== swiper.params.slidesPerView) {
      initSlider(photo);
      return;
    }

    swiper.update();

    if (swiper.realIndex !== photo) swiper.slideToLoop(photo, 0);
  }).observe(root);
});
