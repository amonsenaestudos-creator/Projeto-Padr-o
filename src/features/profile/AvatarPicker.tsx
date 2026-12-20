import { useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, Upload } from 'lucide-react';
import { Modal } from '@/components/ui';
import { AVATAR_ICONS, AVATAR_KEYS, AVATAR_LABEL } from '@/components/AvatarMark';
import { UserAvatar } from '@/components/UserAvatar';
import { useSettingsStore } from '@/stores/settingsStore';
import { deletePhoto, savePhoto } from '@/services/photoStore';
import { PROFILE_KEYS, parseProfile } from '@/services/profile';
import { cn } from '@/utils/date';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Escolha do avatar: foto do aparelho ou um dos ícones.
 *
 * A foto vira miniatura no banco e imagem cheia no IndexedDB. Escolher um
 * ícone remove a foto para não deixar dado órfão. Nada sai do aparelho.
 */
export function AvatarPicker({ open, onClose }: Props) {
  const values = useSettingsStore((s) => s.values);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const profile = parseProfile(values);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const replacePhoto = async (file: File) => {
    setBusy(true); setError(null); setSaved(null);
    try {
      const meta = await savePhoto(file);
      const previous = profile.photoId;
      await setSetting(PROFILE_KEYS.photoId, meta.id);
      await setSetting(PROFILE_KEYS.photoThumb, meta.thumb);
      if (previous && previous !== meta.id) await deletePhoto(previous).catch(() => undefined);
      setSaved('Foto atualizada.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível usar essa imagem.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removePhoto = async () => {
    setBusy(true); setError(null); setSaved(null);
    try {
      const previous = profile.photoId;
      await setSetting(PROFILE_KEYS.photoId, '');
      await setSetting(PROFILE_KEYS.photoThumb, '');
      if (previous) await deletePhoto(previous).catch(() => undefined);
      setSaved('Foto removida. O ícone voltou.');
    } finally { setBusy(false); }
  };

  const chooseIcon = async (key: string) => {
    setBusy(true); setError(null); setSaved(null);
    try {
      const previous = profile.photoId;
      await setSetting('user_avatar', key);
      if (previous) {
        await setSetting(PROFILE_KEYS.photoId, '');
        await setSetting(PROFILE_KEYS.photoThumb, '');
        await deletePhoto(previous).catch(() => undefined);
      }
      setSaved(`Ícone “${AVATAR_LABEL[key as keyof typeof AVATAR_LABEL] ?? key}” em uso.`);
    } finally { setBusy(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Seu avatar"
      description="A foto ou o ícone aparece no Meu dia, na barra lateral, em Configurações e no Meu Espaço."
      dismissible={!busy}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <UserAvatar size={64} alt="" />
          <div className="min-w-0">
            <p className="text-sm font-medium">{profile.photoThumb ? 'Foto do perfil' : 'Ícone escolhido'}</p>
            <p className="mt-0.5 text-[11.5px] leading-5 text-[var(--text-muted)]">
              {profile.photoThumb
                ? 'A miniatura entra no backup. A imagem completa fica só neste aparelho.'
                : 'Sem foto por enquanto. Você pode trocar quando quiser.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Escolher arquivo de imagem para o perfil"
            tabIndex={-1}
            id="avatar-file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void replacePhoto(file);
            }}
          />
          <button type="button" className="btn-primary !min-h-10" disabled={busy} onClick={() => fileRef.current?.click()}>
            {profile.photoThumb ? <Upload className="h-4 w-4" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
            {profile.photoThumb ? 'Trocar foto' : 'Escolher foto'}
          </button>
          {profile.photoThumb && (
            <button type="button" className="btn-secondary !min-h-10 text-[var(--danger)]" disabled={busy} onClick={() => void removePhoto()}>
              <Trash2 className="h-4 w-4" aria-hidden="true" /> Remover foto
            </button>
          )}
        </div>

        <div className="border-t border-[var(--border)] pt-3">
          <p className="label">Ou escolha um ícone</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Escolher ícone do avatar">
            {AVATAR_KEYS.map((key) => {
              const Icon = AVATAR_ICONS[key];
              const active = !profile.photoThumb && values.user_avatar === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy}
                  aria-pressed={active}
                  aria-label={`Avatar ${AVATAR_LABEL[key]}`}
                  title={AVATAR_LABEL[key]}
                  onClick={() => void chooseIcon(key)}
                  className={cn(
                    'flex h-10 w-10 items-center justify-center rounded-[11px] border transition',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] ring-2 ring-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-muted)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>

        {error && <p className="text-xs text-[var(--danger)]" role="alert">{error}</p>}
        {saved && (
          <p className="inline-flex items-center gap-1.5 text-xs text-[var(--ok)]" role="status">
            <Check className="h-3.5 w-3.5" aria-hidden="true" /> {saved}
          </p>
        )}

        <div className="flex justify-end border-t border-[var(--border)] pt-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Fechar</button>
        </div>
      </div>
    </Modal>
  );
}
