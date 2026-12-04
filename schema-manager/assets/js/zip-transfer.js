(() => {
    const root = document.querySelector('[data-zip-manager]');
    if (!root) return;

    const list = root.querySelector('[data-zip-jobs]');
    const message = root.querySelector('[data-zip-message]');
    const archive = root.querySelector('[data-zip-archive]');
    const older = root.querySelector('[data-zip-older]');
    const running = new Set();
    const jobs = new Map();
    const cards = new Map();
    const phases = {
        upload: 'Загрузка архива', inspect: 'Проверка описания ZIP', verify: 'Проверка файлов',
        ready: 'Пакет проверен — подтвердите импорт', schema: 'Подготовка структуры',
        write: 'Заполнение инфоблоков', capture: 'Чтение записей', pack: 'Упаковка файлов',
        guard: 'Проверка источника', manifest: 'Завершение архива', done: 'Завершено', cancelled: 'Отменено', cancelling: 'Восстановление после отмены',
    };

    // Все изменяющие запросы передают CSRF-токен текущего администратора.
    async function request(action, values = {}, file) {
        const body = new FormData();
        body.set('sessid', root.dataset.token);
        body.set('action', action);
        Object.entries(values).forEach(([key, value]) => body.set(key, String(value)));
        if (file) body.set('chunk', file, 'chunk.bin');

        const response = await fetch('/schema-manager/zip-api.php', { method: 'POST', body, credentials: 'same-origin' });
        let payload;
        try { payload = await response.json(); }
        catch { throw new Error('Сервер не вернул ответ. Обновите список и продолжите операцию.'); }
        if (!response.ok || !payload.ok) throw new Error(payload.error || 'Запрос не выполнен.');
        return payload.result;
    }

    // Создаёт элементы без вставки серверных строк через innerHTML.
    function element(tag, text, className) {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    // Показывает ошибку и оставляет доступным продолжение операции.
    function showError(error) {
        console.error('schema-manager: ZIP request failed', error.message);
        message.textContent = error.message;
        message.hidden = false;
    }

    // Кнопка блокируется на время запроса и перерисовывается по серверному состоянию.
    function button(container, label, action) {
        const control = element('button', label, 'button');
        control.type = 'button';
        control.addEventListener('click', async () => {
            control.disabled = true;
            try { await action(); }
            catch (error) { showError(error); }
            finally { control.disabled = false; }
        });
        container.append(control);
    }

    // Отображает фактический этап и число завершённых единиц, а не таймерный процент.
    function render(job) {
        jobs.set(job.id, job);
        let card = cards.get(job.id);
        if (!card) {
            card = element('article', undefined, 'card');
            cards.set(job.id, card);
            list.prepend(card);
        }
        card.replaceChildren();
        card.append(element('h3', `${job.kind === 'export' ? 'Экспорт' : 'Импорт'} ZIP · ${phases[job.phase] || job.phase}`));
        card.append(element('code', job.id));
        const progress = element('progress');
        progress.setAttribute('aria-label', phases[job.phase] || 'Перенос');
        let current = job.cursor || 0;
        let total = job.total || 0;
        if (job.phase === 'upload') { current = job.offset || 0; total = job.size; }
        if (job.phase === 'done') { current = 1; total = 1; }
        if (total && ['upload', 'verify', 'write', 'pack', 'done'].includes(job.phase)) {
            progress.max = total;
            progress.value = current;
        }
        const summary = job.phase === 'done' ? 'Готово — 100%' : (job.phase === 'upload' ? `${current.toLocaleString('ru')} из ${total.toLocaleString('ru')} байт` : `Выполнено: ${current}${total ? ` из ${total}` : ''}${job.records ? ` · записей прочитано: ${job.records}` : ''}`);
        card.append(element('p', summary));
        if (job.packedBytes) card.append(element('p', `Записано в ZIP: ${job.packedBytes.toLocaleString('ru')} байт`));
        card.append(progress);
        if (job.error) card.append(element('p', job.error, 'danger-text'));
        if (job.preview) {
            const preview = element('ul');
            job.preview.forEach(item => preview.append(element('li', `${item.name}: ${item.action === 'create' ? 'создать' : 'обновить'}; записей ${item.records}, разделов ${item.sections}`)));
            card.append(preview);
        }
        if (job.checkpoint) card.append(element('p', `Точка восстановления: ${job.checkpoint}`));
        const actions = element('div', undefined, 'actions');
        card.append(actions);
        if (job.download) {
            const link = element('a', 'Скачать ZIP', 'button primary');
            link.href = job.download;
            actions.append(link);
        } else if (job.phase === 'upload') {
            const input = element('input');
            input.type = 'file'; input.accept = '.zip,application/zip';
            input.setAttribute('aria-label', 'Повторно выберите исходный ZIP для продолжения загрузки');
            input.addEventListener('change', () => {
                if (input.files[0]) uploadFile(job, input.files[0]).catch(showError);
            });
            actions.append(input);
            card.append(element('p', 'После обновления страницы повторно выберите тот же архив. Уже загруженные порции сохраняются.'));
        } else if (job.phase === 'ready') {
            button(actions, 'Создать точку восстановления и импортировать', async () => { const next = await request('apply', { job: job.id }); render(next); await run(next.id); });
        } else if (!['done', 'cancelled', 'cancelling'].includes(job.phase)) {
            if (running.has(job.id)) {
                button(actions, 'Приостановить', () => { running.delete(job.id); render(jobs.get(job.id)); });
            } else {
                button(actions, 'Продолжить', () => run(job.id));
            }
        }
        if (!['done', 'cancelled'].includes(job.phase)) {
            button(actions, job.checkpoint ? 'Отменить и восстановить' : 'Отменить', async () => {
                if (!window.confirm('Отменить перенос? Созданные этим незавершённым импортом данные будут удалены.')) return;
                running.delete(job.id);
                render(await request('cancel', { job: job.id, confirm: job.id }));
            });
        }
    }

    // Повторные запросы используют ревизию; после сетевой ошибки автоматического повтора записи нет.
    async function run(id) {
        if (running.has(id)) return;
        running.add(id);
        try {
            while (running.has(id)) {
                const job = jobs.get(id);
                if (['done', 'ready', 'upload', 'cancelled', 'cancelling'].includes(job.phase)) break;
                render(job);
                const next = await request('step', { job: id, revision: job.revision });
                render(next);
                if (next.error) break;
            }
        } finally {
            running.delete(id);
            if (jobs.has(id)) render(jobs.get(id));
        }
    }

    // Начинает с первого куска для проверки совпадения файла, затем продолжает с серверного смещения.
    async function uploadFile(job, file) {
        if (file.size !== job.size || file.name !== job.name) throw new Error('Выберите исходный ZIP с тем же именем и размером.');
        if (running.has(job.id)) return;
        running.add(job.id);
        let offset = 0;
        try {
            while (running.has(job.id) && offset < file.size) {
                const next = await request('chunk', { job: job.id, offset }, file.slice(offset, Math.min(offset + 1048576, file.size)));
                render(next);
                offset = next.offset;
                if (next.phase !== 'upload') break;
            }
        } finally { running.delete(job.id); }
        if (jobs.get(job.id).phase !== 'upload') await run(job.id);
    }

    // Перехватывает только ZIP, оставляя прежние JSON/PHP-экспорты обычной форме.
    document.querySelectorAll('[data-zip-export]').forEach(form => {
        form.addEventListener('submit', event => {
            if (form.elements.format.value !== 'zip') return;
            event.preventDefault();
            const submit = form.querySelector('button[type="submit"], button:not([type])');
            submit.disabled = true;
            const fields = Object.fromEntries(new FormData(form));
            request('export', fields).then(job => { render(job); root.scrollIntoView({ behavior: 'smooth' }); return run(job.id); }).catch(showError).finally(() => { submit.disabled = false; });
        });
    });

    // Отправляет ZIP частями, поэтому лимит одного PHP-upload не ограничивает весь архив.
    document.querySelector('[data-zip-upload]')?.addEventListener('submit', async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const file = form.elements.archive.files[0];
        const submit = form.querySelector('button');
        if (!file) return;
        submit.disabled = true;
        try {
            const job = await request('upload', { name: file.name, size: file.size, site: form.elements.site.value });
            render(job);
            await uploadFile(job, file);
        } catch (error) { showError(error); }
        finally { submit.disabled = false; }
    });

    // Состояния берутся с сервера; очистка localStorage не теряет операции.
    async function refresh() {
        message.hidden = true;
        const items = await request('list');
        items.reverse().forEach(render);
        const ordered = [...items].reverse();
        let completedShown = false;
        const present = new Set(ordered.map(job => job.id));
        ordered.forEach(job => {
            const terminal = ['done', 'cancelled'].includes(job.phase);
            if (!terminal || !completedShown) {
                list.append(cards.get(job.id));
                if (terminal) completedShown = true;
            } else {
                older.append(cards.get(job.id));
            }
        });
        cards.forEach((card, id) => {
            if (!present.has(id) && !running.has(id)) { card.remove(); cards.delete(id); jobs.delete(id); }
        });
        archive.hidden = older.childElementCount === 0;
    }
    root.querySelector('[data-zip-refresh]').addEventListener('click', () => refresh().catch(showError));
    refresh().catch(showError);
})();
