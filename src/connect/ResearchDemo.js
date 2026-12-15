import { chatApps } from './gemini';
import { useRef, useState } from 'react';
import ReplayCard from './ReplayCard';
import LiveSlate from './LiveSlate';
import { OUTCOMES } from './outcomeData';

const topics = [
  {
    id: 'scout',
    label: 'Cade vs Charlotte',
    question: 'Where does Cade have an advantage against Charlotte?',
    date: 'Apr 10, 2026',
    card: 'cade',
    follow: [
      { tool: 'Matchup', question: 'What does Charlotte give up?', card: 'cade' },
      { tool: 'Injury report', question: 'Who was available?', card: 'detroit' },
      { tool: 'Game logs', question: 'Did it hold up in past games?', card: 'cadeGames' },
    ],
  },
  {
    id: 'absence',
    label: 'Without Cade',
    question: 'Who filled in when Cade Cunningham sat out?',
    date: '2025–26 season',
    card: 'jenkins',
    follow: [
      {
        tool: 'Rotation',
        question: 'How did Detroit use him against Golden State?',
        card: 'rotation',
      },
      { tool: 'On/off', question: 'Did his usage rise?', card: 'usage' },
      { tool: 'Game logs', question: 'How did he compare with his season?', card: 'jenkins' },
    ],
  },
  {
    id: 'type',
    label: 'Miami at Washington',
    question: 'Which Miami player can exploit Washington’s defense?',
    date: 'Apr 10, 2026',
    card: 'ware',
    follow: [
      { tool: 'Matchup', question: 'Where was Washington weakest?', card: 'ware' },
      { tool: 'Backtest', question: 'How did similar players do?', card: 'rim' },
      { tool: 'Slate', question: 'Who fits that profile?', card: 'slate' },
      { tool: 'Game logs', question: 'What do his game logs show?', card: 'wareGames' },
    ],
  },
  { id: 'live', label: 'Explore today’s slate' },
];

function Replay({ topic }) {
  const run = OUTCOMES.find((item) => item.id === topic.id);
  const [step, setStep] = useState(null);
  const card = step?.card ?? topic.card;
  const finding = useRef(null);

  return (
    <>
      <div className="demo-replay">
        <small>Recorded research · {topic.date}</small>
        <p className="connect-bubble connect-bubble-user">{topic.question}</p>
        <div className="connect-bubble connect-bubble-answer">{run.answer}</div>
        <div className="demo-actions" role="group" aria-label="Follow-up questions">
          {topic.follow.map((item) => (
            <button
              key={item.tool}
              className="guide-copy"
              type="button"
              aria-pressed={step === item}
              onClick={() => {
                setStep(item);
                if (window.innerWidth <= 760) finding.current.scrollIntoView({ block: 'start' });
              }}
            >
              {item.question}
            </button>
          ))}
        </div>
        <div aria-live="polite" ref={finding} className="demo-evidence">
          {step && (
            <p key={step.tool} className="demo-finding">
              <strong>{step.tool}</strong> · {run.calls.find((c) => c.tool === step.tool).got}
            </p>
          )}
        </div>
      </div>
      {/* A new frame replays the handshake and resets the previous card's controls and scroll. */}
      <ReplayCard key={card} id={card} />
    </>
  );
}

export default function ResearchDemo() {
  const [topic, setTopic] = useState(topics[0]);
  return (
    <section aria-label="Try CourtAI" className="demo" id="try">
      <p className="connect-eyebrow">Try before connecting</p>
      <p className="connect-lede">
        Explore a recorded example or today’s slate. No sign-in or AI credits needed.
      </p>
      <div className="demo-actions" role="group" aria-label="Choose a question">
        {topics.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={topic === item}
            onClick={() => setTopic(item)}
            className="guide-copy"
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className={topic.id === 'live' ? 'connect-chat demo-single' : 'connect-chat'}>
        {topic.id === 'live' ? <LiveSlate /> : <Replay key={topic.id} topic={topic} />}
      </div>
      <a href="#guide-setup">Ask your own question in {chatApps} →</a>
    </section>
  );
}
