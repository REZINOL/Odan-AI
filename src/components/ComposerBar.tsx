import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { transcribeAudioFile } from '../services/aiClient';
import { getNativeSpeechModule } from '../services/speechService';
import { createId } from '../services/storage';
import { COLORS } from '../theme';
import { AppSettings, Attachment } from '../types/chat';

interface Props {
  settings: AppSettings;
  isStreaming: boolean;
  onSend: (text: string, images: Attachment[]) => void;
  onStop: () => void;
}

export const ComposerBar: React.FC<Props> = ({
  settings,
  isStreaming,
  onSend,
  onStop,
}) => {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingMode, setRecordingMode] = useState<'native' | 'audio' | null>(
    null
  );

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const nativeSubsRef = useRef<Array<{ remove: () => void }>>([]);
  const webRecognitionRef = useRef<{ stop: () => void } | null>(null);
  const baseTextRef = useRef('');

  useEffect(() => {
    return () => {
      nativeSubsRef.current.forEach((s) => s.remove());
      nativeSubsRef.current = [];
      webRecognitionRef.current?.stop();
    };
  }, []);

  const addPickedAssets = (assets: ImagePicker.ImagePickerAsset[]) => {
    const next: Attachment[] = [];
    for (const asset of assets) {
      if (!asset.base64) continue;
      next.push({
        id: createId('img'),
        uri: asset.uri,
        base64: asset.base64,
        mimeType: asset.mimeType || 'image/jpeg',
        width: asset.width,
        height: asset.height,
      });
    }
    if (next.length > 0) {
      setAttachments((prev) => [...prev, ...next].slice(0, 4));
    }
  };

  const handlePickGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('권한 필요', '사진을 첨부하려면 갤러리 접근 권한이 필요합니다.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 4,
      quality: 0.72,
      base64: true,
    });

    if (!result.canceled && result.assets.length > 0) {
      addPickedAssets(result.assets);
    }
  };

  const handleTakePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('권한 필요', '사진을 촬영하려면 카메라 접근 권한이 필요합니다.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.72,
      base64: true,
    });

    if (!result.canceled && result.assets.length > 0) {
      addPickedAssets(result.assets);
    }
  };

  const cleanupNativeListeners = () => {
    nativeSubsRef.current.forEach((s) => s.remove());
    nativeSubsRef.current = [];
  };

  const startVoiceInput = async () => {
    if (isListening) {
      await stopVoiceInput();
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    // 1) Web Speech API when running in browser
    if (Platform.OS === 'web') {
      const g = globalThis as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      };
      const RecognitionCtor = g.SpeechRecognition || g.webkitSpeechRecognition;
      if (RecognitionCtor) {
        baseTextRef.current = text;
        const rec = new RecognitionCtor();
        rec.lang = settings.speechLanguage || 'ko-KR';
        rec.interimResults = true;
        rec.onresult = (event) => {
          const joined = Array.from(event.results)
            .map((r) => r[0]?.transcript ?? '')
            .join(' ')
            .trim();
          const prefix = baseTextRef.current ? `${baseTextRef.current} ` : '';
          setText(`${prefix}${joined}`);
        };
        rec.onerror = () => setIsListening(false);
        rec.onend = () => setIsListening(false);
        webRecognitionRef.current = rec;
        setRecordingMode('native');
        setIsListening(true);
        rec.start();
        return;
      }
    }

    // 2) On-device native STT (available in standalone APK / IPA / Dev Build)
    const nativeSpeech = getNativeSpeechModule();
    if (nativeSpeech) {
      const mod = nativeSpeech.ExpoSpeechRecognitionModule;
      const perm = await mod.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('권한 필요', '음성 인식을 위해 마이크 권한이 필요합니다.');
        return;
      }

      baseTextRef.current = text;
      cleanupNativeListeners();

      nativeSubsRef.current = [
        mod.addListener('result', (event) => {
          const results = event.results as
            | Array<{ transcript?: string }>
            | undefined;
          const transcript = results?.[0]?.transcript ?? '';
          if (transcript) {
            const prefix = baseTextRef.current ? `${baseTextRef.current} ` : '';
            setText(`${prefix}${transcript}`);
          }
        }),
        mod.addListener('end', () => {
          setIsListening(false);
          setRecordingMode(null);
          cleanupNativeListeners();
        }),
        mod.addListener('error', () => {
          setIsListening(false);
          setRecordingMode(null);
          cleanupNativeListeners();
        }),
      ];

      setRecordingMode('native');
      setIsListening(true);
      mod.start({
        lang: settings.speechLanguage || 'ko-KR',
        interimResults: true,
        continuous: false,
      });
      return;
    }

    // 3) Fallback in Expo Go: record audio via expo-audio and transcribe via Open WebUI / Whisper STT
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('권한 필요', '녹음을 위해 마이크 권한이 필요합니다.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setRecordingMode('audio');
      setIsListening(true);
    } catch (err) {
      Alert.alert(
        '음성 입력 안내',
        err instanceof Error
          ? err.message
          : '마이크 녹음을 시작할 수 없습니다. 키보드의 마이크 받아쓰기를 이용해 보세요.'
      );
    }
  };

  const stopVoiceInput = async () => {
    if (recordingMode === 'native') {
      if (Platform.OS === 'web') {
        webRecognitionRef.current?.stop();
      } else {
        getNativeSpeechModule()?.ExpoSpeechRecognitionModule.stop();
      }
      setIsListening(false);
      setRecordingMode(null);
      return;
    }

    if (recordingMode === 'audio') {
      setIsListening(false);
      setRecordingMode(null);
      try {
        await audioRecorder.stop();
        await setAudioModeAsync({ allowsRecording: false });
        const uri = audioRecorder.uri;
        if (!uri) return;

        setIsTranscribing(true);
        const transcript = await transcribeAudioFile(uri, settings);
        if (transcript) {
          setText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      } catch (err) {
        Alert.alert(
          '음성 변환 실패',
          err instanceof Error
            ? err.message
            : 'Open WebUI Whisper STT 연결에 실패했습니다. Expo Go에서는 키보드 마이크 버튼을 바로 사용할 수도 있습니다.'
        );
      } finally {
        setIsTranscribing(false);
      }
    }
  };

  const canSend =
    !isStreaming && (Boolean(text.trim()) || attachments.length > 0);

  const handleSendPress = () => {
    if (isStreaming) {
      onStop();
      return;
    }
    if (!canSend) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSend(text.trim(), attachments);
    setText('');
    setAttachments([]);
  };

  return (
    <View style={styles.wrapper}>
      {attachments.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.previewStrip}
        >
          {attachments.map((img) => (
            <View key={img.id} style={styles.previewCard}>
              <Image source={{ uri: img.uri }} style={styles.previewImg} />
              <TouchableOpacity
                onPress={() =>
                  setAttachments((prev) => prev.filter((p) => p.id !== img.id))
                }
                style={styles.removeBadge}
              >
                <Ionicons name="close" size={13} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      {isListening && (
        <View style={styles.listeningBanner}>
          <View style={styles.pulseDot} />
          <Text style={styles.listeningText}>
            {recordingMode === 'audio'
              ? '음성 녹음 중... 완료하려면 마이크를 다시 누르세요'
              : '듣고 있습니다... 말씀하세요'}
          </Text>
        </View>
      )}

      <View style={styles.pill}>
        <TouchableOpacity
          onPress={handlePickGallery}
          style={styles.toolBtn}
          accessibilityLabel="이미지 첨부"
        >
          <Ionicons name="image-outline" size={22} color={COLORS.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleTakePhoto}
          style={styles.toolBtn}
          accessibilityLabel="카메라 촬영"
        >
          <Ionicons name="camera-outline" size={22} color={COLORS.textSecondary} />
        </TouchableOpacity>

        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Gemma 4에게 물어보세요..."
          placeholderTextColor={COLORS.textMuted}
          multiline
          maxLength={8000}
          style={styles.input}
        />

        <TouchableOpacity
          onPress={startVoiceInput}
          disabled={isTranscribing}
          style={[styles.toolBtn, isListening && styles.micActiveBtn]}
          accessibilityLabel="음성 입력"
        >
          {isTranscribing ? (
            <ActivityIndicator size="small" color={COLORS.accentBlue} />
          ) : (
            <Ionicons
              name={isListening ? 'stop-circle' : 'mic-outline'}
              size={22}
              color={isListening ? COLORS.danger : COLORS.textSecondary}
            />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleSendPress}
          disabled={!isStreaming && !canSend}
          style={[
            styles.sendBtn,
            isStreaming
              ? styles.stopBtn
              : canSend
                ? styles.sendBtnActive
                : styles.sendBtnDisabled,
          ]}
          accessibilityLabel={isStreaming ? '생성 중지' : '전송'}
        >
          <Ionicons
            name={isStreaming ? 'stop' : 'arrow-up'}
            size={19}
            color={isStreaming || canSend ? '#0D0E12' : COLORS.textMuted}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: COLORS.bg,
  },
  previewStrip: {
    gap: 10,
    paddingBottom: 10,
    paddingHorizontal: 4,
  },
  previewCard: {
    position: 'relative',
  },
  previewImg: {
    width: 68,
    height: 68,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  removeBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2B2F3D',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.bg,
  },
  listeningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(242, 139, 130, 0.12)',
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
  },
  listeningText: {
    color: COLORS.danger,
    fontSize: 12.5,
    fontWeight: '600',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingLeft: 8,
    paddingRight: 7,
    paddingVertical: 7,
    gap: 2,
  },
  toolBtn: {
    width: 36,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  micActiveBtn: {
    backgroundColor: 'rgba(242, 139, 130, 0.14)',
  },
  input: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 15.5,
    lineHeight: 21,
    maxHeight: 130,
    paddingTop: Platform.OS === 'ios' ? 9 : 7,
    paddingBottom: Platform.OS === 'ios' ? 9 : 7,
    paddingHorizontal: 6,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  sendBtnActive: {
    backgroundColor: COLORS.accentBlue,
  },
  sendBtnDisabled: {
    backgroundColor: COLORS.surfacePressed,
  },
  stopBtn: {
    backgroundColor: COLORS.danger,
  },
});
