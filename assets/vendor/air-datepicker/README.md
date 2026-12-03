# Air Datepicker 3.6.0

Локальная неизменённая поставка библиотеки для `publications/`.

- JavaScript: https://cdn.jsdelivr.net/npm/air-datepicker@3.6.0/air-datepicker.js
- CSS: https://cdn.jsdelivr.net/npm/air-datepicker@3.6.0/air-datepicker.css
- Лицензия MIT: https://github.com/t1m0n/air-datepicker/blob/v3/LICENSE.md
- API и настройки: https://air-datepicker.com/docs и https://air-datepicker.com/methods
- Получено: 2026-12-03.

CSS включён через `@use` в страничный `calendar.scss` перед адаптацией оформления.
Скрипт подключается локальным `script defer` перед `calendar.js`; CDN в браузере не используется.

`chevron.svg` — отдельный ресурс макета Figma `ZelHmIqd7hrPpHS5sGLgzA`,
компонент навигации `1934:2557` (дочерняя иконка `1934:2558`),
полученный вместе с контекстом `1934:2819`. Он не входит в поставку Air Datepicker.
