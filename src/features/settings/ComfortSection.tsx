import { EyeOff, Share2, Vibrate, Volume2 } from 'lucide-react';
import { useSettingsStore } from '@/stores/settingsStore';
import { hapticsSupported, vibrate } from '@/utils/haptics';
import { playSound, soundSupported, soundsEnabled } from '@/services/sound';

/**
 * Conforto e discrição.
 *
 * O modo discreto é visual: reduz estímulo (Sereno + fundo liso) e esconde
 * valores marcados como sensíveis. Não é senha nem mecanismo de segurança.
 */
export function ComfortSection() {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const discreet = values.discreet_mode === 'true';
  const haptics = values.haptics_enabled !== 'false';
  const supportsHaptics = hapticsSupported();
  const sound = soundsEnabled(values);
  const supportsSound = soundSupported();

  const toggleSound = async () => {
    const next = !sound;
    await setSetting('sound_enabled', next ? 'true' : 'false');
    if (next && supportsSound) playSound('tap', true);
  };

  const toggleDiscreet = async () => {
    if (discreet) {
      await setSetting('discreet_mode', 'false');
      if (values.ui_style === 'calm') await setSetting('ui_style', 'aurora');
      if (values.ui_bg === 'plain') await setSetting('ui_bg', 'aurora');
      return;
    }
    await Promise.all([
      setSetting('discreet_mode', 'true'),
      setSetting('ui_style', 'calm'),
      setSetting('ui_bg', 'plain'),
    ]);
  };

  const shareApp = async () => {
    const text = 'Central de Rotina, organizador pessoal offline, feito para o dia a dia.';
    try {
      if (navigator.share) { await navigator.share({ title: 'Central de Rotina', text, url: window.location.origin }); return; }
      await navigator.clipboard.writeText(`${text} ${window.location.origin}`);
    } catch { /* usuário cancelou */ }
  };

  return (
    <section className="card p-4 md:p-5" aria-label="Conforto e discrição">
      <p className="section-title">Conforto</p>
      <h2 className="mt-2 text-lg font-semibold">Discrição, toque e compartilhamento</h2>

      <div className="mt-3 space-y-2">
        <div className="flex items-start justify-between gap-3 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12.5px] font-medium"><EyeOff className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Modo discreto</p>
            <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">
              Visual sóbrio (Sereno, fundo liso) e valores marcados como sensíveis escondidos. <strong className="font-medium text-[var(--text)]">Não é segurança</strong>: quem abrir o app vê o resto normalmente.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={discreet}
            aria-label="Ativar modo discreto"
            onClick={() => void toggleDiscreet()}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${discreet ? 'bg-[var(--accent)]' : 'bg-[var(--bg-muted)]'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${discreet ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12.5px] font-medium"><Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Sons da interface</p>
            <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">
              {supportsSound
                ? 'Tons curtos ao capturar, concluir e encerrar o foco. Só tocam depois de um toque seu; se o navegador bloquear áudio, ficam em silêncio.'
                : 'Este navegador não expõe Web Audio, então os tons ficam em silêncio.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={sound}
            aria-label="Ativar sons da interface"
            disabled={!supportsSound}
            onClick={() => void toggleSound()}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${sound ? 'bg-[var(--accent)]' : 'bg-[var(--bg-muted)]'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${sound ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-[13px] border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[12.5px] font-medium"><Vibrate className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" /> Vibração ao concluir</p>
            <p className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">
              {supportsHaptics
                ? 'Um toque curto ao salvar capturas, concluir sessões de foco e marcar hábitos. Só onde o navegador suporta.'
                : 'Este navegador/aparelho não expõe vibração, nada acontece, e o app não finge que vibrou.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={haptics}
            aria-label="Ativar vibração"
            disabled={!supportsHaptics}
            onClick={() => { void setSetting('haptics_enabled', haptics ? 'false' : 'true'); vibrate(15, !haptics); }}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40 ${haptics ? 'bg-[var(--accent)]' : 'bg-[var(--bg-muted)]'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${haptics ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>

        <button type="button" className="btn-secondary !min-h-9 w-full !justify-start !px-3 !text-xs" onClick={() => void shareApp()}>
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" /> Compartilhar o app
        </button>
      </div>
    </section>
  );
}
