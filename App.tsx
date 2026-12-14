import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ChatBubble } from './src/components/ChatBubble';
import { ComposerBar } from './src/components/ComposerBar';
import { DrawerSidebar } from './src/components/DrawerSidebar';
import { ModelPickerModal } from './src/components/ModelPickerModal';
import { SettingsModal } from './src/components/SettingsModal';
import {
  fetchAvailableModels,
  StreamHandle,
  streamChatCompletion,
} from './src/services/aiClient';
import { speakText, stopSpeaking } from './src/services/speechService';
import {
  createId,
  DEFAULT_SETTINGS,
  deriveSessionTitle,
  loadSessions,
  loadSettings,
  saveSessions,
  saveSettings,
} from './src/services/storage';
import {
  checkLatestGithubRelease,
  UpdateCheckResult,
} from './src/services/updateService';
import { COLORS } from './src/theme';
import {
  AppSettings,
  Attachment,
  ChatMessage,
  ChatSession,
  ModelInfo,
} from './src/types/chat';

const STARTER_PROMPTS = [
  '오늘 할 일 우선순위를 깔끔하게 정리해줘',
  'Python으로 간단한 웹 스크래퍼 예제 짜줘',
  '이 내용을 친절한 비즈니스 이메일로 다듬어줘',
  'Gemma 4 로컬 AI 활용 꿀팁 5가지 알려줘',
];

function MainScreen() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  const [streamingSessionId, setStreamingSessionId] = useState<string | null>(
    null
  );
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(
    null
  );
  const [availableUpdate, setAvailableUpdate] =
    useState<UpdateCheckResult | null>(null);

  const streamRef = useRef<StreamHandle | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const sessionsRef = useRef<ChatSession[]>([]);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  const refreshModels = useCallback(async (targetSettings: AppSettings) => {
    if (
      !targetSettings.baseUrl ||
      targetSettings.baseUrl.includes('your-pc.tailnet.ts.net')
    ) {
      return;
    }
    setModelsLoading(true);
    setModelsError(null);
    try {
      const list = await fetchAvailableModels(targetSettings);
      setModels(list);
    } catch (err) {
      setModelsError(
        err instanceof Error ? err.message : '모델 목록 조회 실패'
      );
    } finally {
      setModelsLoading(false);
    }
  }, []);

  const checkUpdateSilently = useCallback((repo: string) => {
    if (!repo.trim()) {
      setAvailableUpdate(null);
      return;
    }
    checkLatestGithubRelease(repo)
      .then((res) => {
        setAvailableUpdate(res.hasUpdate ? res : null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedSettings, loadedSessions] = await Promise.all([
        loadSettings(),
        loadSessions(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setSessions(loadedSessions);
      if (loadedSessions.length > 0) {
        setActiveSessionId(loadedSessions[0].id);
      }
      refreshModels(loadedSettings);
      checkUpdateSilently(loadedSettings.githubRepo);
    })();
    return () => {
      mounted = false;
      streamRef.current?.abort();
      stopSpeaking();
    };
  }, [refreshModels, checkUpdateSilently]);

  const persistSessions = useCallback((next: ChatSession[]) => {
    setSessions(next);
    saveSessions(next).catch(() => {});
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const isStreaming = streamingSessionId !== null;
  const needsSetup =
    !settings.baseUrl || settings.baseUrl.includes('your-pc.tailnet.ts.net');

  const handleNewChat = () => {
    if (isStreaming) return;
    stopSpeaking();
    setSpeakingMessageId(null);
    setActiveSessionId(null);
  };

  const handleToggleSpeak = (msg: ChatMessage) => {
    if (speakingMessageId === msg.id) {
      stopSpeaking();
      setSpeakingMessageId(null);
      return;
    }
    setSpeakingMessageId(msg.id);
    speakText(msg.content, settings.speechLanguage, {
      onDone: () => setSpeakingMessageId(null),
      onError: () => setSpeakingMessageId(null),
    });
  };

  const runCompletion = useCallback(
    (
      targetSessionId: string,
      historyBeforeAssistant: ChatMessage[],
      assistantMsgId: string,
      currentSettings: AppSettings
    ) => {
      setStreamingSessionId(targetSessionId);
      let fullContent = '';

      streamRef.current = streamChatCompletion(
        historyBeforeAssistant,
        currentSettings,
        {
          onDelta: (delta, thinkingDelta) => {
            if (delta) fullContent += delta;
            setSessions((prev) =>
              prev.map((session) => {
                if (session.id !== targetSessionId) return session;
                return {
                  ...session,
                  updatedAt: Date.now(),
                  messages: session.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: m.content + delta,
                          thinking: thinkingDelta
                            ? (m.thinking ?? '') + thinkingDelta
                            : m.thinking,
                        }
                      : m
                  ),
                };
              })
            );
          },
          onComplete: (stats) => {
            setStreamingSessionId(null);
            streamRef.current = null;
            setSessions((prev) => {
              const updated = prev.map((session) => {
                if (session.id !== targetSessionId) return session;
                return {
                  ...session,
                  updatedAt: Date.now(),
                  messages: session.messages.map((m) =>
                    m.id === assistantMsgId ? { ...m, stats } : m
                  ),
                };
              });
              saveSessions(updated).catch(() => {});
              return updated;
            });

            if (currentSettings.autoSpeak && fullContent.trim()) {
              setSpeakingMessageId(assistantMsgId);
              speakText(fullContent, currentSettings.speechLanguage, {
                onDone: () => setSpeakingMessageId(null),
                onError: () => setSpeakingMessageId(null),
              });
            }
          },
          onError: (err) => {
            setStreamingSessionId(null);
            streamRef.current = null;
            setSessions((prev) => {
              const updated = prev.map((session) => {
                if (session.id !== targetSessionId) return session;
                return {
                  ...session,
                  updatedAt: Date.now(),
                  messages: session.messages.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          content: m.content
                            ? `${m.content}\n\n[${err.message}]`
                            : err.message,
                          isError: !m.content,
                        }
                      : m
                  ),
                };
              });
              saveSessions(updated).catch(() => {});
              return updated;
            });
          },
        }
      );
    },
    []
  );

  const handleSend = (text: string, images: Attachment[]) => {
    if (isStreaming) return;
    stopSpeaking();
    setSpeakingMessageId(null);

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: createId('msg'),
      role: 'user',
      content: text,
      images: images.length > 0 ? images : undefined,
      createdAt: now,
    };

    const assistantMsg: ChatMessage = {
      id: createId('msg'),
      role: 'assistant',
      content: '',
      createdAt: now + 1,
      model: settings.selectedModel,
    };

    let targetSessionId = activeSessionId;
    let historyForApi: ChatMessage[] = [];
    let nextSessions: ChatSession[];

    if (!targetSessionId) {
      targetSessionId = createId('chat');
      const newSession: ChatSession = {
        id: targetSessionId,
        title: deriveSessionTitle(text || '이미지 질문'),
        model: settings.selectedModel,
        createdAt: now,
        updatedAt: now,
        messages: [userMsg, assistantMsg],
      };
      historyForApi = [userMsg];
      nextSessions = [newSession, ...sessionsRef.current];
      setActiveSessionId(targetSessionId);
    } else {
      const existing = sessionsRef.current.find(
        (s) => s.id === targetSessionId
      );
      const prevMessages = existing?.messages ?? [];
      historyForApi = [...prevMessages, userMsg];
      nextSessions = sessionsRef.current.map((s) => {
        if (s.id !== targetSessionId) return s;
        return {
          ...s,
          title:
            s.messages.length === 0
              ? deriveSessionTitle(text || '이미지 질문')
              : s.title,
          model: settings.selectedModel,
          updatedAt: now,
          messages: [...prevMessages, userMsg, assistantMsg],
        };
      });
    }

    persistSessions(nextSessions);
    runCompletion(targetSessionId, historyForApi, assistantMsg.id, settings);

    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);
  };

  const handleStop = () => {
    streamRef.current?.abort();
    streamRef.current = null;
    setStreamingSessionId(null);
    saveSessions(sessionsRef.current).catch(() => {});
  };

  const handleRegenerate = () => {
    if (!activeSession || isStreaming) return;
    const msgs = activeSession.messages;
    if (msgs.length === 0) return;

    const last = msgs[msgs.length - 1];
    const baseMessages =
      last.role === 'assistant' ? msgs.slice(0, -1) : [...msgs];
    if (baseMessages.length === 0) return;

    const newAssistantMsg: ChatMessage = {
      id: createId('msg'),
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      model: settings.selectedModel,
    };

    const nextSessions = sessionsRef.current.map((s) =>
      s.id === activeSession.id
        ? {
            ...s,
            updatedAt: Date.now(),
            messages: [...baseMessages, newAssistantMsg],
          }
        : s
    );

    persistSessions(nextSessions);
    runCompletion(
      activeSession.id,
      baseMessages,
      newAssistantMsg.id,
      settings
    );
  };

  const handleSaveSettings = (
    next: AppSettings,
    fetchedModels?: ModelInfo[]
  ) => {
    setSettings(next);
    saveSettings(next).catch(() => {});
    if (fetchedModels) {
      setModels(fetchedModels);
      setModelsError(null);
    } else {
      refreshModels(next);
    }
    checkUpdateSilently(next.githubRepo);
  };

  const handleDeleteSession = (sessionId: string) => {
    const next = sessions.filter((s) => s.id !== sessionId);
    persistSessions(next);
    if (activeSessionId === sessionId) {
      setActiveSessionId(next[0]?.id ?? null);
    }
  };

  const handleRenameSession = (sessionId: string, newTitle: string) => {
    const next = sessions.map((s) =>
      s.id === sessionId ? { ...s, title: newTitle } : s
    );
    persistSessions(next);
  };

  const messages = activeSession?.messages ?? [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      {/* Top Gemini-style Navigation Bar */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => setDrawerOpen(true)}
          style={styles.headerIconBtn}
          accessibilityLabel="대화 목록 열기"
        >
          <Ionicons name="menu" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setModelPickerOpen(true)}
          style={styles.modelPill}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={[COLORS.accentBlue, COLORS.accentPurple]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.pillDot}
          />
          <Text numberOfLines={1} style={styles.modelPillText}>
            {settings.selectedModel}
          </Text>
          <Ionicons
            name="chevron-down"
            size={15}
            color={COLORS.textSecondary}
          />
        </TouchableOpacity>

        <View style={styles.headerRight}>
          <TouchableOpacity
            onPress={handleNewChat}
            style={styles.headerIconBtn}
            accessibilityLabel="새 채팅"
          >
            <Ionicons
              name="create-outline"
              size={22}
              color={COLORS.textPrimary}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setSettingsOpen(true)}
            style={styles.headerIconBtn}
            accessibilityLabel="설정"
          >
            <Ionicons
              name="settings-outline"
              size={22}
              color={COLORS.textPrimary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {availableUpdate && (
        <View style={styles.updateBar}>
          <TouchableOpacity
            onPress={() => {
              const target =
                availableUpdate.apkUrl || availableUpdate.releaseUrl;
              if (target) {
                Linking.openURL(target).catch(() => {});
              }
            }}
            style={styles.updateBarMain}
            activeOpacity={0.8}
          >
            <Ionicons
              name="cloud-download-outline"
              size={16}
              color={COLORS.success}
            />
            <Text style={styles.updateBarText}>
              새 버전 v{availableUpdate.latestVersion} 출시 · 눌러서 업데이트
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setAvailableUpdate(null)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close" size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {messages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <LinearGradient
              colors={[COLORS.accentBlue, COLORS.accentPurple]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroBadge}
            >
              <Ionicons name="sparkles" size={28} color="#0D0E12" />
            </LinearGradient>
            <Text style={styles.heroTitle}>안녕하세요!</Text>
            <Text style={styles.heroSubtitle}>
              내 PC의 Gemma 4 로컬 AI와 토큰 제한 없이 대화해 보세요.
            </Text>

            {needsSetup && (
              <TouchableOpacity
                onPress={() => setSettingsOpen(true)}
                style={styles.setupBanner}
              >
                <Ionicons
                  name="link-outline"
                  size={18}
                  color={COLORS.accentBlue}
                />
                <Text style={styles.setupBannerText}>
                  먼저 Tailscale PC 서버 주소를 설정하세요 →
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.starterGrid}>
              {STARTER_PROMPTS.map((prompt) => (
                <TouchableOpacity
                  key={prompt}
                  onPress={() => handleSend(prompt, [])}
                  style={styles.starterCard}
                  activeOpacity={0.78}
                >
                  <Text style={styles.starterText}>{prompt}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={() => {
              if (isStreaming) {
                listRef.current?.scrollToEnd({ animated: false });
              }
            }}
            renderItem={({ item, index }) => {
              const isLast = index === messages.length - 1;
              return (
                <ChatBubble
                  message={item}
                  isStreaming={isStreaming && isLast && item.role === 'assistant'}
                  isSpeaking={speakingMessageId === item.id}
                  onToggleSpeak={handleToggleSpeak}
                  canRegenerate={isLast && item.role === 'assistant'}
                  onRegenerate={handleRegenerate}
                />
              );
            }}
          />
        )}

        <ComposerBar
          settings={settings}
          isStreaming={isStreaming}
          onSend={handleSend}
          onStop={handleStop}
        />
      </KeyboardAvoidingView>

      <DrawerSidebar
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        settings={settings}
        onSelectSession={(id) => {
          if (!isStreaming) {
            stopSpeaking();
            setSpeakingMessageId(null);
            setActiveSessionId(id);
          }
        }}
        onNewChat={handleNewChat}
        onDeleteSession={handleDeleteSession}
        onRenameSession={handleRenameSession}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <ModelPickerModal
        visible={modelPickerOpen}
        onClose={() => setModelPickerOpen(false)}
        selectedModel={settings.selectedModel}
        models={models}
        loading={modelsLoading}
        error={modelsError}
        onRefresh={() => refreshModels(settings)}
        onSelectModel={(modelId) => {
          const next = { ...settings, selectedModel: modelId };
          setSettings(next);
          saveSettings(next).catch(() => {});
        }}
      />

      <SettingsModal
        visible={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    maxWidth: '55%',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pillDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  modelPillText: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  heroBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 8,
  },
  heroSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 14.5,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 22,
  },
  setupBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(138, 180, 248, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(138, 180, 248, 0.4)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 20,
  },
  setupBannerText: {
    color: COLORS.accentBlue,
    fontSize: 13.5,
    fontWeight: '600',
  },
  starterGrid: {
    width: '100%',
    gap: 10,
  },
  starterCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 13,
  },
  starterText: {
    color: COLORS.textPrimary,
    fontSize: 14,
  },
  listContent: {
    paddingTop: 14,
    paddingBottom: 16,
  },
  updateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(129, 201, 149, 0.12)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(129, 201, 149, 0.3)',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  updateBarMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  updateBarText: {
    color: COLORS.success,
    fontSize: 13,
    fontWeight: '600',
  },
});
