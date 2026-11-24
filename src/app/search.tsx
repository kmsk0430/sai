import { Feather } from '@react-native-vector-icons/feather';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Keyboard, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Screen } from '@/components/Screen';
import { AppText } from '@/components/AppText';
import { OptionGroup, type Option } from '@/components/OptionGroup';
import type { AppTheme } from '@/constants/theme';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTypography } from '@/features/settings/TypographyProvider';
import { searchRecords } from '@/features/records/repository';
import { useRecordQuery } from '@/features/records/hooks/useRecordQuery';
import { RecordCard } from '@/features/records/components/RecordCard';
import { RecordFeedback } from '@/features/records/components/RecordFeedback';
import { RecordNavigation } from '@/features/records/components/RecordNavigation';
import { RecordDateBrowse } from '@/features/records/components/RecordDateBrowse';
import { RecordPhotoBrowse } from '@/features/records/components/RecordPhotoBrowse';
import { RecordPlaceBrowse } from '@/features/records/components/RecordPlaceBrowse';

// 뭐라고 썼는지 기억나지 않을 때 글자 대신 사진·시기·장소로 훑어볼 수 있게 한다.
type BrowseView = 'text' | 'photo' | 'date' | 'place';
const views: Option<BrowseView>[] = [
  { value: 'text', label: '글' }, { value: 'photo', label: '사진' }, { value: 'date', label: '날짜' }, { value: 'place', label: '장소' },
];

export default function SearchScreen() {
  const styles = useThemedStyles(createStyles);
  const { theme, colorScheme } = useTheme();
  const { fonts } = useTypography();
  const [text, setText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [view, setView] = useState<BrowseView>('text');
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

  // 검색어는 글 보기에서만 쓰므로 입력을 시작하면 글 보기로 돌아온다.
  function changeText(value: string) { setText(value); setLimit(50); if (value) setView('text'); }

  return <Screen>
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, view !== 'text' && styles.compact]}>
        {/* 달력이나 사진을 넓게 보여주려고 글 보기에서만 제목을 둔다. */}
        {view === 'text' && <>
          <AppText variant="title" style={styles.title}>남겨 둔 순간 찾기.</AppText>
          <AppText style={styles.description}>한마디나 장소로, 다시 꺼내보세요.</AppText>
        </>}
        <View style={styles.search}>
          <Feather name="search" size={20} color={theme.colors.olive} accessible={false} />
          <TextInput accessibilityLabel="메모·장소 검색" placeholder="메모, 장소 이름, 주소" placeholderTextColor={theme.colors.muted}
            value={text} onChangeText={changeText} maxLength={120} returnKeyType="search" autoCorrect={false} autoCapitalize="none"
            keyboardAppearance={colorScheme} selectionColor={theme.colors.olive} style={[styles.input, { fontFamily: fonts.ui }]}
            onSubmitEditing={() => { setKeyword(text.trim()); Keyboard.dismiss(); }} />
          {!!text && <Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" onPress={() => { changeText(''); setKeyword(''); }} style={styles.clear}><Feather name="x" size={20} color={theme.colors.muted} accessible={false} /></Pressable>}
        </View>
        <View style={styles.views}>
          <OptionGroup label="찾는 방법" options={views} value={view} onChange={(next) => { Keyboard.dismiss(); setView(next); }} style={styles.viewOptions} />
          {/* 어느 보기에서든 아끼는 순간만 남긴다. */}
          <Pressable accessibilityRole="switch" accessibilityLabel="아끼는 순간만 보기" accessibilityState={{ checked: favoritesOnly }}
            onPress={() => { setFavoritesOnly((value) => !value); setLimit(50); Keyboard.dismiss(); }} style={[styles.favorite, favoritesOnly && styles.selected]}>
            <Feather name="star" size={18} color={favoritesOnly ? theme.colors.olive : theme.colors.muted} accessible={false} />
          </Pressable>
        </View>
        {favoritesOnly && <AppText accessibilityLiveRegion="polite" variant="caption" style={styles.favoriteNotice}>아끼는 순간만 보여주는 중이에요.</AppText>}
      </View>
      {view === 'photo' ? <RecordPhotoBrowse favoritesOnly={favoritesOnly} />
        : view === 'date' ? <RecordDateBrowse favoritesOnly={favoritesOnly} />
        : view === 'place' ? <RecordPlaceBrowse favoritesOnly={favoritesOnly} />
        : failed ? <RecordFeedback message="순간을 찾지 못했어요. 다시 시도해주세요." onRetry={retry} /> : loading || pending ? <RecordFeedback loading /> : <FlatList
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
  </Screen>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  header: { padding: theme.spacing.lg, gap: theme.spacing.md },
  title: { fontSize: 28, lineHeight: 42, marginTop: 14 },
  description: { fontSize: 12, lineHeight: 22, color: theme.colors.muted },
  search: { gap: theme.spacing.sm, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.colors.actionBorder, minHeight: 50 },
  input: { flex: 1, minWidth: 0, color: theme.colors.ink, fontSize: 14, paddingVertical: 12 },
  clear: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  compact: { paddingBottom: theme.spacing.md },
  views: { flexDirection: 'row', gap: theme.spacing.sm },
  viewOptions: { flex: 1 },
  favorite: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.button },
  favoriteNotice: { color: theme.colors.olive },
  selected: { backgroundColor: theme.colors.selection, borderColor: theme.colors.olive },
  filterLabel: { fontSize: 12, color: theme.colors.muted },
  list: { paddingBottom: theme.spacing.lg, flexGrow: 1 },
  result: { color: theme.colors.muted, fontSize: 12, lineHeight: 20, marginHorizontal: theme.spacing.lg, marginBottom: theme.spacing.lg },
  empty: { padding: theme.spacing.lg, gap: theme.spacing.md },
  emptyTitle: { fontSize: 17, lineHeight: 29 },
  more: { padding: theme.spacing.md, minHeight: 48, alignItems: 'center' },
});
