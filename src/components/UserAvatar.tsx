import { useEffect, useState } from 'react';
import { AvatarMark } from '@/components/AvatarMark';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseProfile } from '@/services/profile';
import { cn } from '@/utils/date';

interface Props {
  size?: number;
  className?: string;
  neutral?: boolean;
  /** Texto alternativo. Use vazio quando o nome já aparece ao lado. */
  alt?: string;
}

/**
 * Avatar do usuário em um só lugar.
 *
 * Se existe foto no perfil (`profile_photo_thumb`, gravada em Meu Espaço),
 * mostra a foto. Sem foto, cai no ícone escolhido em `user_avatar`. Assim a
 * imagem deixa de existir só dentro do Meu Espaço.
 */
export function UserAvatar({ size = 40, className, neutral = false, alt = 'Foto do perfil' }: Props) {
  const values = useSettingsStore((s) => s.values);
  const profile = parseProfile(values);
  const [failed, setFailed] = useState(false);

  useEffect(() => { setFailed(false); }, [profile.photoThumb]);

  if (profile.photoThumb && !failed) {
    return (
      <img
        src={profile.photoThumb}
        alt={alt}
        width={size}
        height={size}
        className={cn('shrink-0 border border-[var(--border)] object-cover', className)}
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.32) }}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <AvatarMark
      value={values.user_avatar ?? 'leaf'}
      size={size}
      neutral={neutral}
      className={className}
    />
  );
}
