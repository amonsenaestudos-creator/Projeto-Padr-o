import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, BookOpen, CircleHelp, MessageCircle, RotateCcw, Search, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { HELP_FAQ, HELP_GLOSSARY, HELP_TOPICS, searchHelp, topicForPath, type HelpTopic } from '@/services/helpContent';
import { cn } from '@/utils/date';

export function HelpPage() {
  const location = useLocation();
  const [query, setQuery] = useState('');
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const here = useMemo(() => {
    const param = new URLSearchParams(location.search).get('de');
    return topicForPath(param ?? location.pathname);
  }, [location.pathname, location.search]);

  const results = useMemo(() => searchHelp(query), [query]);
  const searching = query.trim().length > 0;
  const topics = searching ? results.topics : HELP_TOPICS;

  const renderTopic = (topic: HelpTopic) => {
    const expanded = openTopic === topic.id;
    return (
      <article key={topic.id} className="card p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold leading-5">{topic.title}</h3>
            <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">{topic.summary}</p>
          </div>
          <button
            type="button"
            className="btn-secondary shrink-0 !min-h-8 !px-2.5 !text-[11px]"
            aria-expanded={expanded}
            onClick={() => setOpenTopic(expanded ? null : topic.id)}
          >
            {expanded ? 'Fechar' : 'Como usar'}
          </button>
        </div>
        {expanded && (
          <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
            <ul className="space-y-1.5 text-[12.5px] leading-5 text-[var(--text-muted)]">
              {topic.bullets.map((bullet) => <li key={bullet}>· {bullet}</li>)}
            </ul>
            <Link to={topic.route} className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent)] hover:underline">
              Abrir {topic.title} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ajuda"
        title="Central de ajuda"
        description="Como cada módulo funciona, perguntas frequentes e o que depende de aparelho, permissão ou integração — sem promessas que o app não cumpre."
        actions={(
          <>
            <Link to="/boas-vindas" className="btn-secondary">
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Refazer o tour
            </Link>
            <button className="btn-primary" onClick={() => window.dispatchEvent(new CustomEvent('assistant:open'))}>
              <MessageCircle className="h-4 w-4" aria-hidden="true" /> Perguntar ao assistente
            </button>
          </>
        )}
      />

      {here && (
        <section className="card border-[color-mix(in_srgb,var(--accent)_25%,var(--border))] p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
            <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" /> Você está em {here.title}
          </p>
          <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">{here.summary}</p>
          <button className="btn-secondary mt-2 !min-h-8 !px-3 !text-xs" onClick={() => { setOpenTopic(here.id); setQuery(''); }}>
            Ver os detalhes desta tela
          </button>
        </section>
      )}

      <section className="card p-4">
        <label className="label" htmlFor="help-search">Buscar na ajuda</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-soft)]" aria-hidden="true" />
          <input
            id="help-search"
            className="input !pl-9"
            placeholder="Ex.: backup, hábito, offline, nota, integração…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {searching && (
          <p className="mt-2 text-[11.5px] text-[var(--text-muted)]">
            {results.topics.length + results.faq.length === 0
              ? 'Nada encontrado. Tente uma palavra mais curta, como “backup” ou “hábito”.'
              : `${results.topics.length} tópico(s) e ${results.faq.length} pergunta(s) encontrados.`}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h2 className="section-title !m-0">Como usar cada módulo</h2>
        </div>
        {topics.length === 0 ? (
          <div className="empty-state">
            <CircleHelp className="h-5 w-5" aria-hidden="true" />
            <p className="font-medium text-[var(--text)]">Nenhum tópico com esse termo</p>
            <p className="text-sm text-[var(--text-muted)]">Use uma palavra do dia a dia — “gasto”, “prova”, “offline”.</p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">{topics.map(renderTopic)}</div>
        )}
      </section>

      {(!searching || results.faq.length > 0) && (
        <section className="space-y-3">
          <h2 className="section-title">Perguntas frequentes</h2>
          <div className="space-y-1.5">
            {(searching ? results.faq : HELP_FAQ).map((item, index) => {
              const expanded = openFaq === index;
              return (
                <div key={item.question} className="card-flat p-0">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    aria-expanded={expanded}
                    onClick={() => setOpenFaq(expanded ? null : index)}
                  >
                    <span className="text-[13px] font-medium">{item.question}</span>
                    <span className={cn('shrink-0 text-[var(--text-soft)] transition-transform', expanded && 'rotate-90')} aria-hidden="true">›</span>
                  </button>
                  {expanded && <p className="border-t border-[var(--border)] px-4 py-3 text-[12.5px] leading-5 text-[var(--text-muted)]">{item.answer}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="section-title">Glossário</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {HELP_GLOSSARY.map((item) => (
            <div key={item.term} className="rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
              <p className="text-[12.5px] font-medium">{item.term}</p>
              <p className="mt-0.5 text-[11.5px] leading-4 text-[var(--text-muted)]">{item.definition}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-4">
        <p className="flex items-center gap-1.5 text-[13px] font-medium"><Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" /> O que o assistente sabe explicar</p>
        <p className="mt-1 text-[12.5px] leading-5 text-[var(--text-muted)]">
          Ele responde sobre seus dados (atrasos, prazos, hábitos, saldo, projetos) e pode criar, concluir ou adiar tarefas com prévia.
          Para entender um módulo, pergunte por exemplo: “como funcionam os bloqueios fixos?”.
        </p>
        <button className="btn-secondary mt-2 !min-h-8 !px-3 !text-xs" onClick={() => window.dispatchEvent(new CustomEvent('assistant:open'))}>
          Abrir o assistente
        </button>
      </section>
    </div>
  );
}
