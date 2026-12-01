import { readFileSync } from "node:fs";

const imageRoot = "/science/research-center/assets/img/";
const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const image = (file, attributes = "", description = "") =>
  `<img src="${imageRoot}${escapeHtml(file)}" alt="${escapeHtml(description)}" ${attributes} />`;
const heading = (id, title, icon = "common/heading.svg") =>
  `<h2 class="center-heading" id="${id}">${image(icon)}${title}</h2>`;

const buttonIcon = '<span class="button-accent__icon" aria-hidden="true"></span>';
const detailsLink = (text, className = "center-text-link") =>
  `<a class="${className} button-accent" href="#">${text} ${buttonIcon}</a>`;
const sectionHeading = (id, title, more) => `
  <div class="center-section-heading">
    ${heading(id, title)}
    ${detailsLink(more, "center-text-link center-text-link--section")}
  </div>`;
const renderPagination = (id, label, pageCount) => `
  <nav class="pagination pagination--catalog js-pagination" aria-label="${label}" hidden>
    <button type="button" class="pagination__arrow pagination__arrow--prev js-page-prev" aria-label="Предыдущая страница" aria-controls="${id}" disabled></button>
    <div class="pagination__pages">${Array.from({ length: pageCount }, (_, index) => {
      const number = index + 1;
      return `<button type="button" class="pagination__button js-page" aria-label="Страница ${number}" aria-controls="${id}"${index === 0 ? ' aria-current="page"' : ""}>${String(number).padStart(2, "0")}</button>`;
    }).join("")}</div>
    <button type="button" class="pagination__arrow js-page-next" aria-label="Следующая страница" aria-controls="${id}"></button>
    <span class="pagination__status js-pagination-status" role="status" aria-atomic="true"></span>
  </nav>`;

function renderCatalogCards(cards, label, linkLabel) {
  return cards
    .map(
      ([title, description, price]) => `
      <article class="center-catalog-card">
        <span class="center-tag center-tag--white">${label}</span>
        <h3 class="center-catalog-card__title">${escapeHtml(title)}</h3>
        <p class="center-catalog-card__description">${escapeHtml(description)}</p>
        <div class="center-catalog-card__footer">
          ${price ? `<p class="center-catalog-card__price"><span>Стоимость</span><strong>${escapeHtml(price)}</strong></p>` : ""}
          ${detailsLink(linkLabel)}
        </div>
      </article>`,
    )
    .join("");
}

function renderResearchCatalog({
  id,
  section,
  title,
  icon,
  items,
  demoPages,
  pagerLabel,
  linkLabel,
}) {
  const pages = [
    items,
    ...demoPages.map(({ titles, description }) =>
      titles.map((itemTitle, index) => ({
        title: itemTitle,
        description,
        photo: items[index % items.length].photo,
      })),
    ),
  ];
  const pagesId = `${id}-pages`;
  return `
    <section class="section section--center-${section} container js-paginated-catalog" aria-labelledby="${id}">
      ${heading(id, title, icon)}
      <div id="${pagesId}">
        ${pages
          .map(
            (cards, pageIndex) => `
          <div class="center-labs__grid js-page-panel"${pageIndex ? " hidden" : ""}>
            ${cards
              .map(
                ({ title: cardTitle, description, photo }) => `
              <article class="laboratory-card">
                ${image(photo, 'class="laboratory-card__image" width="418" height="234" loading="lazy"')}
                <div class="laboratory-card__content">
                  <span class="center-tag center-tag--white">ЦКП</span>
                  <h3 class="laboratory-card__title">${escapeHtml(cardTitle)}</h3>
                  <p class="laboratory-card__description">${escapeHtml(description)}</p>
                  <a class="laboratory-card__link button-accent" href="#" aria-label="${linkLabel} — ${escapeHtml(cardTitle)}">
                    ${linkLabel} ${buttonIcon}
                  </a>
                </div>
              </article>`,
              )
              .join("")}
          </div>`,
          )
          .join("")}
      </div>
      ${renderPagination(pagesId, pagerLabel, pages.length)}
    </section>`;
}

function renderLaterSections({ projects, publications, gallery, partners, news, contacts }) {
  return `
    <section class="section section--center-projects container" aria-labelledby="center-projects">
      ${sectionHeading("center-projects", "Проекты", "Все проекты")}
      <div class="center-catalog-grid">
        ${renderCatalogCards(projects, "Интерактивная лекция", "О проекте")}
      </div>
    </section>
    <section class="section section--center-publications container" aria-labelledby="center-publications">
      ${sectionHeading("center-publications", "Результаты научной деятельности", "Все публикации")}
      <div class="center-publications">
        ${publications
          .map(
            ([title, authors]) => `
          <article class="publication-card">
            <div>
              <h3 class="publication-card__title">${escapeHtml(title)}</h3>
              <dl class="publication-card__meta">
                <div><dt>Журнал</dt><dd>Scopus</dd></div>
                ${authors.map((author) => `<div><dt>Автор</dt><dd>${escapeHtml(author)}</dd></div>`).join("")}
              </dl>
            </div>
            ${detailsLink("Подробнее", "center-text-link center-text-link--solid button-accent--primary")}
          </article>`,
          )
          .join("")}
      </div>
    </section>
    <section class="section section--center-gallery container center-gallery" aria-labelledby="center-gallery">
      <h2 class="center-gallery__title" id="center-gallery">Фотогалерея <span class="js-center-gallery-count">1 / ${gallery.length}</span></h2>
      <div class="reviews-slider reviews-slider--gallery swiper" data-reviews-slider>
      <ul class="center-gallery__track reviews-slider__viewport swiper-wrapper" id="center-gallery-track" data-reviews-viewport>
        ${Array.from(
          { length: gallery.length },
          () => `
          <li class="center-gallery__slide reviews-slider__slide swiper-slide">
            ${image(gallery.photo, 'width="418" height="418" loading="lazy"', gallery.description)}
          </li>`,
        ).join("")}
      </ul>
      <div class="pagination reviews-slider__controls" role="group" aria-label="Управление фотогалереей" hidden>
        <button type="button" class="pagination__arrow pagination__arrow--prev reviews-slider__arrow--prev" aria-controls="center-gallery-track" aria-label="Предыдущая фотография"></button>
        <ul class="slider-dots" aria-label="Фотографии"></ul>
        <button type="button" class="pagination__arrow reviews-slider__arrow--next" aria-controls="center-gallery-track" aria-label="Следующая фотография"></button>
      </div>
      </div>
    </section>
    <section class="section section--center-partners" aria-labelledby="center-partners">
      <div class="container">${heading("center-partners", "Партнёры")}</div>
      <div class="partner-logos js-partner-logos">
        ${partners
          .map(
            (logos, index) => `
          <div class="partner-logos__row" role="group" tabindex="0" aria-label="Партнёры, ряд ${index + 1}">
            <div class="partner-logos__offset">
              <div class="partner-logos__track js-partner-track${index ? " partner-logos__track--reverse" : ""}">
                <ul class="partner-logos__group js-partner-group">
                  ${logos
                    .map(
                      ([file, name]) => `
                    <li class="partner-logos__card">
                      ${image(`partners/${file}.png`, 'class="partner-logos__image" loading="lazy"', name)}
                    </li>`,
                    )
                    .join("")}
                </ul>
              </div>
            </div>
          </div>`,
          )
          .join("")}
      </div>
    </section>
    <section class="section section--center-news container" aria-labelledby="center-news">
      ${sectionHeading("center-news", "Новости центра", "Все новости")}
      <div class="center-catalog-grid">
        ${news
          .map(
            ([file, tag, theme]) => `
          <a class="life-card" href="#">
            <div class="life-card__media">
              ${image(`news/${file}.png`, 'class="life-card__image" width="418" height="234" loading="lazy"')}
            </div>
            <div class="life-card__content">
              <span class="center-tag life-card__tag life-card__tag--${theme}">${escapeHtml(tag)}</span>
              <h3 class="life-card__title">Экспедиция САФУ продолжает исследования в Арктике</h3>
              <time class="life-card__date" datetime="2026-05-02">${image("news/calendar.svg")} 02.05.2026</time>
            </div>
          </a>`,
          )
          .join("")}
      </div>
    </section>
    <section class="section section--center-contacts center-contact" aria-labelledby="center-contacts">
      <div class="container center-contact__grid">
        <div>
          ${heading("center-contacts", "Заявка и контакты", "stats/heading.svg")}
          <p class="center-contact__intro">${escapeHtml(contacts.intro)}</p>
          <a class="center-text-link center-text-link--light button-accent button-accent--secondary" href="#">Оставить заявку</a>
        </div>
        <address class="center-contact__card">
          <h3>${escapeHtml(contacts.name)}</h3>
          <dl>
            <div><dt>Адрес центра</dt><dd>${escapeHtml(contacts.address)}</dd></div>
            <div><dt>Время работы</dt><dd>${escapeHtml(contacts.hours)}</dd></div>
            <div><dt>Телефон</dt><dd><a href="${escapeHtml(contacts.phoneHref)}">${escapeHtml(contacts.phone)}</a></dd></div>
          </dl>
          <p>${escapeHtml(contacts.note)}</p>
        </address>
      </div>
    </section>`;
}

export function renderResearchCenterPreview(showStatistics) {
  const data = JSON.parse(readFileSync(new URL("./assets/arktika.json", import.meta.url), "utf8"));
  const sections = JSON.parse(
    readFileSync(new URL("./assets/arktika-sections.json", import.meta.url), "utf8"),
  );
  const demo = JSON.parse(
    readFileSync(new URL("./assets/arktika-demo.json", import.meta.url), "utf8"),
  );
  const { title, breadcrumb, subtitle, tags, stats, about, competencies, team, labs, documents } =
    data;

  return `
    <main class="research-center" id="main">
      <div class="section section--center-intro container">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">
          <ol class="breadcrumbs__list">
            <li class="breadcrumbs__item"><a class="breadcrumbs__link" href="/">Главная</a></li>
            <li class="breadcrumbs__item"><a class="breadcrumbs__link" href="#">Наука</a></li>
            <li class="breadcrumbs__item"><a class="breadcrumbs__link" href="#">Научная инфраструктура</a></li>
            <li class="breadcrumbs__item"><span class="breadcrumbs__current" aria-current="page">${escapeHtml(breadcrumb)}</span></li>
          </ol>
        </nav>
        <section class="center-hero" aria-labelledby="center-title">
          <div class="center-hero__content">
            <ul class="center-hero__tags">${tags.map((tag) => `<li class="center-tag">${escapeHtml(tag)}</li>`).join("")}</ul>
            <div class="center-hero__heading">
              <h1 class="center-hero__title" id="center-title">${escapeHtml(title)}</h1>
              <p class="center-hero__subtitle">${escapeHtml(subtitle)}</p>
            </div>
            <div class="center-hero__actions">
              <a class="center-button center-button--accent button-accent button-accent--primary" href="#"><span class="center-button__label">Заказать услугу</span> ${buttonIcon}</a>
              <a class="center-button button-accent" href="#laboratories"><span class="center-button__label">Лаборатории</span></a>
            </div>
          </div>
          <picture class="center-hero__media">
            <source media="(max-width: 576px)" srcset="${imageRoot}hero/mobile.png" />
            <source media="(max-width: 768px)" srcset="${imageRoot}hero/tablet.png" />
            ${image("hero/hero-alternate.png", 'class="center-hero__image" width="596" height="320" fetchpriority="high"')}
          </picture>
        </section>
      </div>
      ${
        showStatistics && stats.length
          ? `
        <section class="section section--center-stats center-stats" aria-labelledby="center-stats">
          <div class="container">
            ${heading("center-stats", "Центр в цифрах", "stats/heading.svg")}
            <ul class="center-stats__grid">
              ${stats
                .map(
                  ([value, label]) => `
                <li class="stat-card">
                  <strong class="stat-card__value">${escapeHtml(value)}</strong>
                  <span class="stat-card__label">${escapeHtml(label)}</span>
                </li>`,
                )
                .join("")}
            </ul>
          </div>
        </section>`
          : ""
      }
      <section class="section section--center-about container center-about" aria-labelledby="center-about">
        ${heading("center-about", "О центре")}
        <div class="center-about__content">
          <div class="center-about__description">${about.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</div>
          <ul class="center-about__competencies">
            ${competencies.map((item) => `<li class="center-about__competency">${escapeHtml(item)}</li>`).join("")}
          </ul>
        </div>
      </section>
      <section class="section section--center-topics container accordion" aria-label="Направления и задачи центра">
        ${demo.topics
          .map(
            ({ title: topic, paragraphs }, index) => `
          <div class="accordion__item js-accordion">
            <h3 class="accordion__heading">
              <button type="button" class="accordion__trigger js-accordion-trigger" id="center-topic-trigger-${index}" aria-expanded="false" aria-controls="center-topic-${index}">
                ${escapeHtml(topic)} ${image("accordion/plus.svg")}
              </button>
            </h3>
            <div class="accordion__body js-accordion-body" id="center-topic-${index}" role="region" aria-labelledby="center-topic-trigger-${index}" hidden>
              ${paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
            </div>
          </div>`,
          )
          .join("")}
      </section>
      <section class="section section--center-team container center-team" aria-labelledby="center-team">
        ${heading("center-team", escapeHtml(team.title))}
        <div class="center-team__grid">
          ${team.portraits
            .map(
              (portrait) => `
            <article class="researcher-card">
              <div class="researcher-card__profile">
                ${image(`team/${portrait}.png`, 'class="researcher-card__portrait" width="100" height="100" loading="lazy"')}
                <div class="researcher-card__details">
                  <p class="researcher-card__degree">${escapeHtml(team.previewProfile.degree)}</p>
                  <h3 class="researcher-card__name">${escapeHtml(team.previewProfile.name)}</h3>
                  <p class="researcher-card__specialty">${escapeHtml(team.previewProfile.specialty)}</p>
                </div>
              </div>
              <a class="researcher-card__link" href="#">Профиль ученого</a>
            </article>`,
            )
            .join("")}
        </div>
      </section>
      ${renderResearchCatalog({
        id: "laboratories",
        section: "labs",
        title: "Лаборатории центра",
        icon: "labs/heading.svg",
        items: labs.map(({ title, description, image: photo }) => ({
          title,
          description: description.join(" "),
          photo,
        })),
        demoPages: demo.laboratoryPages,
        pagerLabel: "Страницы лабораторий",
        linkLabel: "Подробнее",
      })}
      ${renderResearchCatalog({
        id: "equipment",
        section: "equipment",
        title: "Используемое оборудование",
        items: sections.equipment,
        demoPages: demo.equipmentPages,
        pagerLabel: "Страницы оборудования",
        linkLabel: "Об оборудовании",
      })}
      <section class="section section--center-services container" aria-labelledby="center-services">
        ${sectionHeading("center-services", "Услуги центра", "Все услуги")}
        <p class="center-service-intro">${escapeHtml(sections.serviceIntro)}</p>
        <div class="center-catalog-grid center-catalog-grid--services">
          ${renderCatalogCards(sections.services, "Анализы и испытания", "Об услуге")}
        </div>
      </section>
      <section class="section section--center-documents container" aria-labelledby="center-documents">
        ${heading("center-documents", "Документы")}
        <ul class="center-documents">
          ${documents
            .map(
              (document) => `
            <li>
              <a class="document-link" href="#">
                ${image("documents/file.svg")}
                <span class="document-link__body">
                  <strong class="document-link__title">${escapeHtml(document)}</strong>
                  <span class="document-link__format">PDF · 1,2 МБ</span>
                </span>
                ${image("documents/download.svg")}
              </a>
            </li>`,
            )
            .join("")}
        </ul>
      </section>
      ${renderLaterSections(sections)}
    </main>`;
}
