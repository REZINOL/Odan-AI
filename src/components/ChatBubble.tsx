import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { COLORS } from '../theme';
import { ChatMessage } from '../types/chat';
import { MarkdownMessage } from './MarkdownMessage';

interface Props {
  message: ChatMessage;
  isStreaming?: boolean;
  isSpeaking?: boolean;
  onToggleSpeak?: (message: ChatMessage) => void;
  onRegenerate?: () => void;
  canRegenerate?: boolean;
}

export const ChatBubble: React.FC<Props> = React.memo(
  ({
    message,
    isStreaming = false,
    isSpeaking = false,
    onToggleSpeak,
    onRegenerate,
    canRegenerate = false,
  }) => {
    const [copied, setCopied] = useState(false);
    const [showThinking, setShowThinking] = useState(false);

    const handleCopy = async () => {
      if (!message.content) return;
      await Clipboard.setStringAsync(message.content);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    };

    if (message.role === 'user') {
      return (
        <View style={styles.userRow}>
          <View style={styles.userBubble}>
            {message.images && message.images.length > 0 && (
              <View style={styles.userImagesWrap}>
                {message.images.map((img) => (
                  <Image
                    key={img.id}
                    source={{ uri: img.uri }}
                    style={styles.userImage}
                    resizeMode="cover"
                  />
                ))}
              </View>
            )}
            {Boolean(message.content.trim()) && (
              <Text selectable style={styles.userText}>
                {message.content}
              </Text>
            )}
          </View>
        </View>
      );
    }

    return (
      <View style={styles.assistantRow}>
        <View style={styles.assistantHeader}>
          <LinearGradient
            colors={[COLORS.accentBlue, COLORS.accentPurple]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.sparkleBadge}
          >
            <Ionicons name="sparkles" size={14} color="#0D0E12" />
          </LinearGradient>
          <Text style={styles.assistantLabel}>
            {message.model || 'Gemma 4'}
          </Text>
          {isStreaming && (
            <ActivityIndicator
              size="small"
              color={COLORS.accentBlue}
              style={{ marginLeft: 6 }}
            />
          )}
          {!isStreaming && message.stats?.tokensPerSec ? (
            <Text style={styles.statsBadge}>
              {message.stats.tokensPerSec} tok/s
            </Text>
          ) : null}
        </View>

        {Boolean(message.thinking) && (
          <TouchableOpacity
            onPress={() => setShowThinking((prev) => !prev)}
            style={styles.thinkingToggle}
            activeOpacity={0.75}
          >
            <Ionicons
              name={showThinking ? 'chevron-down' : 'chevron-forward'}
              size={14}
              color={COLORS.accentPurple}
            />
            <Text style={styles.thinkingToggleText}>
              생각 과정 {showThinking ? '숨기기' : '보기'}
            </Text>
          </TouchableOpacity>
        )}

        {showThinking && Boolean(message.thinking) && (
          <View style={styles.thinkingBox}>
            <Text selectable style={styles.thinkingText}>
              {message.thinking}
            </Text>
          </View>
        )}

        <View style={styles.assistantBody}>
          {message.isError ? (
            <View style={styles.errorBox}>
              <Ionicons
                name="warning-outline"
                size={18}
                color={COLORS.danger}
              />
              <Text selectable style={styles.errorText}>
                {message.content}
              </Text>
            </View>
          ) : message.content ? (
            <MarkdownMessage content={message.content} />
          ) : isStreaming ? (
            <Text style={styles.thinkingPlaceholder}>생각 중...</Text>
          ) : null}
        </View>

        {!isStreaming && Boolean(message.content) && !message.isError && (
          <View style={styles.actionsRow}>
            <TouchableOpacity onPress={handleCopy} style={styles.actionBtn}>
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={16}
                color={copied ? COLORS.success : COLORS.textSecondary}
              />
              <Text
                style={[
                  styles.actionText,
                  copied && { color: COLORS.success },
                ]}
              >
                {copied ? '복사됨' : '복사'}
              </Text>
            </TouchableOpacity>

            {onToggleSpeak && (
              <TouchableOpacity
                onPress={() => onToggleSpeak(message)}
                style={styles.actionBtn}
              >
                <Ionicons
                  name={isSpeaking ? 'volume-high' : 'volume-medium-outline'}
                  size={17}
                  color={isSpeaking ? COLORS.accentBlue : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.actionText,
                    isSpeaking && { color: COLORS.accentBlue },
                  ]}
                >
                  {isSpeaking ? '중지' : '읽기'}
                </Text>
              </TouchableOpacity>
            )}

            {canRegenerate && onRegenerate && (
              <TouchableOpacity onPress={onRegenerate} style={styles.actionBtn}>
                <Ionicons
                  name="refresh-outline"
                  size={16}
                  color={COLORS.textSecondary}
                />
                <Text style={styles.actionText}>재생성</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  }
);

const styles = StyleSheet.create({
  userRow: {
    alignItems: 'flex-end',
    marginBottom: 18,
    paddingHorizontal: 14,
  },
  userBubble: {
    maxWidth: '84%',
    backgroundColor: COLORS.userBubble,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: 15,
    paddingVertical: 11,
    gap: 8,
  },
  userImagesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  userImage: {
    width: 150,
    height: 150,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
  },
  userText: {
    color: COLORS.textPrimary,
    fontSize: 15.5,
    lineHeight: 23,
  },
  assistantRow: {
    marginBottom: 24,
    paddingHorizontal: 14,
  },
  assistantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  sparkleBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  assistantLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  statsBadge: {
    marginLeft: 8,
    fontSize: 11,
    color: COLORS.textMuted,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  thinkingToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: 'rgba(197, 138, 249, 0.1)',
    borderRadius: 8,
    marginBottom: 8,
  },
  thinkingToggleText: {
    color: COLORS.accentPurple,
    fontSize: 12.5,
    fontWeight: '600',
  },
  thinkingBox: {
    backgroundColor: COLORS.surface,
    borderLeftWidth: 2,
    borderLeftColor: COLORS.accentPurple,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
  },
  thinkingText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 20,
  },
  assistantBody: {
    paddingLeft: 2,
  },
  thinkingPlaceholder: {
    color: COLORS.textMuted,
    fontSize: 15,
    fontStyle: 'italic',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(242, 139, 130, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(242, 139, 130, 0.35)',
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  actionText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
  },
});
