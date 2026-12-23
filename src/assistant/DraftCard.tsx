import { useState } from 'react';

import { Chip } from '@/shared/ui/Card';
import { Stepper } from '@/shared/ui/Stepper';
import { useViewer } from '@/auth/session';
import { openTicketForm } from '@/support/b24';

import type { Draft } from './useChat';

import './cards.css';
import './draft.css';

interface DraftCardProps {
  draft: Draft;
  onChange: (draft: Draft) => void;
}

/** Черновик заявки: шаг «поля» → шаг «проверка» → форма ТПУ (popup Bitrix24). */
export function DraftCard({ draft, onChange }: DraftCardProps) {
  const viewer = useViewer();
  const [formError, setFormError] = useState<string | null>(null);

  function confirm() {
    onChange({ ...draft, status: 'confirmed' });
  }

  const ready = draft.subject.trim() !== '' && draft.description.trim() !== '';

  return (
    <section className="draft">
      <header className="draft__head">
        <span className="draft__title">Заявка</span>
        <Chip tone="info">форма ТПУ</Chip>
      </header>

      {draft.status === 'confirmed' ? (
        <>
          <div className="draft__foot">
            <span className="draft__hint">Проверьте тему и текст, откройте форму ТПУ и отправьте заявку сами.</span>
            <button
              className="btn btn--contrast"
              type="button"
              onClick={() => {
                setFormError(null);
                openTicketForm(
                  viewer,
                  { subject: draft.subject, description: draft.description },
                  { onError: setFormError },
                );
              }}
            >
              Открыть форму ТПУ
            </button>
          </div>
          {formError && (
            <p className="draft__error" role="alert">
              {formError}
            </p>
          )}
          <p className="draft__done">
            Форма открывается во всплывающем окне — проверьте поля и нажмите «Отправить» сами: помощник заявку не отправляет.
          </p>
        </>
      ) : (
        <Stepper
          completeLabel="Открыть форму ТПУ"
          blocked={!ready}
          onComplete={confirm}
          steps={[
            {
              title: 'Поля',
              content: (
                <>
                  <label className="draft__field">
                    <span className="draft__label">Тема</span>
                    <input
                      className="draft__input"
                      value={draft.subject}
                      onChange={(event) => onChange({ ...draft, subject: event.target.value })}
                    />
                  </label>

                  <label className="draft__field">
                    <span className="draft__label">Описание</span>
                    <textarea
                      className="draft__input draft__input--area"
                      rows={3}
                      value={draft.description}
                      onChange={(event) => onChange({ ...draft, description: event.target.value })}
                    />
                  </label>
                </>
              ),
            },
            {
              title: 'Проверка',
              content: (
                <dl className="draft__review">
                  <dt>Тема</dt>
                  <dd>{draft.subject}</dd>
                  <dt>Описание</dt>
                  <dd>{draft.description}</dd>
                </dl>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}
