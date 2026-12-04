# Открытые замечания к состояниям

Сгенерировано из `ui/data/remarks.json` командой `pnpm remarks:md`. Этот Markdown не редактируется вручную. Номера строк вычисляются по селекторам в исходниках.

- Замечание — блок «Наши партнеры», элемент .partner-network: Отдельные наборы логотипов трех дополнительных вкладок не предоставлены; По согласованию во всех четырех вкладках повторяется набор из макета. [partners/assets/scss/blocks/partner-network.scss:3](assets/scss/blocks/partner-network.scss#L3)
- Замечание — блок «Стать партнёром: стеклянный фон», элемент .partner-cta: В узлах 57:767 и 57:933 используется Figma GLASS (refraction 0.8, depth 20, dispersion 0.5). Браузерная композиция передаёт заливку и размытие, но не воспроизводит преломление Figma; рисунок мягких бликов отличается от эталона. Измерения геометрии CTA подтверждены отдельно. Сравнения: screenshots/partners/cta-comparison-1920.png и cta-comparison-390.png.; фон собран из актуальной карты, заливки 40%, размытия 25 px и исходных свечений; текст и ссылки остаются HTML. [partners/assets/scss/blocks/partner-cta.scss:4](assets/scss/blocks/partner-cta.scss#L4)
