<p align="center">
  <img src="apps/web/public/brand/mark.svg" width="72" alt="Логотип SMYS Circuits">
</p>

# SMYS Circuits

[English](README.md) · [Русский](README.ru.md)

SMYS Circuits — локальная визуальная среда для создания и выполнения ИИ-процессов. Соединяйте вызовы моделей, текст, знания и решения человека на холсте. Изучайте входные данные узлов и сохранённые результаты.

![Intellectual Department в редакторе схем](https://raw.githubusercontent.com/davy1ex/smysCircuit/5ffde0bed397f534a7d9e837f580bb6db6640a4a/docs/images/shell/grouped.png)

## Первые пять минут

Установите Node.js 24 и запустите сервер модели. Затем клонируйте репозиторий.

```sh
git clone https://github.com/davy1ex/smysCircuit.git smys-circuits
cd smys-circuits
npm ci
npm run build
npm start
```

Откройте [http://127.0.0.1:4317](http://127.0.0.1:4317). Веса моделей в комплект не входят.

1. Откройте **Models** в левой панели. Выберите **LM Studio** или **Custom OpenAI-compatible**. Для типичного локального сервера LM Studio укажите `http://127.0.0.1:1234/v1`.
2. Нажмите **Discover models** и выберите модель или введите её точный ID вручную. Сохраните профиль и нажмите **Set as default**. Для удалённого HTTPS-провайдера при необходимости введите ключ и явно подтвердите доверие адресу.
3. Закройте Settings. Откройте **Templates**, изучите **Basic Inference** и нажмите **Use template**.
4. Откройте **Operator Dock** на панели редактора, измените **Your question** и нажмите **Run**. Прочитайте результат в панели. После перезапуска откройте проект через **Workflows**.

В галерее видны карточки с примерами результатов и схемами. В редакторе узлы соединены на холсте рядом с Operator Dock. Просмотр и сохранение профиля не запускают модель. При запуске входные данные передаются выбранному провайдеру.

## Документация и помощь

- [Быстрый старт и решение проблем](QUICKSTART.md)
- [Модели и провайдеры](docs/MODELS_PROVIDERS.md) · [Руководство оператора](docs/OPERATOR_GUIDE.md)
- [Обзор интерфейса и локальные снимки](docs/PUBLIC_SCREENSHOTS.md)
- [Примеры процессов](docs/WORKFLOW_DEMOS.md) · [Указатель документации](docs/README.md)
- Сообщайте об ошибках в [трекере](https://github.com/davy1ex/smysCircuit/issues). Удалите личные промпты, ключи и данные запусков. Об уязвимостях см. [Security](SECURITY.md).

## Статус проекта

Developer Preview. Проекты и данные выполнения хранятся локально в SQLite. Защищайте каталог данных и ключ хранилища. См. [дорожную карту](docs/ROADMAP.md), [обзор релизного кандидата](docs/C006_5_RELEASE_REVIEW.md) и [руководство для участников](CONTRIBUTING.md).

Исходный код проекта распространяется по [лицензии MIT](LICENSE). Условия для сторонних материалов приведены в [уведомлениях](THIRD_PARTY_NOTICES.md).
