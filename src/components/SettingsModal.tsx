import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fetchAvailableModels } from '../services/aiClient';
import {
  checkLatestGithubRelease,
  getCurrentAppVersion,
  UpdateCheckResult,
} from '../services/updateService';
import { COLORS } from '../theme';
import { AppSettings, BackendType, ModelInfo } from '../types/chat';

interface Props {
  visible: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings, models?: ModelInfo[]) => void;
}

export const SettingsModal: React.FC<Props> = ({
  visible,
  settings,
  onClose,
  onSave,
}) => {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [fetchedModels, setFetchedModels] = useState<ModelInfo[]>([]);
  const [showGuide, setShowGuide] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(
    null
  );
  const [updateError, setUpdateError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setDraft(settings);
      setTestResult(null);
      setUpdateResult(null);
      setUpdateError(null);
    }
  }, [visible, settings]);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const models = await fetchAvailableModels(draft);
      setFetchedModels(models);
      setTestResult({
        ok: true,
        message: `연결 성공! 모델 ${models.length}개를 불러왔습니다.`,
      });
      if (
        models.length > 0 &&
        !models.some((m) => m.id === draft.selectedModel)
      ) {
        const preferred =
          models.find((m) => m.id.toLowerCase().includes('gemma')) ?? models[0];
        setDraft((prev) => ({ ...prev, selectedModel: preferred.id }));
      }
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : '연결에 실패했습니다.',
      });
    } finally {
      setTesting(false);
    }
  };

  const applyPreset = (backendType: BackendType, baseUrl: string) => {
    setDraft((prev) => ({ ...prev, backendType, baseUrl }));
    setTestResult(null);
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateResult(null);
    setUpdateError(null);
    try {
      const result = await checkLatestGithubRelease(draft.githubRepo);
      setUpdateResult(result);
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : '업데이트 확인에 실패했습니다.'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleSave = () => {
    onSave(
      {
        ...draft,
        baseUrl: draft.baseUrl.trim(),
        apiKey: draft.apiKey.trim(),
        selectedModel: draft.selectedModel.trim() || 'gemma4:12b',
        sttEndpoint: draft.sttEndpoint.trim(),
        githubRepo: draft.githubRepo.trim(),
      },
      fetchedModels.length > 0 ? fetchedModels : undefined
    );
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerBtn}>
            <Ionicons name="close" size={24} color={COLORS.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>서버 및 앱 설정</Text>
          <TouchableOpacity onPress={handleSave} style={styles.saveBtn}>
            <Text style={styles.saveText}>저장</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.sectionTitle}>백엔드 방식</Text>
          <View style={styles.segment}>
            <TouchableOpacity
              onPress={() =>
                setDraft((p) => ({ ...p, backendType: 'ollama' }))
              }
              style={[
                styles.segmentItem,
                draft.backendType === 'ollama' && styles.segmentItemActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  draft.backendType === 'ollama' && styles.segmentTextActive,
                ]}
              >
                Ollama 직접 연결
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                setDraft((p) => ({ ...p, backendType: 'openai' }))
              }
              style={[
                styles.segmentItem,
                draft.backendType === 'openai' && styles.segmentItemActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  draft.backendType === 'openai' && styles.segmentTextActive,
                ]}
              >
                Open WebUI / OpenAI
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>빠른 주소 프리셋 (예시)</Text>
          <View style={styles.presetRow}>
            <TouchableOpacity
              onPress={() =>
                applyPreset('ollama', 'https://my-pc.tailnet.ts.net')
              }
              style={styles.presetChip}
            >
              <Text style={styles.presetText}>Tailscale HTTPS</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => applyPreset('ollama', 'http://100.80.25.100:11434')}
              style={styles.presetChip}
            >
              <Text style={styles.presetText}>Tailscale IP (Ollama)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => applyPreset('openai', 'http://100.80.25.100:3000')}
              style={styles.presetChip}
            >
              <Text style={styles.presetText}>Open WebUI (:3000)</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>PC 서버 주소 (Base URL)</Text>
          <TextInput
            value={draft.baseUrl}
            onChangeText={(v) => setDraft((p) => ({ ...p, baseUrl: v }))}
            placeholder="https://내PC.tailnet.ts.net 또는 http://100.x.x.x:11434"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={styles.input}
          />

          {draft.backendType === 'openai' && (
            <>
              <Text style={styles.label}>
                Open WebUI API 키 (프로필 → 계정 → API Key)
              </Text>
              <TextInput
                value={draft.apiKey}
                onChangeText={(v) => setDraft((p) => ({ ...p, apiKey: v }))}
                placeholder="sk-... (필요 시 입력)"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={styles.input}
              />
            </>
          )}

          <TouchableOpacity
            onPress={handleTestConnection}
            disabled={testing}
            style={styles.testBtn}
          >
            {testing ? (
              <ActivityIndicator size="small" color="#0D0E12" />
            ) : (
              <Ionicons name="pulse" size={18} color="#0D0E12" />
            )}
            <Text style={styles.testBtnText}>
              {testing ? '연결 확인 중...' : '연결 테스트 및 모델 불러오기'}
            </Text>
          </TouchableOpacity>

          {testResult && (
            <View
              style={[
                styles.resultBox,
                testResult.ok ? styles.resultOk : styles.resultErr,
              ]}
            >
              <Text
                style={[
                  styles.resultText,
                  { color: testResult.ok ? COLORS.success : COLORS.danger },
                ]}
              >
                {testResult.message}
              </Text>
            </View>
          )}

          <Text style={styles.label}>기본 모델 (예: gemma4:latest)</Text>
          <TextInput
            value={draft.selectedModel}
            onChangeText={(v) => setDraft((p) => ({ ...p, selectedModel: v }))}
            placeholder="gemma4:latest"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          {fetchedModels.length > 0 && (
            <View style={styles.modelChips}>
              {fetchedModels.map((m) => {
                const active = m.id === draft.selectedModel;
                return (
                  <TouchableOpacity
                    key={m.id}
                    onPress={() =>
                      setDraft((p) => ({ ...p, selectedModel: m.id }))
                    }
                    style={[
                      styles.modelChip,
                      active && styles.modelChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.modelChipText,
                        active && styles.modelChipTextActive,
                      ]}
                    >
                      {m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <Text style={styles.sectionTitle}>대화 및 음성 옵션</Text>

          <Text style={styles.label}>시스템 프롬프트</Text>
          <TextInput
            value={draft.systemPrompt}
            onChangeText={(v) => setDraft((p) => ({ ...p, systemPrompt: v }))}
            multiline
            style={[styles.input, styles.textArea]}
          />

          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.switchTitle}>창의성 (Temperature)</Text>
              <Text style={styles.switchDesc}>
                낮을수록 정확하고 높을수록 창의적 ({draft.temperature.toFixed(1)})
              </Text>
            </View>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() =>
                  setDraft((p) => ({
                    ...p,
                    temperature: Math.max(
                      0,
                      Number((p.temperature - 0.1).toFixed(1))
                    ),
                  }))
                }
                style={styles.stepBtn}
              >
                <Text style={styles.stepText}>-</Text>
              </TouchableOpacity>
              <Text style={styles.stepVal}>{draft.temperature.toFixed(1)}</Text>
              <TouchableOpacity
                onPress={() =>
                  setDraft((p) => ({
                    ...p,
                    temperature: Math.min(
                      1.5,
                      Number((p.temperature + 0.1).toFixed(1))
                    ),
                  }))
                }
                style={styles.stepBtn}
              >
                <Text style={styles.stepText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.switchTitle}>응답 자동 음성 읽기 (TTS)</Text>
              <Text style={styles.switchDesc}>
                AI 답변이 완료되면 자동으로 소리 내어 읽습니다
              </Text>
            </View>
            <Switch
              value={draft.autoSpeak}
              onValueChange={(v) => setDraft((p) => ({ ...p, autoSpeak: v }))}
              trackColor={{ false: COLORS.border, true: COLORS.accentBlue }}
            />
          </View>

          <Text style={styles.label}>음성 인식/출력 언어</Text>
          <View style={styles.segment}>
            <TouchableOpacity
              onPress={() =>
                setDraft((p) => ({ ...p, speechLanguage: 'ko-KR' }))
              }
              style={[
                styles.segmentItem,
                draft.speechLanguage === 'ko-KR' && styles.segmentItemActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  draft.speechLanguage === 'ko-KR' &&
                    styles.segmentTextActive,
                ]}
              >
                한국어 (ko-KR)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                setDraft((p) => ({ ...p, speechLanguage: 'en-US' }))
              }
              style={[
                styles.segmentItem,
                draft.speechLanguage === 'en-US' && styles.segmentItemActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  draft.speechLanguage === 'en-US' &&
                    styles.segmentTextActive,
                ]}
              >
                English (en-US)
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>
            Whisper STT URL (선택, Open WebUI 음성 녹음 변환용)
          </Text>
          <TextInput
            value={draft.sttEndpoint}
            onChangeText={(v) => setDraft((p) => ({ ...p, sttEndpoint: v }))}
            placeholder="비워두면 서버 주소의 /api/v1/audio/transcriptions 사용"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <Text style={[styles.sectionTitle, { marginTop: 22 }]}>
            앱 버전 및 GitHub APK 업데이트
          </Text>
          <View style={styles.versionRow}>
            <Text style={styles.switchTitle}>현재 설치 버전</Text>
            <Text style={styles.versionBadge}>v{getCurrentAppVersion()}</Text>
          </View>

          <Text style={styles.label}>
            GitHub 저장소 (예: 내아이디/odan-ai 또는 GitHub URL)
          </Text>
          <TextInput
            value={draft.githubRepo}
            onChangeText={(v) => setDraft((p) => ({ ...p, githubRepo: v }))}
            placeholder="username/odan-ai"
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <TouchableOpacity
            onPress={handleCheckUpdate}
            disabled={checkingUpdate}
            style={styles.updateCheckBtn}
          >
            {checkingUpdate ? (
              <ActivityIndicator size="small" color={COLORS.accentBlue} />
            ) : (
              <Ionicons
                name="cloud-download-outline"
                size={18}
                color={COLORS.accentBlue}
              />
            )}
            <Text style={styles.updateCheckText}>
              {checkingUpdate
                ? '릴리스 확인 중...'
                : 'GitHub에서 새 버전 확인'}
            </Text>
          </TouchableOpacity>

          {updateError && (
            <View style={[styles.resultBox, styles.resultErr]}>
              <Text style={[styles.resultText, { color: COLORS.danger }]}>
                {updateError}
              </Text>
            </View>
          )}

          {updateResult && (
            <View
              style={[
                styles.resultBox,
                updateResult.hasUpdate ? styles.resultOk : styles.resultNeutral,
              ]}
            >
              <Text
                style={[
                  styles.resultText,
                  {
                    color: updateResult.hasUpdate
                      ? COLORS.success
                      : COLORS.textSecondary,
                  },
                ]}
              >
                {updateResult.hasUpdate
                  ? `새 버전 v${updateResult.latestVersion} 이(가) 있습니다!`
                  : `현재 최신 버전(v${updateResult.currentVersion})을 사용 중입니다.`}
              </Text>
              {updateResult.hasUpdate &&
                Boolean(updateResult.apkUrl || updateResult.releaseUrl) && (
                  <TouchableOpacity
                    onPress={() => {
                      const target =
                        updateResult.apkUrl || updateResult.releaseUrl;
                      if (target) {
                        Linking.openURL(target).catch(() => {});
                      }
                    }}
                    style={styles.downloadApkBtn}
                  >
                    <Ionicons name="download" size={16} color="#0D0E12" />
                    <Text style={styles.downloadApkText}>
                      {updateResult.apkUrl
                        ? `APK 다운로드 (v${updateResult.latestVersion})`
                        : '릴리스 페이지 열기'}
                    </Text>
                  </TouchableOpacity>
                )}
            </View>
          )}

          <TouchableOpacity
            onPress={() => setShowGuide((prev) => !prev)}
            style={styles.guideHeader}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={18}
              color={COLORS.accentBlue}
            />
            <Text style={styles.guideTitle}>
              Tailscale 외부(LTE/5G) 접속 방법 보기
            </Text>
            <Ionicons
              name={showGuide ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={COLORS.textSecondary}
            />
          </TouchableOpacity>

          {showGuide && (
            <View style={styles.guideBox}>
              <Text style={styles.guideText}>
                1. 스마트폰과 PC 모두 같은 Tailscale 계정에 로그인해 켜둡니다.{'\n'}
                2. PC 터미널에서 아래 명령어 중 하나를 실행하면 내 Tailnet 전용 HTTPS 주소가 열립니다:{'\n'}
                • Ollama 직접 연결: tailscale serve --bg 11434{'\n'}
                • Open WebUI 연결: tailscale serve --bg 3000 (또는 8080){'\n'}
                3. 출력되는 https://내PC.tailnet.ts.net 주소를 위 Base URL에 입력하고 [연결 테스트]를 누르면 집 밖에서도 암호화되어 안전하게 접속됩니다.
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerBtn: {
    padding: 4,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  saveBtn: {
    backgroundColor: COLORS.accentBlue,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
  },
  saveText: {
    color: '#0D0E12',
    fontWeight: '700',
    fontSize: 13.5,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 42,
  },
  sectionTitle: {
    color: COLORS.accentBlue,
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 10,
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    marginTop: 12,
    marginBottom: 6,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 9,
  },
  segmentItemActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  segmentText: {
    color: COLORS.textMuted,
    fontSize: 13.5,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  input: {
    backgroundColor: COLORS.surface,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  textArea: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accentBlue,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 14,
  },
  testBtnText: {
    color: '#0D0E12',
    fontWeight: '700',
    fontSize: 14.5,
  },
  resultBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  resultOk: {
    backgroundColor: 'rgba(129, 201, 149, 0.1)',
    borderColor: 'rgba(129, 201, 149, 0.35)',
  },
  resultErr: {
    backgroundColor: 'rgba(242, 139, 130, 0.1)',
    borderColor: 'rgba(242, 139, 130, 0.35)',
  },
  resultText: {
    fontSize: 13,
    lineHeight: 19,
  },
  modelChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    marginBottom: 8,
  },
  modelChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  modelChipActive: {
    borderColor: COLORS.accentBlue,
    backgroundColor: 'rgba(138, 180, 248, 0.14)',
  },
  modelChipText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
  },
  modelChipTextActive: {
    color: COLORS.accentBlue,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  switchTitle: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '600',
  },
  switchDesc: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    color: COLORS.accentBlue,
    fontSize: 18,
    fontWeight: '700',
  },
  stepVal: {
    color: COLORS.textPrimary,
    fontSize: 14,
    minWidth: 28,
    textAlign: 'center',
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  guideTitle: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  guideBox: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceElevated,
  },
  guideText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 21,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  versionBadge: {
    color: COLORS.accentBlue,
    backgroundColor: 'rgba(138, 180, 248, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    fontSize: 13,
    fontWeight: '700',
  },
  updateCheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 12,
  },
  updateCheckText: {
    color: COLORS.accentBlue,
    fontSize: 14,
    fontWeight: '600',
  },
  resultNeutral: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  downloadApkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.success,
    borderRadius: 10,
    paddingVertical: 9,
    marginTop: 10,
  },
  downloadApkText: {
    color: '#0D0E12',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
