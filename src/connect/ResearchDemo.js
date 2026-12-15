import { useState } from 'react';
import MatchupCardFrame from './MatchupCardFrame';
import LiveSlate from './LiveSlate';
import { OUTCOMES } from './outcomeData';

const topics = [
  {
    id: 'scout',
    label: 'Cade vs Charlotte',
    question: 'Where does Cade have an advantage against Charlotte?',
    date: 'Apr 10, 2026',
    follow: {
      Matchup: 'What does Charlotte give up?',
      'Injury report': 'Who was available?',
      'Game logs': 'Did it hold up in past games?',
    },
  },
  {
    id: 'absence',
    label: 'Without Cade',
    question: 'Who filled in when Cade Cunningham sat out?',
    date: '2025–26 season',
    follow: {
      Rotation: 'How did his minutes change?',
      'On/off': 'Did his usage rise?',
      'Game logs': 'How did he compare with his season?',
    },
  },
  {
    id: 'type',
    label: 'Miami at Washington',
    question: 'Which Miami player can exploit Washington’s defense?',
    date: 'Apr 10, 2026',
    follow: {
      Matchup: 'Where was Washington weakest?',
      Backtest: 'How did similar players do?',
      Slate: 'Who fits that profile?',
      'Game logs': 'What do his game logs show?',
    },
  },
  { id: 'live', label: 'Explore today’s slate' },
];

function Replay({ topic }) {
  const run = OUTCOMES.find((item) => item.id === topic.id);
  const [call, setCall] = useState(null);
  return (
    <div className="demo-replay">
      <small>Recorded research · {topic.date} · Captured Oct 19, 2026</small>
      <p className="connect-bubble connect-bubble-user">{topic.question}</p>
      <div className="connect-bubble connect-bubble-answer">{run.answer}</div>
      <div className="demo-actions" role="group" aria-label="Follow-up questions">
        {Object.entries(topic.follow).map(([tool, question]) => {
          const evidence = run.calls.find((item) => item.tool === tool);
          return (
            <button
              key={tool}
              className="guide-copy"
              type="button"
              aria-pressed={call === evidence}
              onClick={() => setCall(evidence)}
            >
              {question}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {call && (
          <p key={call.tool} className="demo-finding">
            <strong>{call.tool}</strong> · {call.got}
          </p>
        )}
      </div>
    </div>
  );
}

export default function ResearchDemo() {
  const [topic, setTopic] = useState(topics[0]);
  return (
    <section aria-label="Try CourtAI" className="demo" id="try">
      <div className="demo-actions" role="group" aria-label="Choose a question">
        {topics.map((item) => (
          <button
            type="button"
            key={item.id}
            aria-pressed={topic === item}
            onClick={() => setTopic(item)}
            className="guide-copy"
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className={topic.id === 'scout' ? 'connect-chat' : 'connect-chat demo-single'}>
        {topic.id === 'live' ? <LiveSlate /> : <Replay key={topic.id} topic={topic} />}
        {topic.id === 'scout' && (
          <figure>
            <MatchupCardFrame />
            <figcaption>Example card · 2025–26 season · Captured Oct 20, 2026</figcaption>
          </figure>
        )}
      </div>
      <a href="#guide-setup">Ask your own question in Claude or ChatGPT →</a>
    </section>
  );
}
