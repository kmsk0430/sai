import { Feather } from '@react-native-vector-icons/feather';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTypography } from '@/features/settings/TypographyProvider';
import { searchRecords } from '@/features/records/repository';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { RecordCard } from '@/features/records/components/RecordCard';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { RecordNavigation } from '@/features/records/components/RecordNavigation';

export default function SearchScreen() {
  const styles = useThemedStyles(createStyles);
  const { theme, colorScheme } = useTheme();
  const { fonts } = useTypography();
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [limit, setLimit] = useState(50);
  // 입력마다 DB를 조회하지 않고 잠시 기다리며, 새 검색 중에는 이전 결과를 숨긴다.
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const key = JSON.stringify([keyword, favoritesOnly]);
  const query = useCallback(async () => ({ key, records: await searchRecords({ text: keyword, favoritesOnly, limit }) }), [key, keyword, favoritesOnly, limit]);
  const { data, loading, failed, retry } = useRecordQuery(query);
  const pending = text.trim() !== keyword || data?.key !== key;
  const records = data?.key === key ? data.records : undefined;

  function changeText(value: string) { setText(value); setLimit(50); }

  return <SafeAreaView style={styles.screen}>
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <AppText variant="title" style={styles.title}>남겨 둔 순간 찾기.</AppText>
        <AppText style={styles.description}>한마디나 장소로, 다시 꺼내보세요.</AppText>
        <View style={styles.search}>
          <Feather name="search" size={20} color={theme.colors.olive} accessible={false} />
          <TextInput accessibilityLabel="메모·장소 검색" placeholder="메모, 장소 이름, 주소" placeholderTextColor={theme.colors.muted}
            value={text} onChangeText={changeText} maxLength={120} returnKeyType="search" autoCorrect={false} autoCapitalize="none"
            keyboardAppearance={colorScheme} selectionColor={theme.colors.olive} style={[styles.input, { fontFamily: fonts.ui }]}
            onSubmitEditing={() => { setKeyword(text.trim()); Keyboard.dismiss(); }} />
          {!!text && <Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" onPress={() => { changeText(''); setKeyword(''); }} style={styles.clear}><Feather name="x" size={20} color={theme.colors.muted} accessible={false} /></Pressable>}
        </View>
        <View style={styles.filters}>
          {[false, true].map((favorite) => <Pressable key={String(favorite)} accessibilityRole="button" accessibilityState={{ selected: favoritesOnly === favorite }}
            onPress={() => { setFavoritesOnly(favorite); setLimit(50); Keyboard.dismiss(); }} style={[styles.filter, favoritesOnly === favorite && styles.selected]}>
            {favorite && <Feather name="star" size={14} color={favoritesOnly ? theme.colors.olive : theme.colors.muted} accessible={false} />}
            <AppText style={[styles.filterLabel, favoritesOnly === favorite && styles.selectedLabel]}>{favorite ? '아끼는 순간' : '모든 순간'}</AppText>
          </Pressable>)}
        </View>
      </View>
      {failed ? <RecordFeedback message="순간을 찾지 못했어요. 다시 시도해주세요." onRetry={retry} /> : loading || pending ? <RecordFeedback loading /> : <FlatList
        data={records} keyExtractor={(item) => item.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.list}
        ListHeaderComponent={<AppText style={styles.result}>{keyword ? `‘${keyword}’ 검색 결과` : favoritesOnly ? '아끼는 순간들' : '최근 남긴 순간들'}</AppText>}
        ListEmptyComponent={<View style={styles.empty}>
          <AppText variant="body" style={styles.emptyTitle}>{keyword ? '찾는 순간이 아직 없어요.' : favoritesOnly ? '아끼는 순간이 아직 없어요.' : '아직 남긴 순간이 없어요.'}</AppText>
          <AppText style={styles.description}>{keyword ? '다른 말이나 장소로 찾아보세요.' : favoritesOnly ? '기록 상세에서 아끼는 순간을 눌러보세요.' : '아래 작성 버튼으로 첫 순간을 남겨보세요.'}</AppText>
        </View>}
        renderItem={({ item }) => <RecordCard record={item} showDate />}
        ListFooterComponent={records?.length === limit ? <Pressable accessibilityRole="button" onPress={() => setLimit((value) => value + 50)} style={styles.more}><AppText style={styles.filterLabel}>순간 더 보기</AppText></Pressable> : undefined}
      />}
      <RecordNavigation active="search" />
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { padding: theme.spacing.lg, gap: theme.spacing.md },
  title: { fontSize: 28, lineHeight: 42, marginTop: 14 },
  description: { fontSize: 12, lineHeight: 22, color: theme.colors.muted },
  search: { gap: theme.spacing.sm, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.colors.actionBorder, minHeight: 50 },
  input: { flex: 1, minWidth: 0, color: theme.colors.ink, fontSize: 14, paddingVertical: 12 },
  clear: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  filter: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.actionBorder, borderRadius: theme.radius.pill, paddingHorizontal: 16, paddingVertical: 10 },
  selected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  filterLabel: { fontSize: 12, color: theme.colors.muted },
  selectedLabel: { color: theme.colors.olive },
  list: { paddingBottom: theme.spacing.lg, flexGrow: 1 },
  result: { color: theme.colors.muted, fontSize: 12, lineHeight: 20, marginHorizontal: theme.spacing.lg, marginBottom: theme.spacing.lg },
  empty: { padding: theme.spacing.lg, gap: theme.spacing.md },
  emptyTitle: { fontSize: 17, lineHeight: 29 },
  more: { padding: theme.spacing.md, minHeight: 48, alignItems: 'center' },
});
