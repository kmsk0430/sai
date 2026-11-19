import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';

interface DialogAction {
  text: string;
  style?: 'cancel' | 'destructive';
  onPress?: () => void;
}
interface Dialog {
  title: string;
  message: string;
  actions: DialogAction[];
  onDismiss?: () => void;
}
type ShowDialog = (title: string, message: string, actions?: DialogAction[], options?: { onDismiss?: () => void; cancelable?: boolean }) => void;
const DialogContext = createContext<ShowDialog | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const current = useRef<Dialog | null>(null);
  const showDialog = useCallback<ShowDialog>((title, message, actions = [{ text: '확인' }], options) => {
    // 연속 뒤로가기나 중복 탭으로 확인창이 겹치지 않게 한다.
    if (current.current) return;
    Keyboard.dismiss();
    const next = { title, message, actions, onDismiss: options?.onDismiss };
    current.current = next;
    setDialog(next);
  }, []);

  function close(action?: DialogAction) {
    const active = current.current;
    if (!active) return;
    current.current = null;
    setDialog(null);
    if (action) action.onPress?.();
    else {
      active.actions.find((item) => item.style === 'cancel')?.onPress?.();
      active.onDismiss?.();
    }
  }

  return <DialogContext.Provider value={showDialog}>
    {children}
    {dialog && <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
      <DialogOverlay title={dialog.title} message={dialog.message} actions={dialog.actions} onSelect={close} />
    </Modal>}
  </DialogContext.Provider>;
}

export function DialogOverlay({ title, message, actions, onSelect, inline = false }: {
  title: string;
  message: string;
  actions: DialogAction[];
  onSelect: (action: DialogAction) => void;
  inline?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  return <SafeAreaView style={[styles.overlay, inline && StyleSheet.absoluteFill]}>
    <View accessibilityViewIsModal style={styles.card}>
      <ScrollView bounces={false} contentContainerStyle={styles.content}>
        <AppText accessibilityRole="header" variant="title" style={styles.title}>{title}</AppText>
        <AppText style={styles.message}>{message}</AppText>
        <View style={styles.actions}>
          {actions.map((action, index) => {
            // 파괴적 동작이 있으면 계속 작성·취소를 강조하고, 없으면 진행하는 동작을 강조한다.
            const destructive = actions.some((item) => item.style === 'destructive');
            const primary = actions.length === 1 || (destructive ? action.style === 'cancel' : action.style !== 'cancel');
            return <Pressable key={index} accessibilityRole="button" onPress={() => onSelect(action)}
              style={({ pressed }) => [styles.button, primary ? styles.primary : styles.secondary, pressed && styles.pressed]}>
              <AppText style={[styles.label, primary ? styles.primaryLabel : styles.secondaryLabel, action.style === 'destructive' && styles.destructiveLabel]}>{action.text}</AppText>
            </Pressable>;
          })}
        </View>
      </ScrollView>
    </View>
  </SafeAreaView>;
}

export function useDialog() {
  const show = useContext(DialogContext);
  if (!show) throw new Error('DialogProvider 안에서 사용해야 합니다.');
  return show;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)', padding: theme.spacing.lg, justifyContent: 'center', alignItems: 'center' },
  card: { width: '100%', maxWidth: 400, maxHeight: '100%', backgroundColor: theme.colors.paper, borderRadius: theme.radius.round, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' },
  content: { padding: theme.spacing.lg },
  title: { fontSize: 24, lineHeight: 36, color: theme.colors.ink },
  message: { marginTop: theme.spacing.md, fontSize: 14, lineHeight: 25, color: theme.colors.muted },
  actions: { gap: theme.spacing.sm, marginTop: theme.spacing.xl },
  button: { minHeight: 50, padding: theme.spacing.md, borderRadius: theme.radius.button, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: theme.colors.olive },
  secondary: { borderWidth: 1, borderColor: theme.colors.actionBorder },
  label: { fontSize: 14, textAlign: 'center' },
  primaryLabel: { color: theme.colors.onOlive },
  secondaryLabel: { color: theme.colors.action },
  destructiveLabel: { color: theme.colors.danger },
  pressed: { opacity: 0.75 },
});
