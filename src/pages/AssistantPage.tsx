import type { CSSProperties } from 'react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useThemeColor } from '@/shared/theme/colors';
import { Logo } from '@/shared/ui/Logo';
import { MetaBalls } from '@/shared/ui/MetaBalls';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaperLattice } from '@/shared/ui/PaperLattice';

import { ChatThread } from '@/assistant/ChatThread';
import { Composer } from '@/assistant/Composer';
import { useChat } from '@/assistant/useChat';

import './pages.css';
import '@/assistant/start.css';

/* Сценарии, которые правда работают через шлюз: документы и расписание. */
const SCENARIOS = [
  { id: 's1', label: 'Где аудитория 403?', prompt: 'Где находится аудитория 403?' },
  { id: 's2', label: 'Как записаться на курс в Moodle', prompt: 'Как записаться на курс в Moodle?' },
  { id: 's3', label: 'Где 10-й корпус', prompt: 'Где находится учебный корпус № 10?' },
];

/* Продолжение диалога: слоты держит сервер, поэтому короткий вопрос работает. */
const FOLLOW_UPS = ['А завтра?', 'В каком корпусе?'];

const DRAFT = {
  service: 'help.tpu.ru · LMS',
  subject: 'Не открывается курс в Moodle',
  description:
    'Курс «Программирование» в Moodle не открывается: страница пустая, в консоли ошибка 500. Браузер — Chrome, интернет работает.',
  status: 'editing' as const,
};

export function AssistantPage() {
  const chat = useChat();
  const [params] = useSearchParams();
  const initial = params.get('q') ?? '';
  const empty = chat.messages.length === 0;
  const accent = useThemeColor('--accent', '#0b7a37');
  const accentBright = useThemeColor('--accent-bright', '#28be46');
  /* Плотность шаров и режим покоя выбираем при монтировании: на телефоне их меньше, там важнее батарея. */
  const [compact] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  return (
    <>
      <PageHeader eyebrow="Документы ТПУ и расписание — через шлюз" title="Помощник">
        <button className="btn btn--outline" type="button" onClick={chat.reset} disabled={empty}>
          Новый диалог
        </button>
      </PageHeader>

      <div className="chat">
        {empty ? (
          <section className="start">
            <MetaBalls
              className="start__motion"
              color={accent}
              cursorBallColor={accentBright}
              motion="lava"
              speed={0.18}
              ballCount={compact ? 9 : 16}
              animationSize={30}
              cursorBallSize={4}
              hoverSmoothness={0.14}
              gooeyness={0.85}
              stickiness={0.6}
              stretch={0.9}
              wobble={0.8}
              enableTransparency
              intro={false}
              paused={still}
              dpr={1.5}
            />

            <div className="start__intro">
              <Logo size={30} />
              <h2 className="start__title">Спросите про учёбу — ответ будет со ссылкой на источник</h2>
              <div className="start__chips">
                {SCENARIOS.map((scenario, index) => (
                  <button
                    key={scenario.id}
                    className="chip-button"
                    style={{ '--i': index } as CSSProperties}
                    type="button"
                    onClick={() => chat.send(scenario.prompt)}
                  >
                    {scenario.label}
                  </button>
                ))}
                <button
                  className="chip-button chip-button--demo"
                  style={{ '--i': SCENARIOS.length } as CSSProperties}
                  type="button"
                  onClick={() => chat.addDraft(DRAFT)}
                >
                  Подготовить заявку (демо)
                </button>
              </div>
            </div>

            <div className="start__showcase">
              <PaperLattice />
            </div>
          </section>
        ) : (
          <ChatThread
            messages={chat.messages}
            onRetry={chat.retry}
            onDraftChange={(id, draft) => chat.updateDraft(id, draft)}
          />
        )}

        {!empty ? (
          <div className="follow">
            <span className="follow__label">Продолжить:</span>
            {FOLLOW_UPS.map((text) => (
              <button key={text} className="chip-button" type="button" onClick={() => chat.send(text)}>
                {text}
              </button>
            ))}
          </div>
        ) : null}

        <Composer key={initial} sending={chat.sending} initialValue={initial} onSend={chat.send} onStop={chat.stop} />

      </div>
    </>
  );
}
