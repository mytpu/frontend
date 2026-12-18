import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { api } from '@/api/client';
import type { ServiceId } from '@/api/types';
import { useAsync } from '@/shared/lib/useAsync';
import { Chip, ErrorBlock } from '@/shared/ui/Card';
import { Dialog } from '@/shared/ui/Dialog';
import { Icon } from '@/shared/ui/Icon';
import type { IconName } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import './pages.css';

const ICON: Record<ServiceId, IconName> = {
  lk: 'user',
  rasp: 'calendar',
  moodle: 'book',
  codelab: 'code',
  mail: 'mail',
  help: 'help',
  docs: 'docs',
};

/* Вопрос, который имеет смысл задать помощнику про этот сервис. */
const PROMPT: Record<ServiceId, string> = {
  lk: 'Как посмотреть свои оценки в личном кабинете ТПУ?',
  rasp: 'Найди в расписании аудиторию 403',
  moodle: 'Как записаться на курс в Moodle?',
  codelab: 'Как начать курс в CodeLab ТПУ?',
  mail: 'Как настроить почту ТПУ на телефоне?',
  help: 'Как создать заявку в help.tpu.ru?',
  docs: 'Где найти инструкции для сотрудников ТПУ?',
};

interface Preview {
  title: string;
  text: string;
  prompt: string;
  url?: string;
}

export function ServicesPage() {
  const services = useAsync(api.services);
  const actions = useAsync(api.quickActions);
  const [preview, setPreview] = useState<Preview | null>(null);
  const navigate = useNavigate();

  function ask(prompt: string) {
    setPreview(null);
    navigate(`/assistant?q=${encodeURIComponent(prompt)}`);
  }

  function openDocs(subtitle: string) {
    setPreview({
      title: 'Инструкции',
      text: `${subtitle}. Помощник ищет по devdocs.tpu.ru и отвечает со ссылкой на источник — можно уточнять вопрос прямо в диалоге.`,
      prompt: PROMPT.docs,
      url: 'https://devdocs.tpu.ru',
    });
  }

  return (
    <>
      <PageHeader title="Сервисы" />

      {actions.state.status === 'loading' ? (
        <section className="section" aria-busy="true">
          <h2 className="section__title">Спросить помощника</h2>
          <div className="actions" role="status" aria-label="Загружаем быстрые действия">
            {Array.from({ length: 4 }, (_, index) => (
              <span key={index} className="skeleton__line action-skeleton" aria-hidden="true" />
            ))}
          </div>
        </section>
      ) : null}

      {actions.state.status === 'ready' ? (
        <section className="section">
          <h2 className="section__title">Спросить помощника</h2>
          <div className="actions">
            {actions.state.data.map((action) => (
              <button
                key={action.id}
                className="action"
                type="button"
                onClick={() =>
                  setPreview({
                    title: action.title,
                    text: 'Ответ придёт в диалоге: помощник найдёт пары, документы или статус заявки и даст ссылку на источник.',
                    prompt: action.prompt,
                  })
                }
              >
                {action.title}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="section">
        <h2 className="section__title">Все сервисы</h2>

        {services.state.status === 'loading' ? (
          <div className="tiles" aria-busy="true" aria-label="Загружаем сервисы">
            {Array.from({ length: 7 }, (_, index) => (
              <div className="tile tile--skeleton" aria-hidden="true" key={index}>
                <div className="tile__head">
                  <span className="tile__icon skeleton-block" />
                  <span className="tile__names">
                    <span className="skeleton__line tile-skeleton__title" />
                    <span className="skeleton__line tile-skeleton__subtitle" />
                    <span className="skeleton__line tile-skeleton__subtitle tile-skeleton__subtitle--short" />
                  </span>
                </div>
                <div className="tile__foot">
                  <span className="skeleton__line tile-skeleton__action" />
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {services.state.status === 'error' ? (
          <ErrorBlock message={services.state.message} onRetry={services.reload} />
        ) : null}

        {services.state.status === 'ready' ? (
          <div className="tiles">
            {services.state.data.map((service) => (
              <article key={service.id} className={`tile${service.via === 'gateway' ? ' tile--gateway' : ''}`}>
                <div className="tile__head">
                  <span className="tile__icon" aria-hidden="true">
                    <Icon name={ICON[service.id]} size={18} />
                  </span>
                  <span className="tile__names">
                    <h3 className="tile__title">{service.title}</h3>
                    <p className="tile__subtitle">{service.subtitle}</p>
                  </span>
                </div>

                <div className="tile__foot">
                  {service.via === 'gateway' ? <Chip tone="ok">Подключён</Chip> : null}

                  {service.id === 'rasp' ? (
                    <Link className="tile__action" to="/schedule">
                      Открыть расписание
                      <Icon name="arrow" size={15} />
                    </Link>
                  ) : service.id === 'docs' ? (
                    <button className="tile__action" type="button" onClick={() => openDocs(service.subtitle)}>
                      Показать инструкции
                      <Icon name="arrow" size={15} />
                    </button>
                  ) : (
                    <a className="tile__action" href={service.url} target="_blank" rel="noreferrer">
                      Открыть сайт
                      <Icon name="external" size={15} />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <Dialog open={preview !== null} onClose={() => setPreview(null)} title={preview?.title ?? ''} variant="side">
        {preview ? (
          <div className="preview">
            <p className="preview__text">{preview.text}</p>
            <p className="preview__prompt">{preview.prompt}</p>
            <div className="preview__actions">
              <button className="btn btn--contrast" type="button" onClick={() => ask(preview.prompt)}>
                Спросить помощника
              </button>
              {preview.url ? (
                <a className="btn btn--outline" href={preview.url} target="_blank" rel="noreferrer">
                  Открыть сайт
                  <Icon name="external" size={15} />
                </a>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
