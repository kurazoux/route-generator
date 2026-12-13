import Link from "next/link";
import { Brand } from "../components/prototype/brand";
import { Icon } from "../components/prototype/icon";
import { RouteMap, type RouteMapVariant } from "../components/prototype/route-map";

interface DocumentCard {
  id: string;
  title: string;
  meta: string;
  variant: RouteMapVariant;
}

const DOCUMENTS: DocumentCard[] = [
  {
    id: "yalta-loop",
    title: "Кольцо в Ялте",
    meta: "7.8 км · кольцо · изменён сегодня, 14:32",
    variant: "loop",
  },
  {
    id: "livadia-gaspra",
    title: "Ливадия — Гаспра",
    meta: "12.4 км · линия · изменён вчера, 19:10",
    variant: "line",
  },
  {
    id: "new",
    title: "Без названия",
    meta: "маршрута ещё нет · создан 2 дня назад",
    variant: "empty",
  },
  {
    id: "morning-run",
    title: "Утренний бег",
    meta: "5.1 км · кольцо · изменён 8 декабря",
    variant: "loop",
  },
];

export default function HomePage() {
  return (
    <div className="app-shell">
      <header className="app-bar">
        <Brand />
        <div className="top-actions">
          <span className="save-state">
            <i />
            всё сохранено
          </span>
          <button className="btn btn-secondary btn-sm" type="button">
            <Icon name="user" size={15} />
            Войти
          </button>
        </div>
      </header>

      <main className="page">
        <div className="guest-banner">
          <span className="guest-banner-icon">
            <Icon name="clock" size={18} />
          </span>
          <div>
            <strong>Вы гость. Документы хранятся 7 дней.</strong>
            <span>
              Сохраните их в аккаунте, чтобы вернуться к маршрутам с любого устройства.
            </span>
          </div>
          <button className="btn btn-secondary btn-sm" type="button">
            Сохранить в аккаунт
          </button>
        </div>

        <div className="page-head">
          <div>
            <span className="eyebrow">студия маршрутов</span>
            <h1 className="page-title">Маршруты</h1>
            <p className="page-sub">
              Маршрут — документ. Он сохраняется сам, а генерация — один из инструментов,
              а не отдельный режим.
            </p>
          </div>
          <Link className="btn btn-primary" href="/documents/new">
            <Icon name="plus" />
            Создать маршрут
          </Link>
        </div>

        <div className="filter-row">
          <span className="list-hint">Сначала новые</span>
        </div>

        <section className="doc-grid" aria-label="Документы">
          {DOCUMENTS.map((document) => (
            <article className="doc-card" key={document.id}>
              <Link className="doc-preview" href={`/documents/${document.id}`}>
                <RouteMap variant={document.variant} mini />
                <span className="doc-open-hint">Открыть</span>
              </Link>
              <div className="doc-body">
                <div className="doc-title-row">
                  <Link className="doc-title" href={`/documents/${document.id}`}>
                    {document.title}
                  </Link>
                </div>
                <p className="doc-meta">{document.meta}</p>
                <div className="doc-actions">
                  <Link
                    className="btn btn-secondary btn-sm"
                    href={`/documents/${document.id}`}
                  >
                    Открыть
                  </Link>
                  <button className="btn btn-ghost btn-sm" type="button">
                    <Icon name="export" size={15} />
                    Экспорт
                  </button>
                  <button className="btn btn-ghost btn-sm doc-delete" type="button">
                    <Icon name="trash" size={15} />
                    Удалить
                  </button>
                </div>
              </div>
            </article>
          ))}
        </section>

        <section className="how-strip" aria-label="Как это работает">
          <div>
            <span className="how-index">1</span>
            <strong>Поставьте старт</strong>
            <span>
              Первый узел на карте. Пока его нет, инструменты объясняют, чего не хватает.
            </span>
          </div>
          <div>
            <span className="how-index">2</span>
            <strong>Соберите сегменты</strong>
            <span>
              Генерация, пошаговая сборка или соединение концов — по одному решению за
              раз.
            </span>
          </div>
          <div>
            <span className="how-index">3</span>
            <strong>Сверьтесь с целью</strong>
            <span>
              Цель — ориентир. Расхождение показывается действием, а не запретом.
            </span>
          </div>
        </section>

        <section className="tutorial-section" aria-labelledby="tutorial-heading">
          <div className="tutorial-head">
            <div>
              <span className="eyebrow">туториалы</span>
              <h2 className="tutorial-title" id="tutorial-heading">
                Четыре сценария на живом документе
              </h2>
            </div>
            <span className="list-hint">
              Не блокируют работу · закрываются одним действием
            </span>
          </div>
          <div className="tutorial-grid">
            <article className="tutorial-card">
              <span className="tutorial-step">1</span>
              <strong>Старт → генерация</strong>
              <p>Поставить точку, построить каркас, свериться с целью и применить.</p>
              <span className="tutorial-meta">4 шага · ~1 мин</span>
            </article>
            <article className="tutorial-card">
              <span className="tutorial-step">2</span>
              <strong>Пошаговая сборка</strong>
              <p>Добавить ровно N сегментов от выбранного конца маршрута.</p>
              <span className="tutorial-meta">5 шагов · ~2 мин</span>
            </article>
            <article className="tutorial-card">
              <span className="tutorial-step">3</span>
              <strong>Удалил → соединил</strong>
              <p>Убрать неудачный участок, увидеть разрыв и сшить концы.</p>
              <span className="tutorial-meta">4 шага · ~1 мин</span>
            </article>
            <article className="tutorial-card">
              <span className="tutorial-step">4</span>
              <strong>Обязательная точка</strong>
              <p>Добавить место, которое генератор обязан обойти в радиусе 25 м.</p>
              <span className="tutorial-meta">3 шага · ~1 мин</span>
            </article>
          </div>
        </section>

        <p className="prototype-note">
          Это статический UX-прототип по ТЗ v0.3. Данные и карта — макет; логики, API и
          расчётов здесь нет.
        </p>
      </main>
    </div>
  );
}
