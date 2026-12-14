import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme';
import { ModelInfo } from '../types/chat';

interface Props {
  visible: boolean;
  onClose: () => void;
  selectedModel: string;
  models: ModelInfo[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectModel: (modelId: string) => void;
}

export const ModelPickerModal: React.FC<Props> = ({
  visible,
  onClose,
  selectedModel,
  models,
  loading,
  error,
  onRefresh,
  onSelectModel,
}) => {
  const [customModel, setCustomModel] = useState('');

  const handleUseCustom = () => {
    const trimmed = customModel.trim();
    if (!trimmed) return;
    onSelectModel(trimmed);
    setCustomModel('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>모델 선택</Text>
            <TouchableOpacity
              onPress={onRefresh}
              disabled={loading}
              style={styles.refreshBtn}
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.accentBlue} />
              ) : (
                <Ionicons name="refresh" size={18} color={COLORS.accentBlue} />
              )}
              <Text style={styles.refreshText}>새로고침</Text>
            </TouchableOpacity>
          </View>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <ScrollView style={styles.list}>
            {models.length === 0 && !loading ? (
              <Text style={styles.emptyText}>
                불러온 모델이 없습니다. 서버 연결을 확인하거나 아래에 모델명을 직접 입력하세요.
              </Text>
            ) : (
              models.map((m) => {
                const active = m.id === selectedModel;
                return (
                  <TouchableOpacity
                    key={m.id}
                    onPress={() => {
                      onSelectModel(m.id);
                      onClose();
                    }}
                    style={[styles.modelItem, active && styles.modelItemActive]}
                  >
                    <View style={styles.modelLeft}>
                      <Ionicons
                        name="sparkles-outline"
                        size={17}
                        color={active ? COLORS.accentBlue : COLORS.textSecondary}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.modelName,
                          active && styles.modelNameActive,
                        ]}
                      >
                        {m.name}
                      </Text>
                    </View>
                    <View style={styles.modelRight}>
                      {m.size && <Text style={styles.modelSize}>{m.size}</Text>}
                      {active && (
                        <Ionicons
                          name="checkmark-circle"
                          size={18}
                          color={COLORS.accentBlue}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          <View style={styles.customRow}>
            <TextInput
              value={customModel}
              onChangeText={setCustomModel}
              placeholder="직접 입력 (예: gemma4:e4b, gemma4:27b)"
              placeholderTextColor={COLORS.textMuted}
              style={styles.customInput}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={handleUseCustom}
            />
            <TouchableOpacity onPress={handleUseCustom} style={styles.applyBtn}>
              <Text style={styles.applyText}>적용</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingBottom: 28,
    paddingTop: 10,
    maxHeight: '72%',
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
  },
  refreshText: {
    color: COLORS.accentBlue,
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 12.5,
    marginBottom: 10,
  },
  list: {
    maxHeight: 280,
    marginBottom: 14,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 13.5,
    lineHeight: 20,
    paddingVertical: 16,
  },
  modelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: COLORS.surfaceElevated,
  },
  modelItemActive: {
    borderWidth: 1,
    borderColor: COLORS.accentBlue,
  },
  modelLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginRight: 8,
  },
  modelName: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14.5,
  },
  modelNameActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modelRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modelSize: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customInput: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    color: COLORS.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  applyBtn: {
    backgroundColor: COLORS.accentBlue,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  applyText: {
    color: '#0D0E12',
    fontWeight: '700',
    fontSize: 13.5,
  },
});
