// Avatar redondo: foto de perfil (URL assinada curta) ou a inicial sobre o blush.
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import { usePhotoUrl } from '../lib/usePhotoUrl';
import { colors, font, shadow } from '../theme';

export function Avatar({ name, path, size = 52, onPress }: { name: string; path?: string | null; size?: number; onPress?: () => void }) {
  const { t } = useTranslation();
  const { url } = usePhotoUrl(path ?? null);
  const body = url ? (
    <Image
      source={{ uri: url }}
      accessibilityIgnoresInvertColors
      style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.blush }, shadow as object]}
    />
  ) : (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.blush, borderWidth: 2, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
        shadow,
      ]}
    >
      <Text style={{ fontFamily: font.semibold, fontSize: size * 0.4, color: colors.primaryText }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('today.profile')} onPress={onPress} hitSlop={6}>
      {body}
    </Pressable>
  );
}
