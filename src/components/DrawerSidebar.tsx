import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme';
import { AppSettings, ChatSession } from '../types/chat';

interface Props {
  visible: boolean;
  onClose: () => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  settings: AppSettings;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onDeleteSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onOpenSettings: () => void;
}

export const DrawerSidebar: React.FC<Props> = ({
  visible,
  onClose,
  sessions,
  activeSessionId,
  settings,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  onRenameSession,
  onOpenSettings,
}) => {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [sessions, query]);

  const confirmDelete = (session: ChatSession) => {
    Alert.alert('대화 삭제', `"${session.title}" 대화를 삭제할까요?`, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => onDeleteSession(session.id),
      },
    ]);
  };

  const commitRename = (sessionId: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameSession(sessionId, trimmed);
    }
    setEditingId(null);
    setDraftTitle('');
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View
          style={[
            styles.drawer,
            {
              paddingTop: Math.max(insets.top, 16),
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={styles.topRow}>
            <Text style={styles.brandTitle}>Odan AI</Text>
            <TouchableOpacity onPress={onClose} style={styles.iconBtn}>
              <Ionicons name="close" size={22} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => {
              onNewChat();
              onClose();
            }}
            style={styles.newChatBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={20} color="#0D0E12" />
            <Text style={styles.newChatText}>새 채팅</Text>
          </TouchableOpacity>

          <View style={styles.searchWrap}>
            <Ionicons name="search" size={16} color={COLORS.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="대화 검색..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            {Boolean(query) && (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.sectionLabel}>최근 대화</Text>

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            style={styles.list}
            contentContainerStyle={{ paddingBottom: 12 }}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {query ? '검색 결과가 없습니다.' : '저장된 대화가 없습니다.'}
              </Text>
            }
            renderItem={({ item }) => {
              const isActive = item.id === activeSessionId;
              const isEditing = item.id === editingId;

              return (
                <View
                  style={[
                    styles.sessionRow,
                    isActive && styles.sessionRowActive,
                  ]}
                >
                  {isEditing ? (
                    <TextInput
                      value={draftTitle}
                      onChangeText={setDraftTitle}
                      onSubmitEditing={() => commitRename(item.id)}
                      onBlur={() => commitRename(item.id)}
                      autoFocus
                      style={styles.renameInput}
                    />
                  ) : (
                    <TouchableOpacity
                      onPress={() => {
                        onSelectSession(item.id);
                        onClose();
                      }}
                      style={styles.sessionMain}
                    >
                      <Ionicons
                        name="chatbubble-outline"
                        size={16}
                        color={
                          isActive ? COLORS.accentBlue : COLORS.textSecondary
                        }
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.sessionTitle,
                          isActive && styles.sessionTitleActive,
                        ]}
                      >
                        {item.title}
                      </Text>
                    </TouchableOpacity>
                  )}

                  {!isEditing && (
                    <View style={styles.rowActions}>
                      <TouchableOpacity
                        onPress={() => {
                          setEditingId(item.id);
                          setDraftTitle(item.title);
                        }}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={15}
                          color={COLORS.textMuted}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => confirmDelete(item)}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={15}
                          color={COLORS.textMuted}
                        />
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            }}
          />

          <View style={styles.footer}>
            <View style={styles.serverInfo}>
              <View style={styles.statusDot} />
              <Text numberOfLines={1} style={styles.serverUrl}>
                {settings.backendType === 'ollama' ? 'Ollama' : 'Open WebUI'} ·{' '}
                {settings.baseUrl || '미설정'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                onClose();
                onOpenSettings();
              }}
              style={styles.settingsBtn}
            >
              <Ionicons
                name="settings-outline"
                size={19}
                color={COLORS.textPrimary}
              />
              <Text style={styles.settingsText}>서버 및 앱 설정</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Pressable style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  drawer: {
    width: '82%',
    maxWidth: 330,
    backgroundColor: COLORS.surface,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingHorizontal: 14,
  },
  backdrop: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  iconBtn: {
    padding: 4,
  },
  newChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.accentBlue,
    borderRadius: 24,
    paddingVertical: 11,
    marginBottom: 14,
  },
  newChatText: {
    color: '#0D0E12',
    fontSize: 15,
    fontWeight: '700',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    padding: 0,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  list: {
    flex: 1,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 24,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    marginBottom: 4,
  },
  sessionRowActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  sessionMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 8,
  },
  sessionTitle: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 14,
  },
  sessionTitleActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  renameInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.accentBlue,
    paddingVertical: 2,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 12,
    gap: 10,
  },
  serverInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.success,
  },
  serverUrl: {
    flex: 1,
    color: COLORS.textMuted,
    fontSize: 12,
  },
  settingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  settingsText: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '600',
  },
});
